// The builder page: pick parts, see them on the mat, watch the checks update.
import { $, h, api, getConfig, moneyFor, store, toast } from './ui.js';
import { SLOTS, checkBuild, fitOf, slotName } from './compat.js';
import { drawBench } from './bench.js';

let parts = [], byId = {}, money, market;
let presets = [];
let items = {};                       // slot -> { part, qty, store }
let code = null, saveTimer, saving = Promise.resolve();
let openSlot = null;

const build = () => {
  const b = { ramQty: items.ram?.qty ?? 1 };
  for (const [slot, i] of Object.entries(items)) b[slot] = byId[i.part];
  return b;
};

// ---------- start ----------
async function start() {
  const config = await getConfig();
  const wanted = new URLSearchParams(location.search).get('build') ?? store.get('rigfit.build');
  let saved = null;
  if (wanted) saved = await api(`/builds/${encodeURIComponent(wanted)}`).catch(() => null);
  market = saved?.market ?? store.get('rigfit.country') ?? config.markets[0].code;
  if (!config.markets.some((m) => m.code === market)) market = config.markets[0].code;
  $('#market').replaceChildren(...config.markets.map((m) => h('option', { value: m.code, selected: m.code === market }, `${m.name} (${m.currency})`)));
  await loadParts();

  presets = config.presets;
  showPresets();
  if (saved) {
    code = saved.code;
    items = saved.items;
    $('#name').value = saved.name;
    remember();
  } else {
    const example = presets.filter((p) => p.market === market)[1];      // open on a working example
    items = fromPreset(example);
    $('#name').value = example.name;
  }
  render();
}

// Each country has starter builds made of parts its stores sell
const showPresets = () => $('#presets').replaceChildren(...presets.filter((p) => p.market === market)
  .map((p) => h('button', { type: 'button', class: 'chip', onclick: () => usePreset(p) }, p.name)));

async function loadParts() {
  money = await moneyFor(market);
  parts = await api(`/parts?market=${market}`);
  byId = Object.fromEntries(parts.map((p) => [p.id, p]));
}

const fromPreset = (p) => Object.fromEntries(Object.entries(p.items).map(([slot, part]) => [slot, { part, qty: p.qty?.[slot] ?? 1 }]));
function usePreset(p) {
  const before = { items, name: $('#name').value };
  items = fromPreset(p);
  $('#name').value = p.name;
  changed();
  undoBar(`Loaded "${p.name}".`, before);
}

function undoBar(message, before) {
  $('#undo').replaceChildren(message, ' ', h('button', { type: 'button', class: 'link', onclick: () => {
    items = before.items;
    $('#name').value = before.name;
    $('#undo').replaceChildren();
    changed();
  } }, 'Undo'));
}

// ---------- saving ----------
function remember() {
  store.set('rigfit.build', code);
  store.set('rigfit.country', market);
}
function changed() {
  render();
  $('#saved').textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 400);
}
function save() {
  clearTimeout(saveTimer);
  saving = saving.then(async () => {
    try {
      const body = { name: $('#name').value, market, items };
      const res = code ? await api(`/builds/${code}`, 'PUT', body) : await api('/builds', 'POST', body);
      code = res.code;
      remember();
      $('#saved').textContent = 'Saved to database';
      return true;
    } catch (err) {
      $('#saved').textContent = 'Not saved';
      toast(err.message);
      return false;
    }
  });
  return saving;
}

// ---------- drawing the page ----------
const PLURAL = { error: ['problem', 'problems'], warn: ['thing to check', 'things to check'] };
const count = (n, level) => `${n} ${PLURAL[level][n === 1 ? 0 : 1]}`;

function render() {
  const b = build(), r = checkBuild(b);
  drawBench($('#bench'), b, r, openPicker);
  renderList(r);
  renderChecks(b, r);
  renderGauges(b, r);

  const total = Object.values(items).reduce((sum, i) => sum + byId[i.part].offer.price * (i.qty || 1), 0);
  const guesses = Object.values(items).filter((i) => byId[i.part].offer.kind === 'estimate').length;
  $('#total').textContent = money(total);
  $('#totalnote').textContent = !guesses ? 'Store prices' : `Includes ${guesses} estimated ${guesses === 1 ? 'price' : 'prices'}`;
  const verdict = $('#verdict');
  const state = r.errors.length ? 'bad' : r.missing.length ? 'todo' : r.warnings.length ? 'warn' : 'ok';
  verdict.className = `verdict ${state}`;
  verdict.textContent = {
    bad: count(r.errors.length, 'error'),
    todo: `Still needed: ${r.missing.map((m) => slotName(m).toLowerCase()).join(', ')}`,
    warn: `Fits, with ${count(r.warnings.length, 'warn')}`,
    ok: 'Everything fits',
  }[state];
  $('#next').disabled = !Object.keys(items).length;
}

