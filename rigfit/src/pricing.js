// Gets current prices from the stores' own websites and saves them.
import { parse } from 'node-html-parser';

const TIMEOUT_MS = 15000;
const FRESH_MS = 15 * 60 * 1000;     // a price newer than this is not fetched again
const RETRY_MS = 5 * 60 * 1000;     // after an error or a refusal, leave the store alone this long
const GAP_MS = 700;                  // pause between two requests to the same store
const REFUSED = 'store does not allow automatic checks';
const HEADERS = { 'User-Agent': 'RigFit/1.0 (student price comparison project)', Accept: 'application/json, text/html;q=0.9' };

// ---------- matching a store title to one of our parts ----------

export const clean = (text) => ` ${String(text).toLowerCase()
  .replace(/(\d)\s*(gb|tb)\b/g, '$1$2')      // "16 GB" -> "16gb"
  .replace(/(\d)\s*(mhz|mt\/s|mts)\b/g, '$1 ')    // "3200MHz" -> "3200"
  .replace(/(\d)\s*w(atts?)?\b/g, '$1 ')         // "650W" -> "650"
  .replace(/[^a-z0-9.]+/g, ' ').trim()} `;

const NEVER = ['combo', 'bundle', 'refurbished', 'renewed', 'open box', 'used', 'pre built', 'prebuilt', 'gaming pc', 'pc build'];

export function matches(part, title) {
  const t = clean(title);
  const has = (word) => t.includes(` ${clean(word).trim()} `);
  // Capacity words are often glued to other text ("16GB(2x8GB)"), so allow those anywhere
  const hasLoose = (word) => (/^\d+(gb|tb|g)$/.test(word) ? new RegExp(`(^|[^0-9])${word}`).test(t) : has(word));
  return part.match_all.every(hasLoose) && ![...part.match_none, ...NEVER].some(has);
}

// From all matching products: in-stock first, then the cheapest.
// Prices far away from the estimate are nearly always the wrong product.
export function pickOffer(part, products, estimate) {
  return products
    .filter((p) => p.price > estimate * 0.3 && p.price < estimate * 3.5 && matches(part, p.title))
    .sort((a, b) => b.in_stock - a.in_stock || a.price - b.price)[0] ?? null;
}

// ---------- reading a store's search results ----------

async function get(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'follow' });
  if ([401, 403, 429].includes(res.status)) throw new Error(REFUSED);
  if (!res.ok) throw new Error(`store answered ${res.status}`);
  return res;
}

const isWeb = (url) => /^https?:\/\//.test(url);

// WooCommerce shops publish a public JSON product feed
export function readWoo(data) {
  if (!Array.isArray(data)) throw new Error('not a WooCommerce feed');
  return data.map((p) => ({
    title: decode(p.name),
    price: Math.round(Number(p.prices?.price) / 10 ** (p.prices?.currency_minor_unit ?? 2)),
    url: p.permalink,
    in_stock: p.is_in_stock === false ? 0 : 1,
  }));
}

// Shopify shops publish search suggestions as JSON
export function readShopify(data, base) {
  const list = data?.resources?.results?.products;
  if (!Array.isArray(list)) throw new Error('not a Shopify feed');
  return list.map((p) => ({
    title: decode(p.title),
    price: Math.round(Number(String(p.price).replace(/,/g, ''))),
    url: new URL(p.url, base).href.split('?')[0],
    in_stock: p.available === false ? 0 : 1,
  }));
}

const PRICE = /(?:₹|Rs\.?|PKR|INR)\s*([\d,]+(?:\.\d{1,2})?)/gi;
const pricesIn = (text) => [...text.matchAll(PRICE)].map((m) => Math.round(Number(m[1].replace(/,/g, '')))).filter((n) => n > 0);

