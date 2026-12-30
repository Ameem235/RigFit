// Prints what is stored in the database:  npm run show-db
import { openDb } from './db.js';

const db = openDb();
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all();
console.log('\nTables');
console.table(tables.map(({ name }) => ({ table: name, rows: db.prepare(`SELECT COUNT(*) AS n FROM ${name}`).get().n })));
const show = (title, sql) => { console.log(`\n${title}`); console.table(db.prepare(sql).all().map((r) => ({ ...r }))); };
show('Newest builds', 'SELECT code, name, market, updated_at FROM builds ORDER BY id DESC LIMIT 5');
show('Newest store prices', 'SELECT part_id, store_id, price, in_stock, fetched_at FROM offers ORDER BY fetched_at DESC LIMIT 10');
show('Latest activity', 'SELECT at, kind, summary FROM activity ORDER BY id DESC LIMIT 8');
show('Newest quotations', 'SELECT quote_no, build_name, customer_name, grand_total, created_at FROM quotations ORDER BY id DESC LIMIT 5');
