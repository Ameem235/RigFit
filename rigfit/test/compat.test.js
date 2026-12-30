import test from 'node:test';
import assert from 'node:assert/strict';
import { checkBuild, fitOf, radiatorSpot } from '../public/js/compat.js';
import { parts, presets } from '../src/catalog.js';

const get = (id) => { const p = parts.find((x) => x.id === id); assert.ok(p, `no part ${id}`); return p; };
const build = (items, ramQty = 1) => ({ ...Object.fromEntries(Object.entries(items).map(([k, id]) => [k, get(id)])), ramQty });
const errors = (b) => checkBuild(b).errors.map((e) => e.title);

test('every ready-made build is complete and fits', () => {
  for (const p of presets) {
    const r = checkBuild(build(p.items, p.qty?.ram));
    assert.deepEqual([r.errors, r.warnings, r.missing], [[], [], []], p.name);
  }
});
test('wrong socket is an error', () => assert.ok(errors(build({ cpu: 'i5-12400f', board: 'b650-gp' })).includes('Processor does not fit the motherboard')));
test('DDR4 memory in a DDR5 board is an error', () => assert.ok(errors(build({ ram: 'd4-16-lpx', board: 'b650-gp' })).includes('Memory does not fit the motherboard')));
test('too many sticks', () => {
  assert.deepEqual(errors(build({ ram: 'd4-16-lpx', board: 'b450m-a' }, 1)), []);
  assert.ok(errors(build({ ram: 'd4-16-lpx', board: 'b450m-a' }, 2)).includes('Not enough memory slots'));
});
test('long card in a small case', () => assert.ok(errors(build({ gpu: '5080-gb', case: 'nr200p' })).includes('Graphics card is too long for the case')));
test('ATX board in a Mini-ITX case', () => assert.ok(errors(build({ board: 'b650-gp', case: 'nr200p' })).includes('Motherboard is too big for the case')));
test('tall cooler in a slim case', () => assert.ok(errors(build({ cooler: 'nh-d15', case: 'q300l' })).includes('Cooler is too tall for the case')));
test('radiator goes to the top, then the front, or nowhere', () => {
  assert.equal(radiatorSpot(get('lf3-360'), get('l216')), 'top');
  assert.equal(radiatorSpot(get('lf3-360'), get('4000d')), 'front');
  assert.equal(radiatorSpot(get('lf3-360'), get('q300l')), null);
});
test('small power supply for a big card', () => assert.ok(errors(build({ cpu: 'r9-9950x', gpu: '5080-gb', psu: 'a550bn' })).includes('Power supply is too small')));
test('processor without graphics or cooler', () => {
  const found = errors(build({ cpu: 'r5-7500f' }));
  assert.ok(found.includes('Processor needs a cooler') && found.includes('Nothing to show a picture'));
});
test('two M.2 drives on a board with one slot', () => assert.ok(errors(build({ board: 'b450m-a', storage: 'nv3-1t', storage2: 'nv3-2t' })).includes('Not enough M.2 slots')));
test('picker marks clashes but does not blame a part for empty slots', () => {
  const b = build({ board: 'b650-gp' });
  assert.ok(fitOf(b, 'cpu', get('i5-12400f')).error);
  assert.equal(fitOf(b, 'cpu', get('r5-7500f')).error, null);
});