// Any other shop: find each product link, then the smallest box around it that shows a price
export function readHtml(html, base) {
  const root = parse(html, { blockTextElements: { script: false, style: false } });
  const found = new Map(), seen = new Map();
  // Put a space between tags, or "₹16,600" next to "66% off" would read as 16,60066
  const textOf = (node) => {
    if (!seen.has(node)) seen.set(node, decode(node.innerHTML.replace(/<[^>]*>/g, ' ')));
    return seen.get(node);
  };
  for (const a of root.querySelectorAll('a[href]')) {
    const title = (a.text.trim() || a.getAttribute('title') || '').replace(/\s+/g, ' ');
    if (title.length < 10 || pricesIn(title).length) continue;
    let box = a.parentNode, prices = [];
    for (let i = 0; i < 7 && box; i++, box = box.parentNode) {
      prices = pricesIn(textOf(box));
      if (prices.length) break;
    }
    if (!prices.length || prices.length > 4) continue;   // more than 4 prices = a whole list, not one card
    const sale = box.querySelector('ins, .ins, .price-new, .special-price, .sale-price');
    const price = (sale && pricesIn(textOf(sale))[0]) || Math.min(...prices);
    let url;
    try { url = new URL(decode(a.getAttribute('href')), base).href; } catch { continue; }
    // One card often links twice ("Quick view" and the name): keep the longer text
    if (!isWeb(url) || found.get(url)?.title.length >= title.length) continue;
    found.set(url, { title: decode(title), price, url, in_stock: /out of stock|sold out/i.test(textOf(box)) ? 0 : 1 });
  }
  return [...found.values()];
}

function decode(s) {
  return parse(`<i>${String(s ?? '')}</i>`).text.replace(/\s+/g, ' ').trim();
}

const adapters = {
  woo: async (store, q) => readWoo(await (await get(`${store.base_url}/wp-json/wc/store/v1/products?per_page=100&search=${encodeURIComponent(q)}`)).json()),
  shopify: async (store, q) => readShopify(await (await get(`${store.base_url}/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=10`)).json(), store.base_url),
  manual: async () => { throw new Error(REFUSED); },
  html: async (store, q) => readHtml(await (await get(searchLink(store, q))).text(), store.base_url),
};

export const searchLink = (store, q) => store.search_url.replace('{q}', encodeURIComponent(q));

// 'auto' stores: try each way of reading prices once and remember the one that works
// WooCommerce shops need the short phrase, the others work best with the full name
export async function searchStore(store, q, phrase = q) {
  const words = (adapter) => (adapter === 'woo' ? phrase : q);
  if (store.adapter !== 'auto') return { products: await adapters[store.adapter](store, words(store.adapter)), adapter: store.adapter };
  let reason;
  for (const adapter of ['woo', 'shopify', 'html']) {
    try {
      const products = await adapters[adapter](store, words(adapter));
      if (adapter !== 'html' || products.length) return { products, adapter };
      reason = new Error('no prices could be read from the search page');
    } catch (err) {
      reason = err;
      if (['TimeoutError', 'TypeError'].includes(err.name)) break;   // site is unreachable, so stop here
    }
  }
  throw reason;
}

const reasonText = (err) =>
  err.name === 'TimeoutError' ? 'store took too long to answer'
    : err.name === 'TypeError' ? 'could not connect to the store'
      : err.message;

// ---------- saving and looking up prices ----------

