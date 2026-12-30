// Tests every store from this computer:  npm run check-stores
import { openDb } from './db.js';
import { searchStore, pickOffer } from './pricing.js';

const db = openDb(':memory:');
const part = db.prepare("SELECT * FROM parts WHERE id = 'r5-7600'").get();
part.match_all = JSON.parse(part.match_all);
part.match_none = JSON.parse(part.match_none);
const rows = [];
for (const store of db.prepare('SELECT s.*, m.per_inr FROM stores s JOIN markets m ON m.code = s.market').all()) {
  try {
    const { products, adapter } = await searchStore(store, part.search_text, part.phrase);
    const offer = pickOffer(part, products, part.estimate_inr * store.per_inr);
    rows.push({ store: store.name, works: 'yes', via: adapter, results: products.length, 'Ryzen 5 7600': offer?.price ?? 'not listed' });
  } catch (err) {
    rows.push({ store: store.name, works: 'no', via: '-', results: 0, 'Ryzen 5 7600': err.cause?.code ?? err.message });
  }
}
console.table(rows);
