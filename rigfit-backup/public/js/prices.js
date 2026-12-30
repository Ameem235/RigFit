// Price page: every part against every store, the cheapest basket, and the quotation form.
import { $, h, api, ago, getConfig, moneyFor, store, toast } from './ui.js';

const code = new URLSearchParams(location.search).get('build') ?? store.get('rigfit.build');
let data, money, busy = new Set(), running = false;

async function load() {
  if (!code) throw new Error('No build yet. Start one on the Build page.');
  data = await api(`/builds/${encodeURIComponent(code)}/prices`);
  money = await moneyFor(data.market);
  render();
}

function render() {
  $('#title').textContent = `Prices for ${data.name}`;
  $('#back').href = `/?build=${data.code}`;
  renderPlan();
  renderTable();
  const { check, lines } = data;
  const stop = check.errors[0]?.title ?? (check.missing.length ? 'The build still has empty slots' : null);
  $('#makequote').disabled = !!stop || !lines.length;
  $('#blocked').textContent = stop ? `${stop}. Go back to the build to fix it.` : '';
}

const sum = (lines, pick) => lines.reduce((t, l) => t + (pick(l) ?? 0) * l.qty, 0);
const usable = (l) => l.offers.filter((o) => o.price && o.in_stock);

function renderPlan() {
  const { lines } = data;
  const total = sum(lines, (l) => l.offer.price);
  const real = lines.filter((l) => l.offer.kind === 'store');
  $('#basket').textContent = money(total);
  $('#baskethead').textContent = real.length ? 'Best basket' : 'Estimated total';
  $('#basketnote').textContent = real.length === lines.length ? 'All prices are from stores. Delivery is extra.'
    : `${real.length} of ${lines.length} prices are from stores. The rest are estimates. Delivery is extra.`;

  // Where to buy: group the chosen offers by store
  const groups = new Map();
  for (const l of real) groups.set(l.offer.store, [...(groups.get(l.offer.store) ?? []), l]);
  const guess = lines.filter((l) => l.offer.kind === 'estimate');
  $('#where').replaceChildren(...[...groups].sort((a, b) => b[1].length - a[1].length).map(([name, list]) => h('li', {},
    h('div', { class: 'storehead' }, h('strong', {}, name), h('span', {}, money(sum(list, (l) => l.offer.price)))),
    h('ul', {}, list.map((l) => h('li', {}, h('a', { href: l.offer.url, target: '_blank', rel: 'noopener noreferrer' }, l.name + (l.qty > 1 ? ` × ${l.qty}` : '')), h('span', {}, money(l.offer.price * l.qty))))))),
    guess.length ? h('li', { class: 'guess' }, h('div', { class: 'storehead' }, h('strong', {}, 'No store price yet')),
      h('ul', {}, guess.map((l) => h('li', {}, l.name, h('span', {}, `about ${money(l.offer.price * l.qty)}`))))) : '');

  // Would one store be simpler?
  const names = new Map(lines.flatMap((l) => usable(l)).map((o) => [o.store_id, o.store]));
  const full = [...names].map(([id, name]) => {
    const got = lines.filter((l) => usable(l).some((o) => o.store_id === id));
    return { name, have: got.length, total: sum(got, (l) => usable(l).find((o) => o.store_id === id).price) };
  }).filter((s) => s.have === lines.length).sort((a, b) => a.total - b.total)[0];
  const cheapest = sum(lines, (l) => Math.min(...usable(l).map((o) => o.price)));
  $('#single').textContent = full && groups.size > 1
    ? `Buying everything from ${full.name} costs ${money(full.total)}, which is ${money(full.total - cheapest)} more than buying each part where it is cheapest.` : '';
}

function renderTable() {
  const { lines } = data;
  const stores = lines[0]?.offers ?? [];
  $('#matrix').replaceChildren(
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Part'), stores.map((s) => h('th', { scope: 'col' }, s.store)))),
    h('tbody', {}, lines.map((l) => {
      const low = Math.min(...usable(l).map((o) => o.price));
      return h('tr', { class: busy.has(l.part_id) ? 'busy' : '' },
        h('th', { scope: 'row' }, l.name, h('small', {}, l.slot_name + (l.qty > 1 ? `, ${l.qty} kits` : ''))),
        l.offers.map((o) => cell(l, o, low)));
    })));
}

