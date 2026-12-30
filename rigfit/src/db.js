// Opens the SQLite database, creates the tables and loads the catalogue.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { markets, stores, parts } from './catalog.js';

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB = join(here, '..', 'data', 'rigfit.db');
const SNAPSHOT = join(here, '..', 'data', 'store-snapshot.json');

// Which file each open database uses, so the Database page can open a read-only copy
const files = new WeakMap();
export const fileOf = (db) => files.get(db);

export function openDb(file = process.env.RIGFIT_DB || DEFAULT_DB) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(readFileSync(join(here, 'schema.sql'), 'utf8'));
  // Databases made by the first version have no phrase column
  if (!db.prepare('PRAGMA table_info(parts)').all().some((c) => c.name === 'phrase')) db.exec('ALTER TABLE parts ADD COLUMN phrase TEXT');
  seed(db);
  files.set(db, file);
  return db;
}

// Run several writes as one all-or-nothing step
export function transaction(db, work) {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function seed(db) {
  transaction(db, () => {
    const market = db.prepare(`INSERT INTO markets (code, name, currency, locale, per_inr) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET name = excluded.name`);
    for (const m of markets) market.run(m.code, m.name, m.currency, m.locale, m.per_inr);

    const store = db.prepare(`INSERT INTO stores (id, market, name, base_url, search_url, adapter) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, base_url = excluded.base_url, search_url = excluded.search_url,
        adapter = CASE excluded.adapter WHEN 'auto' THEN stores.adapter ELSE excluded.adapter END`);
    for (const s of stores) store.run(s.id, s.market, s.name, s.base_url, s.search_url, s.adapter);

    const part = db.prepare(`INSERT INTO parts (id, category, brand, name, specs, search_text, phrase, match_all, match_none, estimate_inr)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET category = excluded.category, brand = excluded.brand, name = excluded.name,
        specs = excluded.specs, search_text = excluded.search_text, phrase = excluded.phrase, match_all = excluded.match_all,
        match_none = excluded.match_none, estimate_inr = excluded.estimate_inr`);
    for (const p of parts) {
      part.run(p.id, p.category, p.brand, p.name, JSON.stringify(p.specs), p.search, p.phrase,
        JSON.stringify(p.all), JSON.stringify(p.none), p.estimate);
    }

    // Real store prices saved earlier, so the site has dated prices even offline
    if (existsSync(SNAPSHOT)) {
      const offer = db.prepare(`INSERT OR IGNORE INTO offers (part_id, store_id, title, price, url, in_stock, fetched_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`);
      for (const o of JSON.parse(readFileSync(SNAPSHOT, 'utf8'))) {
        offer.run(o.part_id, o.store_id, o.title, o.price, o.url, o.in_stock, o.fetched_at);
      }
    }
  });
}

// Writes one line to the activity table. Repeated edits of the same build within
// two minutes are merged into one line, so autosave does not flood the log.
const MERGE_MS = 2 * 60 * 1000;
export function logActivity(db, { client = null, kind, ref = null, summary, data = null }) {
  const at = new Date().toISOString();
  if (kind === 'build.updated') {
    const last = db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 1').get();
    if (last && last.kind === kind && last.ref === ref && last.client_id === client && Date.now() - Date.parse(last.at) < MERGE_MS) {
      const before = JSON.parse(last.data ?? '{}');
      const merged = { ...before, ...data, changes: { ...before.changes, ...data?.changes } };
      db.prepare('UPDATE activity SET at = ?, summary = ?, data = ? WHERE id = ?')
        .run(at, String(summary(merged)).slice(0, 400), JSON.stringify(merged), last.id);
      return last.id;
    }
  }
  const text = typeof summary === 'function' ? summary(data) : summary;
  return db.prepare('INSERT INTO activity (at, client_id, kind, ref, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
    .run(at, client, kind, ref, String(text).slice(0, 400), data && JSON.stringify(data)).lastInsertRowid;
}