function specLine(p) {
  const x = p.specs;
  return {
    cpu: () => `${x.cores} cores, up to ${x.boost.toFixed(1)} GHz, ${x.socket}${x.igpu ? ', built-in graphics' : ''}`,
    board: () => `${x.socket}, ${x.form}, ${x.mem}, ${x.slots} memory slots, ${x.m2} M.2`,
    cooler: () => (x.type === 'air' ? `Air, ${x.height} mm tall, up to ${x.watts} W` : `Liquid, ${x.radiator} mm radiator, up to ${x.watts} W`),
    ram: () => `${x.sticks * x.stickGb} GB, ${x.mem}, ${x.speed} MT/s, ${x.sticks} ${x.sticks === 1 ? 'stick' : 'sticks'}`,
    gpu: () => `${x.vram} GB, ${x.length} mm long, ${x.power} W`,
    storage: () => `${x.gb >= 1000 ? `${x.gb / 1000} TB` : `${x.gb} GB`}, ${x.bus}`,
    psu: () => `${x.watts} W, 80+ ${x.rating}, ${x.form}`,
    case: () => `Takes ${x.forms[0]}${x.forms.length > 1 ? ' and smaller' : ''}, cards to ${x.gpu} mm, coolers to ${x.cooler} mm`,
  }[p.category]();
}

const priceTag = (offer) => h('span', { class: 'price' }, money(offer.price),
  h('small', {}, offer.kind === 'estimate' ? 'estimate' : offer.store));

function renderList(r) {
  const bad = new Set(r.errors.flatMap((e) => e.slots));
  $('#list').replaceChildren(...SLOTS.map((slot) => {
    const item = items[slot.id], p = item && byId[item.part];
    if (!p) {
      return h('li', { class: 'slot empty' }, h('button', { type: 'button', class: 'pick', onclick: () => openPicker(slot.id) },
        h('span', { class: 'kind' }, slot.name), h('span', { class: 'what' }, slot.required ? 'Choose a part' : 'Optional'), h('span', { class: 'plus', 'aria-hidden': true }, '+')));
    }
    return h('li', { class: `slot ${bad.has(slot.id) ? 'bad' : ''}` },
      h('button', { type: 'button', class: 'pick', 'aria-label': `Change ${slot.name}: ${p.name}`, onclick: () => openPicker(slot.id) },
        h('span', { class: 'kind' }, slot.name),
        h('span', { class: 'what' }, `${p.brand} ${p.name}`, h('small', {}, specLine(p))),
        priceTag({ ...p.offer, price: p.offer.price * (item.qty || 1) })),
      slot.id === 'ram' && h('span', { class: 'qty' },
        h('button', { type: 'button', 'aria-label': 'One memory kit less', disabled: (item.qty || 1) <= 1, onclick: () => setQty(-1) }, '−'),
        h('output', {}, `${item.qty || 1}×`),
        h('button', { type: 'button', 'aria-label': 'One memory kit more', disabled: (item.qty || 1) >= 4, onclick: () => setQty(1) }, '+')),
      h('button', { type: 'button', class: 'remove', 'aria-label': `Remove ${slot.name}`, onclick: () => removePart(slot.id) }, '×'));
  }));
}
const setQty = (n) => { items = { ...items, ram: { ...items.ram, qty: (items.ram.qty || 1) + n } }; changed(); };
function removePart(slot) {
  const before = { items, name: $('#name').value };
  const { [slot]: gone, ...rest } = items;
  items = rest;
  changed();
  undoBar(`Removed ${byId[gone.part].name}.`, before);
}

function renderChecks(b, r) {
  const row = (c) => h('li', { class: c.level }, h('strong', {}, c.title), h('span', {}, c.detail),
    c.level === 'error' && h('span', { class: 'fixes' }, c.slots.filter((x) => SLOTS.some((y) => y.id === x) && (b[x] || x !== 'storage2'))
      .map((x) => h('button', { type: 'button', class: 'chip', onclick: () => openPicker(x) }, `${b[x] ? 'Change' : 'Add'} ${slotName(x).toLowerCase()}`))));
  const rank = { error: 0, warn: 1, ok: 2 };
  const sorted = [...r.checks].sort((a, c) => rank[a.level] - rank[c.level]);
  $('#checks').replaceChildren(...(sorted.length ? sorted.map(row) : [h('li', { class: 'none' }, 'Pick two or more parts to see whether they work together.')]));
}