function cell(l, o, low) {
  if (o.price) {
    const using = l.offer.store_id === o.store_id;
    return h('td', { class: `${o.price === low && o.in_stock ? 'low' : ''} ${using ? 'using' : ''} ${o.in_stock ? '' : 'gone'}` },
      h('button', { type: 'button', class: 'cellprice', disabled: !o.in_stock, title: o.title, 'aria-pressed': String(using), 'aria-label': `Buy ${l.name} from ${o.store} for ${money(o.price)}`, onclick: () => pick(l, o) }, money(o.price)),
      h('small', {}, !o.in_stock ? ['Out of stock', h('br')] : o.price === low ? ['Lowest price', h('br')] : '', `${o.typed ? 'typed in ' : ''}${ago(o.fetched_at)}`),
      h('a', { href: o.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open'), typeButton(l, o));
  }
  const word = busy.has(l.part_id) ? 'Checking…' : { not_listed: 'Not listed', error: /allow/.test(o.message) ? 'Checks blocked' : 'No answer' }[o.status] ?? 'Not checked';
  return h('td', { class: 'none', title: o.message ?? '' }, word, h('br'), h('a', { href: o.search, target: '_blank', rel: 'noopener noreferrer' }, 'Search'), typeButton(l, o));
}

// Typing in a price read on the store's own page
let typing;
const typeButton = (l, o) => h('button', { type: 'button', class: 'link type', 'aria-label': `Type the ${o.store} price for ${l.name}`, onclick: () => {
  typing = { part: l.part_id, store: o.store_id };
  $('#typewhat').textContent = `${l.name} at ${o.store}`;
  $('#typelink').href = o.search;
  $('#typeprice').value = o.price ?? '';
  $('#typeerror').textContent = '';
  $('#typeform').showModal();
} }, o.price ? 'Edit' : 'Type price');

async function pick(line, offer) {
  try {
    const saved = await api(`/builds/${data.code}`);
    saved.items[line.slot].store = offer.store_id;
    await api(`/builds/${data.code}`, 'PUT', saved);
    await load();
  } catch (err) { toast(err.message); }
}

// Ask the server to look up each part; show progress as real counts
async function refresh() {
  if (running) return;
  running = true;
  $('#refresh').disabled = true;
  const ids = [...new Set(data.lines.map((l) => l.part_id))];
  busy = new Set(ids);
  renderTable();
  let done = 0;
  const step = () => { $('#progress').textContent = `Checked ${done} of ${ids.length} parts`; $('#meter').value = done / ids.length; };
  $('#meter').hidden = false;
  step();
  const queue = [...ids];
  const worker = async () => {
    for (let id; (id = queue.shift());) {
      await api(`/parts/${id}/refresh`, 'POST', { market: data.market }).catch((err) => toast(err.message));
      busy.delete(id);
      done++;
      step();
      await load().catch(() => {});
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  const cells = data.lines.flatMap((l) => l.offers);
  const answered = new Set(cells.filter((o) => ['found', 'not_listed'].includes(o.status)).map((o) => o.store));
  const failed = [...new Set(cells.map((o) => o.store))].filter((name) => !answered.has(name));
  $('#progress').textContent = `Checked at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
    + (failed.length ? ` No automatic price from ${failed.join(', ')}. Use Search and Type price for those.` : '');
  $('#meter').hidden = true;
  $('#refresh').disabled = false;
  running = false;
}

$('#refresh').addEventListener('click', refresh);
$('#canceltype').addEventListener('click', () => $('#typeform').close());
$('#typeform form').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    await api(`/parts/${typing.part}/price`, 'POST', { market: data.market, store: typing.store, price: $('#typeprice').value });
    $('#typeform').close();
    await load();
  } catch (err) { $('#typeerror').textContent = err.message; }
});
$('#makequote').addEventListener('click', () => $('#quoteform').showModal());
$('#cancelquote').addEventListener('click', () => $('#quoteform').close());
$('#quoteform form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  $('#quoteerror').textContent = '';
  try {
    const { quote_no } = await api('/quotes', 'POST', { build: data.code, ...Object.fromEntries(f) });
    location.href = `/quote.html?no=${quote_no}`;
  } catch (err) { $('#quoteerror').textContent = err.message; }
});

load().then(refresh).catch((err) => { $('#title').textContent = err.message; $('#makequote').disabled = $('#refresh').disabled = true; });
