import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { presets } from '../src/catalog.js';

// A real file, so the SQL console uses its read-only connection as it does in the app
const dir = mkdtempSync(join(tmpdir(), 'rigfit-'));
const db = openDb(join(dir, 'test.db'));
const server = createApp(db).listen(0);
const url = () => `http://localhost:${server.address().port}/api`;
test.after(() => {
  server.close();
  db.close();
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows keeps the read-only copy locked until exit */ }
});

let cookie;
const call = async (path, method = 'GET', body) => {
  const res = await fetch(url() + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
  cookie ??= res.headers.get('set-cookie')?.split(';')[0];
  const type = res.headers.get('content-type') ?? '';
  return { status: res.status, data: type.includes('json') ? await res.json() : await res.text(), type };
};
const items = Object.fromEntries(Object.entries(presets.find((p) => p.id === 'mid').items).map(([k, part]) => [k, { part, qty: 1 }]));
let code;

test('the open build and country are kept in the database, not the browser', async () => {
  assert.deepEqual((await call('/me')).data, { market: null, build: null });
  code = (await call('/builds', 'POST', { name: 'Desk PC', market: 'IN', items })).data.code;
  assert.equal((await call('/me', 'PUT', { market: 'IN', build: code })).status, 200);
  assert.deepEqual((await call('/me')).data, { market: 'IN', build: code });
  assert.equal(db.prepare('SELECT current_build FROM clients WHERE current_build = ?').get(code).current_build, code);
  assert.equal((await call('/me', 'PUT', { build: 'someone-else' })).status, 404);
});

test('changes are written to the activity table, and quick edits are merged', async () => {
  const kinds = () => db.prepare('SELECT kind FROM activity ORDER BY id').all().map((r) => r.kind).filter((k) => k !== 'rates.updated');
  assert.deepEqual(kinds(), ['build.created']);
  await call(`/builds/${code}`, 'PUT', { name: 'Desk PC', market: 'IN', items: { ...items, ram: { ...items.ram, qty: 2 } } });
  await call(`/builds/${code}`, 'PUT', { name: 'Office PC', market: 'IN', items: { ...items, ram: { ...items.ram, qty: 2 } } });
  await call(`/builds/${code}`, 'PUT', { name: 'Office PC', market: 'IN', items: { ...items, ram: { ...items.ram, qty: 2 } } });   // no change
  assert.deepEqual(kinds(), ['build.created', 'build.updated']);
  const edit = db.prepare("SELECT summary FROM activity WHERE kind = 'build.updated'").get().summary;
  assert.match(edit, /Office PC/);
  assert.match(edit, /memory kits: 2/);
  assert.match(edit, /renamed/);

  await call('/parts/a750gl/price', 'POST', { market: 'IN', store: 'elite', price: 7999 });
  assert.match(db.prepare("SELECT summary FROM activity WHERE kind = 'price.typed'").get().summary, /EliteHubs/);
});

test('the database page lists every table with its columns and rows', async () => {
  const { data } = await call('/db/summary');
  const names = data.tables.map((t) => t.name);
  for (const t of ['markets', 'parts', 'offers', 'builds', 'build_items', 'quotations', 'clients', 'activity']) assert.ok(names.includes(t), t);
  assert.ok(data.file.bytes > 0);
  assert.equal(data.tables.find((t) => t.name === 'builds').rows, 1);
  assert.deepEqual(data.tables.find((t) => t.name === 'build_items').columns.find((c) => c.name === 'part_id').fk, { table: 'parts', column: 'id' });

  const builds = (await call('/db/tables/builds')).data;
  assert.equal(builds.rows[0].name, 'Office PC');
  assert.equal(builds.rows[0].client_id.length, 8, 'browser ids are shortened');
  assert.equal(builds.rows[0]._mine, 1);

  const found = (await call('/db/tables/parts?q=9600X&limit=5')).data;
  assert.ok(found.total >= 1 && found.rows.every((r) => JSON.stringify(r).includes('9600X')));
  const sorted = (await call('/db/tables/parts?sort=estimate_inr&dir=desc&limit=3')).data.rows.map((r) => r.estimate_inr);
  assert.deepEqual(sorted, [...sorted].sort((a, b) => b - a));
  assert.equal((await call('/db/tables/nope')).status, 404);

  const csv = await call('/db/tables/markets/csv');
  assert.match(csv.type, /text\/csv/);
  assert.match(csv.data, /^\uFEFF?code,name,currency/);
});

test('the change counter goes up when data is added', async () => {
  const before = (await call('/db/changes')).data.changes;
  await call('/me', 'PUT', { market: 'PK', build: code });
  assert.ok((await call('/db/changes')).data.changes > before);
});

test('the SQL box reads but never writes', async () => {
  const ok = await call('/db/query', 'POST', { sql: 'SELECT code, name FROM builds' });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.data.columns, ['code', 'name']);
  assert.equal(ok.data.rows[0].name, 'Office PC');

  for (const sql of ['DELETE FROM builds', 'DROP TABLE parts', "SELECT 1; DELETE FROM builds", "WITH x AS (SELECT 1) DELETE FROM builds", 'SELECT * FROM missing_table']) {
    assert.equal((await call('/db/query', 'POST', { sql })).status, 400, sql);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM builds').get().n, 1);
  assert.equal((await call('/db/query', 'POST', { sql: "SELECT 'a;b' AS t" })).data.rows[0].t, 'a;b');
});

test('deleting the open build clears it and is logged', async () => {
  await call(`/builds/${code}`, 'DELETE');
  assert.deepEqual((await call('/me')).data, { market: 'PK', build: null });
  assert.ok(db.prepare("SELECT 1 FROM activity WHERE kind = 'build.deleted' AND ref = ?").get(code));
  const feed = (await call('/db/activity')).data.items;
  assert.equal(feed[0].kind, 'build.deleted');
});
