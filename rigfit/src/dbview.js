// The Database page's API: shows every table and row in data/rigfit.db, and runs read-only SQL.
// The server only listens on this computer (127.0.0.1), so this is a local admin view.
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { statSync } from 'node:fs';
import { relative } from 'node:path';
import { fileOf } from './db.js';

// What each table is for, shown next to its name
const ABOUT = {
  markets: 'Countries the site sells in, with currency and exchange rate',
  stores: 'Online shops whose prices are read',
  parts: 'The parts catalogue with sizes and specifications',
  offers: 'Latest price of each part at each store',
  store_checks: 'Result of the last price look-up, including "not listed" and errors',
  builds: 'Saved PC builds',
  build_items: 'The parts in each saved build',
  quotations: 'Quotations made for customers',
  quotation_items: 'Parts and prices copied into each quotation',
  clients: 'Each browser that used RigFit, and the build it has open',
  activity: 'Every change, newest first',
};
// Columns that hold the anonymous browser id. Only the first 8 characters are shown.
const BROWSER_ID = { builds: ['client_id'], quotations: ['client_id'], activity: ['client_id'], clients: ['id'] };
const MAX_ROWS = 500;
const READ_ONLY_SQL = /^\s*(select|with|pragma|explain)\b/i;

const q = (name) => `"${name.replace(/"/g, '""')}"`;
const short = (id) => (id ? String(id).slice(0, 8) : id);
const cell = (v) => (v instanceof Uint8Array ? `<${v.length} bytes>` : typeof v === 'bigint' ? Number(v) : v);

class BadRequest extends Error { status = 400; }