function renderGauges(b, r) {
  const g = (label, used, limit, unit, note) => {
    const over = used > limit;
    return h('div', { class: `gauge ${over ? 'over' : ''}` },
      h('dt', {}, label), h('dd', {}, `${used} of ${limit} ${unit}`),
      h('div', { class: 'bar', 'aria-hidden': true }, h('i', { style: `width:${Math.min(100, (used / limit) * 100)}%` })), note && h('small', {}, note));
  };
  const c = b.case?.specs, list = [];
  if (b.gpu && c) list.push(g('Card length', b.gpu.specs.length, c.gpu, 'mm'));
  if (b.cooler?.specs.type === 'air' && c) list.push(g('Cooler height', b.cooler.specs.height, c.cooler, 'mm'));
  if (b.psu && r.draw) list.push(g('Power at full load', r.draw, b.psu.specs.watts, 'W', `${r.psuTarget} W supply recommended`));
  if (b.ram && b.board) list.push(g('Memory slots', b.ram.specs.sticks * b.ramQty, b.board.specs.slots, 'used'));
  $('#gauges').replaceChildren(...list);
}

// ---------- the part picker ----------
const dialog = $('#picker');
function openPicker(slot) {
  openSlot = slot;
  $('#pickertitle').textContent = `Choose: ${slotName(slot).toLowerCase()}`;
  $('#search').value = '';
  const category = SLOTS.find((x) => x.id === slot).category;
  const brands = [...new Set(parts.filter((p) => p.category === category).map((p) => p.brand))].sort();
  $('#brand').replaceChildren(h('option', { value: '' }, 'All brands'), ...brands.map((x) => h('option', {}, x)));
  renderPicker();
  if (!dialog.open) dialog.showModal();
  $('#options').scrollTop = 0;
}

function renderPicker() {
  const category = SLOTS.find((x) => x.id === openSlot).category;
  const words = $('#search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const b = build();
  const all = parts.filter((p) => p.category === category)
    .filter((p) => !$('#brand').value || p.brand === $('#brand').value)
    .filter((p) => { const t = `${p.brand} ${p.name} ${specLine(p)}`.toLowerCase(); return words.every((w) => t.includes(w)); })
    .map((p) => ({ p, fit: fitOf(b, openSlot, p) }));
  const hide = $('#fitsonly').checked;
  const shown = all.filter((x) => !hide || !x.fit.error || items[openSlot]?.part === x.p.id);
  shown.sort($('#sort').value === 'high' ? (a, c) => c.p.offer.price - a.p.offer.price : (a, c) => a.p.offer.price - c.p.offer.price);
  const hidden = all.length - shown.length;
  $('#options').replaceChildren(
    ...shown.map(({ p, fit }) => {
      const current = items[openSlot]?.part === p.id;
      return h('li', {}, h('button', { type: 'button', class: `option ${fit.error ? 'bad' : ''} ${current ? 'current' : ''}`, onclick: () => choose(p) },
        h('span', { class: 'what' }, `${p.brand} ${p.name}`, h('small', {}, specLine(p)),
          fit.error ? h('em', { class: 'bad' }, fit.error.detail) : fit.warning ? h('em', { class: 'warn' }, fit.warning.title) : h('em', { class: 'ok' }, current ? 'In your build' : 'Fits')),
        priceTag(p.offer)));
    }),
    shown.length ? '' : h('li', { class: 'none' }, 'No parts match. Clear the search, or show parts that do not fit.'),
    hidden ? h('li', { class: 'none' }, `${hidden} more ${hidden === 1 ? 'part does' : 'parts do'} not fit your build. `, h('button', { type: 'button', class: 'link', onclick: () => { $('#fitsonly').checked = false; renderPicker(); } }, 'Show all')) : '');
}

function choose(p) {
  items = { ...items, [openSlot]: { part: p.id, qty: 1 } };
  const slot = openSlot;
  dialog.close();
  $('#undo').replaceChildren();
  changed();
  document.querySelector(`#bench [data-slot="${slot}"]`)?.classList.add('drop');
}

for (const id of ['search', 'brand', 'sort', 'fitsonly']) $(`#${id}`).addEventListener('input', renderPicker);
$('#closepicker').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
$('#name').addEventListener('input', () => { $('#saved').textContent = 'Saving…'; clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); });
$('#market').addEventListener('change', async (e) => {
  market = e.target.value;
  for (const i of Object.values(items)) delete i.store;      // stores belong to one country
  try { await loadParts(); changed(); } catch (err) { toast(err.message); }
});
$('#new').addEventListener('click', () => {
  code = null;
  items = {};
  $('#name').value = 'My PC';
  $('#undo').replaceChildren();
  changed();
});
$('#next').addEventListener('click', async () => {
  if (await save()) location.href = `/prices.html?build=${code}`;
});

start().catch((err) => { $('#verdict').textContent = err.message; toast(err.message); });
