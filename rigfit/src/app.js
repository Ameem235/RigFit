import express from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transaction, logActivity } from './db.js';
import { dbRoutes } from './dbview.js';
import { makePricing } from './pricing.js';
import { markets, presets } from './catalog.js';
import { SLOTS, checkBuild, slotName } from '../public/js/compat.js';

const order = (m) => markets.findIndex((x) => x.code === m.code);     // same order as the catalogue
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const VALID_DAYS = 3;
const now = () => new Date().toISOString();

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const need = (value, message, status = 400) => { if (!value) throw new HttpError(status, message); return value; };
const text = (value, max) => String(value ?? '').trim().slice(0, max);

export function createApp(db) {
  const app = express();
  const pricing = makePricing(db);
  pricing.refreshRates().then(() => {
    const rates = db.prepare('SELECT currency, per_inr FROM markets WHERE currency <> ?').all('INR');
    logActivity(db, { kind: 'rates.updated', summary: `Exchange rates updated: ${rates.map((r) => `1 INR = ${r.per_inr.toFixed(2)} ${r.currency}`).join(', ')}` });
  }).catch(() => {});    // offline: keep the saved rate
  const money = (n, code) => {
    const m = pricing.market(code);
    return new Intl.NumberFormat(m.locale, { style: 'currency', currency: m.currency, maximumFractionDigits: 0 }).format(n);
  };

  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'");
    // Anonymous id so each browser sees only its own builds and quotations
    const cookie = /(?:^|;\s*)rigfit=([0-9a-f-]{36})/.exec(req.headers.cookie ?? '');
    req.client = cookie?.[1] ?? randomUUID();
    if (!cookie) res.cookie('rigfit', req.client, { httpOnly: true, sameSite: 'lax', maxAge: 365 * 864e5 });
    next();
  });
  app.use(express.json({ limit: '50kb' }));
  app.use(express.static(PUBLIC));

  const route = (fn) => async (req, res, next) => {
    try { res.json(await fn(req)); } catch (err) { next(err); }
  };
  const marketOf = (code) => need(pricing.market(String(code)), 'Unknown market');

  // ---------- catalogue ----------
  app.get('/api/config', route(() => ({
    markets: db.prepare('SELECT code, name, currency, locale FROM markets').all()
      .sort((a, b) => order(a) - order(b))
      .map((m) => ({ ...m, stores: pricing.storesIn(m.code).map((s) => s.name) })),
    presets: presets,
  })));

  app.get('/api/parts', route((req) => {
    const m = marketOf(req.query.market);
    return db.prepare('SELECT id FROM parts ORDER BY rowid').all().map(({ id }) => {
      const p = pricing.getPart(id);
      return { id, category: p.category, brand: p.brand, name: p.name, specs: p.specs, offer: pricing.priceOf(p, m.code) };
    });
  }));

  app.post('/api/parts/:id/refresh', route(async (req) => {
    const m = marketOf(req.body.market);
    const part = need(pricing.getPart(req.params.id), 'Unknown part', 404);
    const started = now();
    const offers = await pricing.refreshPart(req.params.id, m.code);
    const asked = offers.filter((o) => o.checked_at >= started);
    if (asked.length) {     // nothing is logged when every price was still fresh
      const found = asked.filter((o) => o.status === 'found');
      logActivity(db, { client: req.client, kind: 'price.checked', ref: part.id,
        summary: `Checked ${part.brand} ${part.name} at ${asked.length} ${asked.length === 1 ? 'store' : 'stores'} in ${m.name}: ${found.length ? `price found at ${found.map((o) => o.store).join(', ')}` : 'no price found'}`,
        data: { market: m.code, found: found.map((o) => ({ store: o.store_id, price: o.price })) } });
    }
    return offers;
  }));

  app.post('/api/parts/:id/price', route((req) => {
    const m = marketOf(req.body.market);
    need(pricing.getPart(req.params.id), 'Unknown part', 404);
    need(pricing.storesIn(m.code).some((s) => s.id === req.body.store), 'Unknown store');
    const price = Math.round(Number(req.body.price));
    need(price > 0 && price <= 1e8, 'Enter a price above 0');
    pricing.typePrice(req.params.id, m.code, req.body.store, price);
    const part = pricing.getPart(req.params.id), shop = pricing.storesIn(m.code).find((s) => s.id === req.body.store);
    logActivity(db, { client: req.client, kind: 'price.typed', ref: part.id,
      summary: `Typed in ${money(price, m.code)} for ${part.brand} ${part.name} at ${shop.name}`, data: { store: shop.id, price } });
    return { saved: true };
  }));

  // ---------- this browser ----------
  // What the Build page has open, kept in the database instead of the browser
  const touchClient = (id) => db.prepare(`INSERT INTO clients (id, first_seen, last_seen) VALUES (?1, ?2, ?2)
    ON CONFLICT(id) DO UPDATE SET last_seen = excluded.last_seen`).run(id, now());

  app.get('/api/me', route((req) => {
    touchClient(req.client);
    const me = db.prepare(`SELECT c.market, b.code AS build FROM clients c
      LEFT JOIN builds b ON b.code = c.current_build AND b.client_id = c.id WHERE c.id = ?`).get(req.client);
    return { market: me?.market ?? null, build: me?.build ?? null };
  }));

  app.put('/api/me', route((req) => {
    const market = req.body.market ? marketOf(req.body.market).code : null;
    const build = req.body.build ? need(db.prepare('SELECT code FROM builds WHERE code = ? AND client_id = ?')
      .get(String(req.body.build), req.client), 'Build not found', 404).code : null;
    touchClient(req.client);
    db.prepare('UPDATE clients SET market = COALESCE(?, market), current_build = ? WHERE id = ?').run(market, build, req.client);
    return { market, build };
  }));

  // ---------- builds ----------
  const ownBuild = (req) => need(
    db.prepare('SELECT * FROM builds WHERE code = ? AND client_id = ?').get(req.params.code, req.client), 'Build not found', 404);

  const itemsOf = (build) => db.prepare('SELECT * FROM build_items WHERE build_id = ?').all(build.id);

  function readItems(body, marketCode) {
    const items = [];
    for (const slot of SLOTS) {
      const item = body.items?.[slot.id];
      if (!item) continue;
      const part = need(pricing.getPart(String(item.part)), `Unknown part for ${slot.name}`);
      need(part.category === slot.category, `${part.name} is not a ${slot.name.toLowerCase()}`);
      const store = item.store && pricing.storesIn(marketCode).some((s) => s.id === item.store) ? item.store : null;
      const qty = slot.id === 'ram' ? Math.min(4, Math.max(1, Math.trunc(Number(item.qty)) || 1)) : 1;
      items.push({ slot: slot.id, part: part.id, qty, store });
    }
    return items;
  }

  function saveBuild(build, body) {
    const m = marketOf(body.market ?? build?.market);
    const items = readItems(body, m.code);
    const name = text(body.name, 60) || 'My PC';
    const before = build ? Object.fromEntries(itemsOf(build).map((i) => [i.slot, i])) : {};
    return transaction(db, () => {
      let { id, code } = build ?? {};
      const client = build?.client_id ?? body.client;
      touchClient(client);
      if (build) {
        db.prepare('UPDATE builds SET name = ?, market = ?, updated_at = ? WHERE id = ?').run(name, m.code, now(), id);
        db.prepare('DELETE FROM build_items WHERE build_id = ?').run(id);
      } else {
        code = randomBytes(5).toString('hex');
        id = db.prepare('INSERT INTO builds (code, client_id, name, market, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .run(code, body.client, name, m.code, now(), now()).lastInsertRowid;
      }
      const insert = db.prepare('INSERT INTO build_items (build_id, slot, part_id, qty, store_id) VALUES (?, ?, ?, ?, ?)');
      for (const i of items) insert.run(id, i.slot, i.part, i.qty, i.store);
      logBuild(build, { client, code, name, market: m, items, before });
      return { code };
    });
  }

  // One activity line per change: which part went where, renamed, other country, other store
  function logBuild(build, { client, code, name, market, items, before }) {
    const label = (id) => { const p = pricing.getPart(id); return `${p.brand} ${p.name}`; };
    if (!build) {
      return logActivity(db, { client, kind: 'build.created', ref: code,
        summary: `Created build "${name}" with ${items.length} ${items.length === 1 ? 'part' : 'parts'} (${market.name})`,
        data: { name, market: market.code, parts: Object.fromEntries(items.map((i) => [i.slot, i.part])) } });
    }
    const after = Object.fromEntries(items.map((i) => [i.slot, i]));
    const changes = {};
    if (build.name !== name) changes.name = `renamed to "${name}"`;
    if (build.market !== market.code) changes.market = `country set to ${market.name}`;
    for (const { id: slot } of SLOTS) {
      const a = before[slot], b = after[slot];
      if (!a && !b) continue;
      if (!b) changes[slot] = `removed ${slotName(slot).toLowerCase()}`;
      else if (!a || a.part_id !== b.part) changes[slot] = `${slotName(slot).toLowerCase()}: ${label(b.part)}`;
      else if (a.qty !== b.qty) changes[slot] = `memory kits: ${b.qty}`;
      else if (a.store_id !== b.store) {
        const shop = b.store && pricing.storesIn(market.code).find((s) => s.id === b.store);
        changes[slot] = `${slotName(slot).toLowerCase()} from ${shop ? shop.name : 'the cheapest store'}`;
      }
    }
    if (!Object.keys(changes).length) return;
    // Merged edits keep the slot keys, so a part changed twice is listed once with its latest choice
    logActivity(db, { client, kind: 'build.updated', ref: code, data: { name, changes },
      summary: (d) => `Edited "${d.name}": ${Object.values(d.changes).join('; ')}` });
  }

  app.post('/api/builds', route((req) => saveBuild(null, { ...req.body, client: req.client })));
  app.put('/api/builds/:code', route((req) => saveBuild(ownBuild(req), req.body)));
  app.delete('/api/builds/:code', route((req) => {
    const b = ownBuild(req);
    transaction(db, () => {
      db.prepare('DELETE FROM builds WHERE id = ?').run(b.id);
      logActivity(db, { client: req.client, kind: 'build.deleted', ref: b.code, summary: `Deleted build "${b.name}"` });
    });
    return { deleted: true };
  }));

  app.get('/api/builds/:code', route((req) => {
    const b = ownBuild(req);
    return {
      code: b.code, name: b.name, market: b.market,
      items: Object.fromEntries(itemsOf(b).map((i) => [i.slot, { part: i.part_id, qty: i.qty, store: i.store_id }])),
    };
  }));

  // Everything the price page needs: each part, every store's price, and the check result
  function priced(build) {
    const bySlot = Object.fromEntries(itemsOf(build).map((i) => [i.slot, i]));
    const lines = SLOTS.filter((s) => bySlot[s.id]).map((s) => {
      const item = bySlot[s.id], part = pricing.getPart(item.part_id);
      return {
        slot: s.id, slot_name: s.name, part_id: part.id, name: `${part.brand} ${part.name}`, qty: item.qty,
        chosen: item.store_id, offer: pricing.priceOf(part, build.market, item.store_id), offers: pricing.offersFor(part.id, build.market),
      };
    });
    const parts = Object.fromEntries(lines.map((l) => [l.slot, pricing.getPart(l.part_id)]));
    return { lines, check: checkBuild({ ...parts, ramQty: bySlot.ram?.qty ?? 1 }) };
  }

  app.get('/api/builds/:code/prices', route((req) => {
    const b = ownBuild(req);
    return { code: b.code, name: b.name, market: b.market, ...priced(b) };
  }));

  // ---------- quotations ----------
  app.post('/api/quotes', route((req) => {
    const build = need(db.prepare('SELECT * FROM builds WHERE code = ? AND client_id = ?').get(String(req.body.build), req.client), 'Build not found', 404);
    const customer = need(text(req.body.name, 80), 'Enter the customer name');
    const service = Math.trunc(Number(req.body.service || 0));
    need(service >= 0 && service <= 1e7, 'The service charge must be 0 or more');
    const { lines, check } = priced(build);
    need(lines.length, 'Add some parts first');
    need(!check.missing.length, 'The build is not complete yet');
    need(!check.errors.length, `Fix this first: ${check.errors[0]?.title}`);

    return transaction(db, () => {
      const partsTotal = lines.reduce((sum, l) => sum + l.offer.price * l.qty, 0);
      const created = new Date();
      const { n } = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS n FROM quotations').get();
      const no = `RF-${created.getFullYear()}-${String(n).padStart(4, '0')}`;
      const id = db.prepare(`INSERT INTO quotations (quote_no, client_id, build_code, build_name, market, customer_name, customer_phone,
          customer_email, parts_total, service_charge, grand_total, power_draw, warnings, created_at, valid_until)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(no, req.client, build.code, build.name, build.market, customer, text(req.body.phone, 30), text(req.body.email, 120),
          partsTotal, service, partsTotal + service, check.draw, JSON.stringify(check.warnings.map((w) => `${w.title}. ${w.detail}`)),
          created.toISOString(), new Date(created.getTime() + VALID_DAYS * 864e5).toISOString()).lastInsertRowid;
      const insert = db.prepare(`INSERT INTO quotation_items (quotation_id, slot, part_name, qty, unit_price, store_name, url, priced_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      for (const l of lines) {
        insert.run(id, l.slot, l.name, l.qty, l.offer.price, l.offer.store ?? null, l.offer.url ?? null, l.offer.fetched_at ?? null);
      }
      logActivity(db, { client: req.client, kind: 'quote.created', ref: no,
        summary: `Quotation ${no} for ${customer}: ${money(partsTotal + service, build.market)} (${build.name})`,
        data: { build: build.code, total: partsTotal + service } });
      return { quote_no: no };
    });
  }));

  app.get('/api/quotes/:no', route((req) => {
    const q = need(db.prepare('SELECT * FROM quotations WHERE quote_no = ? AND client_id = ?').get(req.params.no, req.client), 'Quotation not found', 404);
    const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY rowid').all(q.id);
    const order = SLOTS.map((s) => s.id);
    items.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
    const { client_id, id, ...safe } = q;
    return { ...safe, warnings: JSON.parse(q.warnings), items: items.map(({ quotation_id, ...i }) => i) };
  }));

  app.get('/api/mine', route((req) => ({
    builds: db.prepare(`SELECT b.code, b.name, b.market, b.updated_at, COUNT(i.slot) AS parts FROM builds b
      LEFT JOIN build_items i ON i.build_id = b.id WHERE b.client_id = ? GROUP BY b.id ORDER BY b.updated_at DESC LIMIT 100`).all(req.client),
    quotes: db.prepare(`SELECT quote_no, build_name, market, customer_name, grand_total, created_at, valid_until
      FROM quotations WHERE client_id = ? ORDER BY id DESC LIMIT 100`).all(req.client),
  })));

  app.use('/api/db', dbRoutes(db));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server' : err.message });
  });
  return app;
}
