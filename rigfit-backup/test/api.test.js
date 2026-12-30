import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { presets } from '../src/catalog.js';

const db = openDb(':memory:');
db.exec('DELETE FROM offers');
const server = createApp(db).listen(0);
const url = () => `http://localhost:${server.address().port}/api`;
test.after(() => server.close());

let cookie;
const call = async (path, method = 'GET', body, as = cookie) => {
  const res = await fetch(url() + path, { method, headers: { 'Content-Type': 'application/json', ...(as ? { Cookie: as } : {}) }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
};
const items = Object.fromEntries(Object.entries(presets.find((p) => p.id === 'mid').items).map(([k, part]) => [k, { part, qty: 1 }]));
let code;

test('a build is saved to and read from the database', async () => {
  const made = await call('/builds', 'POST', { name: 'Test PC', market: 'IN', items });
  cookie = made.cookie;
  code = made.data.code;
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM build_items').get().n, Object.keys(items).length);
  const read = await call(`/builds/${code}`);
  assert.equal(read.data.name, 'Test PC');
  assert.equal(read.data.items.cpu.part, items.cpu.part);
});

test('cheapest store wins, a chosen store overrides it, and the quotation keeps its price', async () => {
  const add = db.prepare("INSERT INTO offers VALUES (?, ?, 'Ryzen 5 9600X', ?, 'https://shop.example/x', ?, ?, 0)");
  const at = new Date().toISOString();
  add.run('r5-9600x', 'md', 21000, 1, at);
  add.run('r5-9600x', 'prime', 20000, 1, at);
  add.run('r5-9600x', 'vedant', 15000, 0, at);      // cheaper but out of stock
  const cpu = async () => (await call(`/builds/${code}/prices`)).data.lines.find((l) => l.slot === 'cpu').offer;
  assert.deepEqual([(await cpu()).price, (await cpu()).store], [20000, 'PrimeABGB']);
  await call(`/builds/${code}`, 'PUT', { name: 'Test PC', market: 'IN', items: { ...items, cpu: { ...items.cpu, store: 'md' } } });
  assert.equal((await cpu()).price, 21000);

  const made = await call('/quotes', 'POST', { build: code, name: 'Sample Customer', service: 500 });
  assert.equal(made.status, 200);
  db.prepare("UPDATE offers SET price = 99999 WHERE part_id = 'r5-9600x'").run();
  const q = (await call(`/quotes/${made.data.quote_no}`)).data;
  assert.equal(q.items.find((i) => i.slot === 'cpu').unit_price, 21000);
  assert.equal(q.grand_total, q.items.reduce((t, i) => t + i.unit_price * i.qty, 0) + 500);
  assert.equal((await call(`/quotes/${made.data.quote_no}`, 'GET', undefined, 'rigfit=00000000-0000-0000-0000-000000000000')).status, 404);
});

test('a build that does not fit cannot be quoted', async () => {
  const bad = await call('/builds', 'POST', { name: 'Bad', market: 'IN', items: { ...items, case: { part: 'nr200p' } } });
  const res = await call('/quotes', 'POST', { build: bad.data.code, name: 'Sample Customer' });
  assert.equal(res.status, 400);
  assert.match(res.data.error, /Fix this first/);
});

test('a typed-in price is saved and used', async () => {
  assert.equal((await call('/parts/a750gl/price', 'POST', { market: 'IN', store: 'elite', price: 7999 })).status, 200);
  const psu = (await call(`/builds/${code}/prices`)).data.lines.find((l) => l.slot === 'psu').offer;
  assert.deepEqual([psu.price, psu.store], [7999, 'EliteHubs']);
  assert.equal((await call('/parts/a750gl/price', 'POST', { market: 'IN', store: 'zah', price: 7999 })).status, 400);
  assert.equal((await call('/parts/a750gl/price', 'POST', { market: 'IN', store: 'elite', price: -5 })).status, 400);
});

test('Pakistan comes first and has its own starter builds, made of parts with a saved store price', async () => {
  const { markets, presets: ready } = (await call('/config')).data;
  assert.deepEqual(markets.map((m) => m.code), ['PK', 'IN']);
  for (const m of markets) assert.equal(ready.filter((p) => p.market === m.code).length, 5);
  const fresh = openDb(':memory:');
  const priced = fresh.prepare("SELECT 1 FROM offers o JOIN stores s ON s.id = o.store_id WHERE o.part_id = ? AND s.market = 'PK' AND o.in_stock = 1");
  for (const p of ready.filter((x) => x.market === 'PK')) for (const id of Object.values(p.items)) assert.ok(priced.get(id), `${p.name}: ${id}`);
});

test('bad input is refused', async () => {
  assert.equal((await call('/parts?market=XX')).status, 400);
  assert.equal((await call('/builds', 'POST', { market: 'IN', items: { cpu: { part: '4000d' } } })).status, 400);
  assert.equal((await call('/quotes', 'POST', { build: code, name: '' })).status, 400);
  assert.equal((await call('/builds/nope')).status, 404);
});
