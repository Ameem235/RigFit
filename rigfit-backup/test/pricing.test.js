// The product data below is made up to test the readers. It is never shown on the site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePricing, matches, pickOffer, readHtml, readShopify, readWoo, searchStore } from '../src/pricing.js';
import { openDb } from '../src/db.js';
import { parts } from '../src/catalog.js';

const part = (id) => { const p = parts.find((x) => x.id === id); return { ...p, match_all: p.all, match_none: p.none }; };

test('titles match only the exact model', () => {
  const yes = [['r5-7600', 'AMD Ryzen 5 7600 Desktop Processor (100-100001015BOX)'],
    ['5060ti-asus', 'ASUS Dual GeForce RTX 5060 Ti 16 GB GDDR7 OC Edition'],
    ['d4-16-lpx', 'Corsair Vengeance LPX 16GB (2x8GB) DDR4 3200MHz CL16'],
    ['5060-msi', 'MSI GeForce RTX 5060 8G VENTUS 2X OC'], ['nv3-1t', 'Kingston NV3 1TB PCIe 4.0 NVMe M.2 SSD']];
  const no = [['r5-7600', 'AMD Ryzen 5 7600X Desktop Processor'], ['5060-msi', 'MSI GeForce RTX 5060 Ti 16G VENTUS 2X OC'],
    ['r5-7600', 'Ryzen 5 7600 + B650 Motherboard Combo'],
    ['r9-9950x', 'ASUS Agent Computer PC – AMD Ryzen 9 9950X, ROG Astral GeForce RTX 5090 32GB, 128GB DDR5'], ['5060ti-asus', 'ASUS Dual GeForce RTX 5060 Ti 8GB GDDR7'],
    ['9070-sap', 'Sapphire Pulse Radeon RX 9070 XT 16GB'], ['nv3-1t', 'Kingston NV3 2TB NVMe SSD']];
  for (const [id, title] of yes) assert.equal(matches(part(id), title), true, title);
  for (const [id, title] of no) assert.equal(matches(part(id), title), false, title);
});

test('boxed and tray processors, and ASUS Dual cards, are not mixed up', () => {
  assert.equal(matches(part('r5-5600-t'), 'AMD Ryzen 5 5600 Desktop Processor – Tray'), true);
  assert.equal(matches(part('r5-5600'), 'AMD Ryzen 5 5600 Desktop Processor – Tray'), false);
  assert.equal(matches(part('r5-5600-t'), 'AMD Ryzen 5 5600 Desktop Processor – Box'), false);
  assert.equal(matches(part('5060-asus'), 'PNY NVIDIA GeForce RTX 5060 8GB Dual Fan Graphics Card'), false);
});

test('WooCommerce shops are searched with the short phrase, other shops with the full name', async (t) => {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (u) => { asked.push(decodeURIComponent(u)); return new Response('[]', { status: 200 }); });
  const p = part('5060-msi');
  await searchStore({ adapter: 'woo', base_url: 'https://shop.example' }, p.search, p.phrase);
  await searchStore({ adapter: 'html', base_url: 'https://shop.example', search_url: 'https://shop.example/?q={q}' }, p.search, p.phrase);
  assert.match(asked[0], /search=VENTUS 2X$/);
  assert.match(asked[1], /q=MSI RTX 5060 Ventus 2X$/);
});

test('WooCommerce feed: price is in the smallest unit', () => {
  const [p] = readWoo([{ name: 'AMD Ryzen 5 7600 &#8211; Box', permalink: 'https://shop.example/p', prices: { price: '1749900', currency_minor_unit: 2 }, is_in_stock: true }]);
  assert.deepEqual(p, { title: 'AMD Ryzen 5 7600 – Box', price: 17499, url: 'https://shop.example/p', in_stock: 1 });
  assert.throws(() => readWoo({ code: 'rest_no_route' }));
});
test('Shopify feed', () => {
  const [p] = readShopify({ resources: { results: { products: [{ title: 'Ryzen 5 7600', price: '17499.00', url: '/products/x?_pos=1', available: false }] } } }, 'https://shop.example');
  assert.deepEqual(p, { title: 'Ryzen 5 7600', price: 17499, url: 'https://shop.example/products/x', in_stock: 0 });
});
test('plain HTML: takes the sale price and stock state from each card', () => {
  const html = `<div class="grid">
    <div class="card"><a href="/a"><img></a><h3><a href="/a">AMD Ryzen 5 7600 Processor</a></h3><span class="price-old">₹24,500</span> <span class="price-new">₹17,499</span></div>
    <div class="card"><h3><a href="/b">AMD Ryzen 7 7700 Processor</a></h3><span>Rs. 26,000</span><b>Out of stock</b></div></div>`;
  assert.deepEqual(readHtml(html, 'https://shop.example').map((p) => [p.url, p.price, p.in_stock]),
    [['https://shop.example/a', 17499, 1], ['https://shop.example/b', 26000, 0]]);
});
test('in-stock beats cheaper but sold out, and odd prices are ignored', () => {
  const t = 'AMD Ryzen 5 7600 Processor';
  const list = [{ title: t, price: 16000, in_stock: 0 }, { title: t, price: 17500, in_stock: 1 }, { title: t, price: 499, in_stock: 1 }];
  assert.equal(pickOffer(part('r5-7600'), list, 17500).price, 17500);
});
test('a price next to "66% off" is not misread, and the product name beats "Quick view"', () => {
  const html = `<div class="card"><a href="/c">Quick view of this</a><h3><a href="/c">AMD Ryzen 5 7600X Processor with Graphics</a></h3>
    <span class="price"><span class="del"><span>&#8377;49,000</span></span><span class="ins"><span>&#8377;16,600</span></span><span>66% off</span></span></div>`;
  assert.deepEqual(readHtml(html, 'https://shop.example'), [{ title: 'AMD Ryzen 5 7600X Processor with Graphics', price: 16600, url: 'https://shop.example/c', in_stock: 1 }]);
});
test('after two refusals a store is left alone', async (t) => {
  const db = openDb(':memory:');
  db.exec("UPDATE stores SET adapter = 'manual' WHERE id <> 'prime'");
  let asked = 0;
  t.mock.method(globalThis, 'fetch', async () => { asked++; return new Response('no', { status: 403 }); });
  const pricing = makePricing(db);
  for (const id of ['r5-7600', 'r5-9600x', 'nv3-1t', 'ak400']) await pricing.refreshPart(id, 'IN');
  assert.equal(asked, 2);
  assert.equal(pricing.offersFor('ak400', 'IN').find((o) => o.store_id === 'prime').status, 'error');
});