export function dbRoutes(db) {
  const router = express.Router();
  const file = fileOf(db);
  let reader;

  const tableNames = () => db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid")
    .all().map((t) => t.name);

  function columnsOf(name) {
    const fks = Object.fromEntries(db.prepare(`PRAGMA foreign_key_list(${q(name)})`).all().map((f) => [f.from, { table: f.table, column: f.to }]));
    return db.prepare(`PRAGMA table_info(${q(name)})`).all()
      .map((c) => ({ name: c.name, type: c.type || 'ANY', pk: c.pk > 0, notnull: !!c.notnull, fk: fks[c.name] ?? null }));
  }

  function tableOf(name) {
    if (!tableNames().includes(name)) throw Object.assign(new Error('No such table'), { status: 404 });
    return name;
  }

  // Shorten browser ids, and mark the ones that belong to the person looking
  function present(table, rows, me) {
    const hide = BROWSER_ID[table] ?? [];
    return rows.map((r) => {
      const out = {};
      for (const [k, v] of Object.entries(r)) out[k] = hide.includes(k) ? short(v) : cell(v);
      if (hide.some((k) => r[k] === me)) out._mine = 1;
      return out;
    });
  }

  function fileInfo() {
    if (!file || file === ':memory:') return { path: 'in memory', bytes: 0, wal_bytes: 0 };
    const size = (f) => { try { return statSync(f).size; } catch { return 0; } };
    const rel = relative(process.cwd(), file);
    return { path: (rel && !rel.startsWith('..') ? rel : file).replace(/\\/g, '/'), bytes: size(file), wal_bytes: size(`${file}-wal`) };
  }

  // A number that goes up with every row written through the app's connection. The page polls it.
  const changes = () => db.prepare('SELECT total_changes() AS n').get().n;

  router.get('/summary', (req, res) => {
    const tables = tableNames().map((name) => {
      const { rows, last } = db.prepare(`SELECT COUNT(*) AS rows, MAX(rowid) AS last FROM ${q(name)}`).get();
      return { name, about: ABOUT[name] ?? '', rows, last_rowid: last ?? 0, columns: columnsOf(name) };
    });
    const pragma = (p) => Object.values(db.prepare(`PRAGMA ${p}`).get() ?? {})[0];
    res.json({
      file: fileInfo(),
      sqlite: db.prepare('SELECT sqlite_version() AS v').get().v,
      journal: pragma('journal_mode'),
      page_size: pragma('page_size'),
      page_count: pragma('page_count'),
      changes: changes(),
      me: short(req.client),
      tables,
    });
  });

  router.get('/changes', (req, res) => res.json({ changes: changes() }));

  // One page of a table: ?limit=50&offset=0&q=search&sort=column&dir=asc
  router.get('/tables/:name', (req, res) => {
    const name = tableOf(req.params.name);
    const cols = columnsOf(name);
    const names = cols.map((c) => c.name);
    const limit = Math.min(200, Math.max(1, Math.trunc(Number(req.query.limit)) || 50));
    const offset = Math.max(0, Math.trunc(Number(req.query.offset)) || 0);
    const search = String(req.query.q ?? '').trim().slice(0, 100);
    const like = `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const where = search ? `WHERE ${names.map((c) => `CAST(${q(c)} AS TEXT) LIKE ? ESCAPE '\\'`).join(' OR ')}` : '';
    const args = search ? names.map(() => like) : [];
    const sort = names.includes(req.query.sort) ? `${q(req.query.sort)} ${req.query.dir === 'desc' ? 'DESC' : 'ASC'}, rowid DESC` : 'rowid DESC';
    const total = db.prepare(`SELECT COUNT(*) AS n FROM ${q(name)} ${where}`).get(...args).n;
    const rows = db.prepare(`SELECT rowid AS _rowid, * FROM ${q(name)} ${where} ORDER BY ${sort} LIMIT ? OFFSET ?`).all(...args, limit, offset);
    res.json({ name, about: ABOUT[name] ?? '', columns: cols, total, limit, offset, rows: present(name, rows, req.client) });
  });

  // The whole table as a CSV file, for Excel or Google Sheets
  router.get('/tables/:name/csv', (req, res) => {
    const name = tableOf(req.params.name);
    const names = columnsOf(name).map((c) => c.name);
    const rows = present(name, db.prepare(`SELECT * FROM ${q(name)} ORDER BY rowid`).all(), req.client);
    const esc = (v) => (v === null || v === undefined ? '' : /[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const csv = [names.join(','), ...rows.map((r) => names.map((c) => esc(r[c])).join(','))].join('\r\n');
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="rigfit-${name}.csv"` }).send(`\uFEFF${csv}`);
  });

  router.get('/activity', (req, res) => {
    const limit = Math.min(300, Math.max(1, Math.trunc(Number(req.query.limit)) || 100));
    const rows = db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT ?').all(limit);
    res.json({ items: rows.map((r) => ({ ...present('activity', [r], req.client)[0], data: r.data && JSON.parse(r.data) })) });
  });

  // SELECT only. A file database is read through a second, read-only connection, so nothing can be changed.
  // An in-memory database (tests) runs inside a transaction that is always rolled back.
  router.post('/query', (req, res) => {
    const sql = String(req.body?.sql ?? '').trim().replace(/;\s*$/, '');
    if (!sql) throw new BadRequest('Type a query first');
    if (sql.length > 5000) throw new BadRequest('That query is too long');
    if (!READ_ONLY_SQL.test(sql)) throw new BadRequest('Only reading is allowed here: start with SELECT, WITH, PRAGMA or EXPLAIN');
    if (/;\s*\S/.test(sql.replace(/'(?:[^']|'')*'|"(?:[^"]|"")*"/g, ''))) throw new BadRequest('Run one statement at a time');

    const started = performance.now();
    const run = (conn) => {
      const stmt = conn.prepare(sql);
      const rows = [];
      let truncated = false;
      for (const row of stmt.iterate()) {
        if (rows.length === MAX_ROWS) { truncated = true; break; }
        rows.push(row);
      }
      const columns = stmt.columns?.().map((c) => c.name) ?? Object.keys(rows[0] ?? {});
      return { columns, rows, truncated };
    };
    let result;
    try {
      if (file && file !== ':memory:') {
        reader ??= new DatabaseSync(file, { readOnly: true });
        result = run(reader);
      } else {
        db.exec('SAVEPOINT viewer');
        try { result = run(db); } finally { db.exec('ROLLBACK TO viewer; RELEASE viewer'); }
      }
    } catch (err) {
      throw new BadRequest(err.message || 'The query failed');
    }
    res.json({
      ...result,
      rows: result.rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, cell(v)]))),
      ms: Math.round((performance.now() - started) * 10) / 10,
      max: MAX_ROWS,
    });
  });

  return router;
}
