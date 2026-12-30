// The Database page: every table and row in data/rigfit.db, updated live as data is saved.
import { $, h, s, api, ago, countUp, toast } from './ui.js';

const POLL_MS = 2000;
let summary = null;
let baseline = {};            // table -> highest rowid when the page opened; rows above it are "new"
let startRows = {};           // table -> row count when the page opened
let lastChanges = -1;
let view = { table: 'builds', offset: 0, q: '', sort: null, dir: 'asc' };
let lastRows = new Map();     // rowid -> JSON of the row as last shown, to spot updated rows
let tab = 'tables';
let seenActivity = 0;

const fmtBytes = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
const number = (n) => n.toLocaleString('en-GB');
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

// ---------- loading ----------
async function loadSummary() {
  summary = await api('/db/summary');
  if (!Object.keys(baseline).length) {
    for (const t of summary.tables) { baseline[t.name] = t.last_rowid; startRows[t.name] = t.rows; }
  }
  if (!summary.tables.some((t) => t.name === view.table)) view.table = summary.tables[0].name;
  lastChanges = summary.changes;
  renderMeta();
  renderStats();
  renderTableList();
}

function renderMeta() {
  const f = summary.file;
  $('#dbfile').textContent = f.path;
  const row = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  $('#dbmeta').replaceChildren(
    row('File size', fmtBytes(f.bytes + f.wal_bytes)),
    row('Tables', String(summary.tables.length)),
    row('SQLite', summary.sqlite),
    row('Journal', String(summary.journal).toUpperCase()));
}

const STATS = [
  ['builds', 'Saved builds', 'build'],
  ['quotations', 'Quotations', 'quote'],
  ['offers', 'Store prices', 'price'],
  ['parts', 'Parts in catalogue', 'part'],
  ['activity', 'Changes logged', 'log'],
];
function renderStats() {
  const box = $('#stats');
  if (!box.children.length) {
    box.replaceChildren(...STATS.map(([name, label, icon]) => h('button', { type: 'button', class: `stat ${icon}`, 'data-table': name, onclick: () => openTable(name) },
      h('span', { class: 'statlabel' }, label), h('strong', {}, '0'), h('small', {}, ''))));
  }
  for (const [name] of STATS) {
    const t = summary.tables.find((x) => x.name === name);
    const el = box.querySelector(`[data-table="${name}"]`);
    if (!t) { el.hidden = true; continue; }
    countUp(el.querySelector('strong'), t.rows, number, 700);
    const added = t.rows - (startRows[name] ?? t.rows);
    el.querySelector('small').textContent = added > 0 ? `+${added} since you opened this page` : `in table ${name}`;
    el.classList.toggle('grew', added > 0);
  }
}

function renderTableList() {
  $('#tablelist').replaceChildren(...summary.tables.map((t) => {
    const added = t.rows - (startRows[t.name] ?? t.rows);
    return h('button', { type: 'button', class: `tbl ${t.name === view.table ? 'on' : ''}`, 'aria-current': t.name === view.table ? 'true' : null, onclick: () => openTable(t.name) },
      h('span', { class: 'tblname' }, t.name),
      h('span', { class: 'tblrows' }, number(t.rows), added > 0 ? h('em', {}, `+${added}`) : ''),
      h('small', {}, t.about));
  }));
}

// ---------- one table ----------
function openTable(name, q = '') {
  view = { table: name, offset: 0, q, sort: null, dir: 'asc' };
  lastRows = new Map();
  $('#filter').value = q;
  selectTab('tables');
  renderTableList();
  loadRows();
}

async function loadRows() {
  const p = new URLSearchParams({ limit: $('#pagesize').value, offset: view.offset, q: view.q });
  if (view.sort) { p.set('sort', view.sort); p.set('dir', view.dir); }
  const data = await api(`/db/tables/${encodeURIComponent(view.table)}?${p}`);
  if (data.name !== view.table) return;
  $('#tname').textContent = data.name;
  $('#tabout').textContent = data.about;
  $('#csv').href = `/api/db/tables/${encodeURIComponent(data.name)}/csv`;
  $('#tcols').replaceChildren(...data.columns.map((c) => h('li', { class: `${c.pk ? 'pk' : ''} ${c.fk ? 'fk' : ''}`, title: c.fk ? `Points to ${c.fk.table}.${c.fk.column}` : c.pk ? 'Primary key' : '' },
    c.pk ? h('b', {}, 'PK') : '', c.fk ? h('b', {}, 'FK') : '', c.name, h('small', {}, c.type.toLowerCase()))));
  renderGrid(data);
  const end = Math.min(data.total, data.offset + data.rows.length);
  $('#range').textContent = data.total ? `${number(data.offset + 1)}–${number(end)} of ${number(data.total)} rows${view.q ? ` matching "${view.q}"` : ''}` : (view.q ? 'No rows match' : 'This table is empty');
  $('#prev').disabled = data.offset === 0;
  $('#nextpage').disabled = end >= data.total;
}