export function makePricing(db) {
  const lastCall = new Map();        // store id -> promise, so one store gets one request at a time
  const refusals = new Map();        // store id -> { count, until }: stop asking a store that says no
  const politely = (storeId, job) => {
    const run = (lastCall.get(storeId) ?? Promise.resolve()).then(job);
    lastCall.set(storeId, run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, GAP_MS))));
    return run;
  };

  const market = (code) => db.prepare('SELECT * FROM markets WHERE code = ?').get(code);
  const storesIn = (code) => db.prepare('SELECT * FROM stores WHERE market = ?').all(code);
  const estimateFor = (part, m) => Math.round((part.estimate_inr * m.per_inr) / 10) * 10;

  const saveOffer = db.prepare(`INSERT INTO offers (part_id, store_id, title, price, url, in_stock, fetched_at, typed)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(part_id, store_id) DO UPDATE SET title = excluded.title,
    price = excluded.price, url = excluded.url, in_stock = excluded.in_stock, fetched_at = excluded.fetched_at, typed = excluded.typed`);
  const dropOffer = db.prepare('DELETE FROM offers WHERE part_id = ? AND store_id = ? AND typed = 0');
  const saveCheck = db.prepare(`INSERT INTO store_checks (part_id, store_id, status, message, checked_at)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(part_id, store_id) DO UPDATE SET status = excluded.status,
    message = excluded.message, checked_at = excluded.checked_at`);

  async function checkOne(part, store, m) {
    const last = db.prepare('SELECT * FROM store_checks WHERE part_id = ? AND store_id = ?').get(part.id, store.id);
    if (last && Date.now() - Date.parse(last.checked_at) < (last.status === 'error' ? RETRY_MS : FRESH_MS)) return;
    try {
      const { products, adapter } = await politely(store.id, () => {
        if (refusals.get(store.id)?.until > Date.now()) throw new Error(REFUSED);
        const current = db.prepare('SELECT * FROM stores WHERE id = ?').get(store.id);
        return searchStore(current, part.search_text, part.phrase);
      });
      if (store.adapter === 'auto') db.prepare('UPDATE stores SET adapter = ? WHERE id = ?').run(adapter, store.id);
      refusals.delete(store.id);
      const now = new Date().toISOString();
      const offer = pickOffer(part, products, estimateFor(part, m));
      if (offer && isWeb(offer.url)) {
        saveOffer.run(part.id, store.id, offer.title, offer.price, offer.url, offer.in_stock, now, 0);
        saveCheck.run(part.id, store.id, 'found', null, now);
      } else {
        dropOffer.run(part.id, store.id);
        saveCheck.run(part.id, store.id, 'not_listed', null, now);
      }
    } catch (err) {
      if (err.message === REFUSED && !(refusals.get(store.id)?.until > Date.now())) {
        const count = (refusals.get(store.id)?.count ?? 0) + 1;
        refusals.set(store.id, count >= 2 ? { count: 0, until: Date.now() + RETRY_MS } : { count });
      }
      // Keep the older price: the page shows its age
      saveCheck.run(part.id, store.id, 'error', reasonText(err), new Date().toISOString());
    }
  }

  async function refreshPart(partId, marketCode) {
    const part = getPart(partId), m = market(marketCode);
    await Promise.all(storesIn(marketCode).map((s) => checkOne(part, s, m)));
    return offersFor(partId, marketCode);
  }

  // A price that a person read on the store's page. Used when a store blocks automatic checks.
  function typePrice(partId, marketCode, storeId, price) {
    const row = offersFor(partId, marketCode).find((o) => o.store_id === storeId);
    saveOffer.run(partId, storeId, getPart(partId).name, price, row.search, 1, new Date().toISOString(), 1);
  }

  function getPart(id) {
    const p = db.prepare('SELECT * FROM parts WHERE id = ?').get(id);
    return p && { ...p, specs: JSON.parse(p.specs), match_all: JSON.parse(p.match_all), match_none: JSON.parse(p.match_none) };
  }

  // One row per store: its price if known, what the last look-up said, and a search link
  function offersFor(partId, marketCode) {
    const part = getPart(partId);
    return db.prepare(`SELECT s.id AS store_id, s.name AS store, s.search_url, o.title, o.price, o.url, o.in_stock, o.fetched_at, o.typed,
        c.status, c.message, c.checked_at
      FROM stores s
      LEFT JOIN offers o ON o.store_id = s.id AND o.part_id = ?1
      LEFT JOIN store_checks c ON c.store_id = s.id AND c.part_id = ?1
      WHERE s.market = ?2 ORDER BY s.rowid`).all(partId, marketCode)
      .map(({ search_url, ...row }) => ({ ...row, search: searchLink({ search_url }, part.search_text) }));
  }

  // The price to use: the chosen store, or the cheapest one in stock, or the estimate
  function priceOf(part, marketCode, storeId = null) {
    const inStock = offersFor(part.id, marketCode).filter((o) => o.price && o.in_stock);
    const best = inStock.find((o) => o.store_id === storeId) ?? inStock.sort((a, b) => a.price - b.price)[0];
    return best
      ? { price: best.price, kind: 'store', store_id: best.store_id, store: best.store, url: best.url, fetched_at: best.fetched_at }
      : { price: estimateFor(part, market(marketCode)), kind: 'estimate' };
  }

  // Exchange rate, used only to convert the estimates
  async function refreshRates() {
    const data = await (await get('https://open.er-api.com/v6/latest/INR')).json();
    const now = new Date().toISOString();
    for (const m of db.prepare('SELECT * FROM markets').all()) {
      const rate = data.rates?.[m.currency];
      if (rate > 0) db.prepare('UPDATE markets SET per_inr = ?, rate_at = ? WHERE code = ?').run(rate, now, m.code);
    }
  }

  return { market, storesIn, getPart, offersFor, priceOf, refreshPart, typePrice, refreshRates };
}