function renderGrid(data) {
  const cols = data.columns;
  const mark = (c) => (view.sort === c.name ? (view.dir === 'asc' ? ' ↑' : ' ↓') : '');
  const seen = baseline[data.name] ?? Infinity;
  const fresh = new Map();
  const body = data.rows.map((r, i) => {
    const json = JSON.stringify(r);
    const was = lastRows.get(r._rowid);
    fresh.set(r._rowid, json);
    const cls = [r._rowid > seen ? 'new' : '', was && was !== json ? 'changed' : '', !was && lastRows.size && r._rowid > seen ? 'arrive' : '', r._mine ? 'mine' : ''].join(' ');
    return h('tr', { class: cls, style: `--i:${Math.min(i, 20)}`, tabindex: 0, onclick: () => showRow(data, r), onkeydown: (e) => { if (e.key === 'Enter') showRow(data, r); } },
      cols.map((c) => h('td', { class: typeof r[c.name] === 'number' ? 'num' : '' }, value(r[c.name], c, r))));
  });
  lastRows = fresh;
  $('#grid').replaceChildren(
    h('thead', {}, h('tr', {}, cols.map((c) => h('th', { scope: 'col', 'aria-sort': view.sort === c.name ? (view.dir === 'asc' ? 'ascending' : 'descending') : null },
      h('button', { type: 'button', onclick: () => sortBy(c.name) }, c.name, mark(c)))))),
    h('tbody', {}, body.length ? body : h('tr', {}, h('td', { colspan: cols.length, class: 'none' }, view.q ? 'No rows match the search.' : 'No rows yet.'))));
}

// How one value looks in the grid
function value(v, col, row) {
  if (v === null || v === undefined) return h('span', { class: 'null' }, 'NULL');
  if (col.fk) {
    return h('button', { type: 'button', class: 'fklink', title: `Open ${col.fk.table} where ${col.fk.column} = ${v}`,
      onclick: (e) => { e.stopPropagation(); openTable(col.fk.table, String(v)); } }, String(v));
  }
  if (typeof v === 'string' && (col.name === 'client_id' || (view.table === 'clients' && col.name === 'id' && !col.fk))) {
    return h('span', { class: 'mono' }, v, row._mine ? h('em', { class: 'you' }, 'you') : '');
  }
  if (typeof v === 'string' && ISO.test(v)) return h('time', { datetime: v, title: v }, new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  if (typeof v === 'string' && /^https?:\/\//.test(v)) return h('a', { href: v, target: '_blank', rel: 'noopener noreferrer', onclick: (e) => e.stopPropagation(), title: v }, new URL(v).hostname.replace(/^www\./, ''));
  if (typeof v === 'string' && /^[[{]/.test(v)) return h('code', { class: 'json', title: v }, v);
  return h('span', { title: String(v).length > 40 ? String(v) : null }, String(v));
}

function sortBy(name) {
  view = { ...view, sort: name, dir: view.sort === name && view.dir === 'asc' ? 'desc' : 'asc', offset: 0 };
  lastRows = new Map();
  loadRows().catch((err) => toast(err.message));
}

// The whole row in a side panel, JSON laid out over several lines
function showRow(data, r) {
  $('#rowtitle').textContent = `${data.name}, row ${r._rowid}`;
  $('#rowfields').replaceChildren(...data.columns.map((c) => {
    let v = r[c.name];
    if (typeof v === 'string' && /^[[{]/.test(v)) { try { v = JSON.stringify(JSON.parse(v), null, 2); } catch { /* not JSON */ } }
    return h('div', {}, h('dt', {}, c.name, h('small', {}, c.type.toLowerCase(), c.pk ? ', primary key' : '', c.fk ? `, points to ${c.fk.table}` : '')),
      h('dd', {}, v === null || v === undefined ? h('span', { class: 'null' }, 'NULL') : /\n/.test(String(v)) ? h('pre', {}, v) : String(v)));
  }));
  $('#rowdlg').showModal();
}

// ---------- activity ----------
const KINDS = {
  'build.created': ['New build', 'add'], 'build.updated': ['Build edited', 'edit'], 'build.deleted': ['Build deleted', 'del'],
  'quote.created': ['Quotation', 'quote'], 'price.typed': ['Price typed in', 'price'], 'price.checked': ['Prices checked', 'check'], 'rates.updated': ['Exchange rates', 'rate'],
};
async function loadActivity() {
  const { items } = await api('/db/activity?limit=150');
  const newest = items[0]?.id ?? 0;
  let lastDay = '';
  const list = [];
  for (const a of items) {
    const d = new Date(a.at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    if (d !== lastDay) { list.push(h('li', { class: 'day' }, d)); lastDay = d; }
    const [label, cls] = KINDS[a.kind] ?? [a.kind, 'edit'];
    const link = a._mine && a.kind.startsWith('build') && a.kind !== 'build.deleted' ? `/?build=${a.ref}`
      : a._mine && a.kind === 'quote.created' ? `/quote.html?no=${a.ref}` : null;
    list.push(h('li', { class: `ev ${cls} ${seenActivity && a.id > seenActivity ? 'arrive' : ''}` },
      h('span', { class: 'dot', 'aria-hidden': true }),
      h('div', {}, h('span', { class: 'evkind' }, label, a._mine ? h('em', { class: 'you' }, 'you') : ''),
        h('p', {}, a.summary), link && h('a', { href: link }, a.kind === 'quote.created' ? 'Open quotation' : 'Open build')),
      h('time', { datetime: a.at, title: new Date(a.at).toLocaleString('en-GB') }, ago(a.at))));
  }
  $('#feed').replaceChildren(...(list.length ? list : [h('li', { class: 'none' }, 'Nothing has changed yet. Make a build and it will show up here.')]));
  seenActivity = newest;
  $('#newact').hidden = true;
}

// ---------- structure diagram ----------
// Four columns, each stacked on its own so a tall table leaves no gaps
const COLUMNS = [['markets', 'stores', 'clients'], ['parts', 'offers', 'store_checks'], ['builds', 'build_items', 'activity'], ['quotations', 'quotation_items']];
function renderStructure() {
  const erd = $('#erd');
  const cols = COLUMNS.map((names) => names.filter((n) => summary.tables.some((t) => t.name === n)));
  for (const t of summary.tables) {      // a table added later goes in the shortest column
    if (!cols.flat().includes(t.name)) cols.reduce((a, b) => (b.length < a.length ? b : a)).push(t.name);
  }
  const box = (t, i) => {
    return h('button', { type: 'button', class: 'erbox', 'data-table': t.name, style: `animation-delay:${i * 40}ms`, onclick: () => openTable(t.name),
      onmouseenter: () => focusTable(erd, t.name), onfocus: () => focusTable(erd, t.name),
      onmouseleave: () => focusTable(erd, null), onblur: () => focusTable(erd, null) },
    h('span', { class: 'erhead' }, t.name, h('small', {}, `${number(t.rows)} rows`)),
    h('ul', {}, t.columns.map((c) => h('li', { 'data-col': c.name, class: `${c.pk ? 'pk' : ''} ${c.fk ? 'fk' : ''}` }, h('span', {}, c.name), h('small', {}, c.type.toLowerCase())))));
  };
  let n = 0;
  const lines = s('svg', { class: 'erlines', 'aria-hidden': true });
  erd.replaceChildren(lines, ...cols.map((names) => h('div', { class: 'ercol' }, names.map((name) => box(summary.tables.find((t) => t.name === name), n++)))));
  requestAnimationFrame(() => drawLinks(erd, lines));
}
// Hovering a table lights up the tables it is joined to
function focusTable(erd, name) {
  if (name) erd.dataset.focus = name; else delete erd.dataset.focus;
  const near = new Set([name]);
  for (const el of erd.querySelectorAll('.erlines > *')) {
    const hot = !!name && (el.dataset.from === name || el.dataset.to === name);
    el.classList.toggle('hot', hot);
    if (hot) { near.add(el.dataset.from); near.add(el.dataset.to); }
  }
  for (const box of erd.querySelectorAll('.erbox')) box.classList.toggle('hot', near.has(box.dataset.table));
}
function drawLinks(erd, svg) {
  const base = erd.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
  const paths = [];
  for (const t of summary.tables) {
    for (const c of t.columns.filter((x) => x.fk)) {
      const from = erd.querySelector(`[data-table="${t.name}"] [data-col="${c.name}"]`);
      const to = erd.querySelector(`[data-table="${c.fk.table}"] .erhead`);
      if (!from || !to) continue;
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
      const y1 = a.top + a.height / 2 - base.top, y2 = b.top + b.height / 2 - base.top;
      let d, x2;
      if (Math.abs((a.left + a.width / 2) - (b.left + b.width / 2)) < 30) {
        // same column: leave and enter on the left, curving round the outside
        const x1 = a.left - base.left;
        x2 = b.left - base.left;
        const bend = 28 + Math.min(40, Math.abs(y2 - y1) / 12);
        d = `M${x1} ${y1}C${x1 - bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
      } else {
        const left = b.left + b.width / 2 < a.left + a.width / 2;
        const x1 = (left ? a.left : a.right) - base.left;
        x2 = (left ? b.right : b.left) - base.left;
        const bend = Math.max(30, Math.abs(x2 - x1) / 2);
        d = `M${x1} ${y1}C${x1 + (left ? -bend : bend)} ${y1} ${x2 + (left ? bend : -bend)} ${y2} ${x2} ${y2}`;
      }
      paths.push(s('path', { d, 'data-from': t.name, 'data-to': c.fk.table, style: `--i:${paths.length}` }), s('circle', { cx: x2, cy: y2, r: 4, 'data-from': t.name, 'data-to': c.fk.table }));
    }
  }
  svg.replaceChildren(...paths);
}
addEventListener('resize', () => { if (tab === 'structure' && summary) drawLinks($('#erd'), $('#erd .erlines')); });
// Live update: change the row counts in place; rebuild only if a table was added
function updateStructure() {
  const erd = $('#erd');
  if (erd.querySelectorAll('.erbox').length !== summary.tables.length) return renderStructure();
  for (const t of summary.tables) {
    const small = erd.querySelector(`[data-table="${t.name}"] .erhead small`);
    if (small && small.textContent !== `${number(t.rows)} rows`) { small.textContent = `${number(t.rows)} rows`; small.closest('.erbox').classList.add('grew'); }
  }
}

// ---------- SQL ----------
const EXAMPLES = [
  ['Cheapest store for each part', `SELECT p.brand || ' ' || p.name AS part, s.name AS store, MIN(o.price) AS price, s.market
FROM offers o JOIN parts p ON p.id = o.part_id JOIN stores s ON s.id = o.store_id
WHERE o.in_stock = 1 GROUP BY o.part_id, s.market ORDER BY s.market, p.category, price`],
  ['Parts in each build', `SELECT b.name AS build, i.slot, p.brand || ' ' || p.name AS part, i.qty
FROM builds b JOIN build_items i ON i.build_id = b.id JOIN parts p ON p.id = i.part_id
ORDER BY b.updated_at DESC, i.rowid`],
  ['Quotation totals', `SELECT quote_no, customer_name, build_name, market, grand_total, created_at
FROM quotations ORDER BY id DESC`],
  ['Prices found per store', `SELECT s.market, s.name AS store, COUNT(o.part_id) AS prices, MAX(o.fetched_at) AS newest
FROM stores s LEFT JOIN offers o ON o.store_id = s.id GROUP BY s.id ORDER BY s.market, prices DESC`],
  ['Most expensive graphics cards', `SELECT p.brand, p.name, MIN(o.price) AS lowest_price, s.market
FROM parts p JOIN offers o ON o.part_id = p.id JOIN stores s ON s.id = o.store_id
WHERE p.category = 'gpu' AND o.in_stock = 1 GROUP BY p.id, s.market ORDER BY lowest_price DESC LIMIT 15`],
];
async function runSql() {
  $('#sqlerror').textContent = '';
  $('#run').disabled = true;
  try {
    const r = await api('/db/query', 'POST', { sql: $('#sql').value });
    $('#sqlmeta').textContent = `${number(r.rows.length)} ${r.rows.length === 1 ? 'row' : 'rows'} in ${r.ms} ms${r.truncated ? `, showing the first ${r.max}` : ''}`;
    $('#sqlgrid').replaceChildren(
      h('thead', {}, h('tr', {}, r.columns.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', {}, r.rows.length ? r.rows.map((row, i) => h('tr', { class: 'arrive', style: `--i:${Math.min(i, 20)}` },
        r.columns.map((c) => h('td', { class: typeof row[c] === 'number' ? 'num' : '' }, value(row[c], { name: c }, row)))))
        : h('tr', {}, h('td', { colspan: r.columns.length || 1, class: 'none' }, 'No rows.'))));
  } catch (err) {
    $('#sqlerror').textContent = err.message;
    $('#sqlmeta').textContent = '';
  } finally { $('#run').disabled = false; }
}

// ---------- tabs and live updates ----------
function selectTab(name) {
  tab = name;
  for (const t of ['tables', 'activity', 'structure', 'sql']) {
    $(`#tab-${t}`).setAttribute('aria-selected', String(t === name));
    $(`#panel-${t}`).hidden = t !== name;
  }
  if (name === 'activity') loadActivity().catch((err) => toast(err.message));
  if (name === 'structure') renderStructure();
}

async function poll() {
  if (!$('#auto').checked || document.hidden) return;
  try {
    const { changes } = await api('/db/changes');
    $('#live').classList.remove('off');
    if (changes === lastChanges) return;
    $('#live').classList.add('blink');
    setTimeout(() => $('#live').classList.remove('blink'), 700);
    await loadSummary();
    if (tab === 'tables') await loadRows();
    if (tab === 'activity') await loadActivity();
    else {
      const t = summary.tables.find((x) => x.name === 'activity');
      if (t && t.last_rowid > seenActivity && seenActivity) { $('#newact').hidden = false; $('#newact').textContent = `+${t.last_rowid - seenActivity}`; }
    }
    if (tab === 'structure') updateStructure();
  } catch {
    $('#live').classList.add('off');
  }
}

for (const t of ['tables', 'activity', 'structure', 'sql']) $(`#tab-${t}`).addEventListener('click', () => selectTab(t));
$('.tabs').addEventListener('keydown', (e) => {
  const order = ['tables', 'activity', 'structure', 'sql'];
  const i = order.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);
  if (i !== order.indexOf(tab) && order[i]) { selectTab(order[i]); $(`#tab-${order[i]}`).focus(); }
});
let typing;
$('#filter').addEventListener('input', () => {
  clearTimeout(typing);
  typing = setTimeout(() => { view = { ...view, q: $('#filter').value.trim(), offset: 0 }; lastRows = new Map(); loadRows().catch((err) => toast(err.message)); }, 250);
});
const page = (offset) => { view.offset = Math.max(0, offset); lastRows = new Map(); loadRows().catch((err) => toast(err.message)); };
$('#pagesize').addEventListener('change', () => page(0));
$('#prev').addEventListener('click', () => page(view.offset - Number($('#pagesize').value)));
$('#nextpage').addEventListener('click', () => page(view.offset + Number($('#pagesize').value)));
$('#closerow').addEventListener('click', () => $('#rowdlg').close());
$('#rowdlg').addEventListener('click', (e) => { if (e.target === $('#rowdlg')) $('#rowdlg').close(); });
$('#auto').addEventListener('change', () => { $('#live').classList.toggle('paused', !$('#auto').checked); if ($('#auto').checked) poll(); });
$('#run').addEventListener('click', runSql);
$('#sql').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runSql(); } });
$('#examples').replaceChildren(...EXAMPLES.map(([label, sql]) => h('button', { type: 'button', class: 'chip', onclick: () => { $('#sql').value = sql; runSql(); } }, label)));

async function start() {
  await loadSummary();
  const t = summary.tables.find((x) => x.name === 'activity');
  seenActivity = t?.last_rowid ?? 0;
  await loadRows();
  setInterval(poll, POLL_MS);
}
start().catch((err) => { toast(err.message); $('#tname').textContent = err.message; });
