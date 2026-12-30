// Lists this browser's builds and quotations from the database.
import { $, h, api, ago, day, moneyFor, store, toast } from './ui.js';

async function load() {
  const { builds, quotes } = await api('/mine');
  const money = {};
  for (const m of new Set(quotes.map((q) => q.market))) money[m] = await moneyFor(m);
  $('#quotes').replaceChildren(...(quotes.length ? quotes.map((q) => h('li', {},
    h('a', { href: `/quote.html?no=${q.quote_no}` }, h('strong', {}, `${q.quote_no}, ${q.customer_name}`),
      h('small', {}, `${q.build_name}, ${day(q.created_at)}${Date.parse(q.valid_until) < Date.now() ? ', expired' : ''}`)),
    h('span', { class: 'price' }, money[q.market](q.grand_total)))) : [h('li', { class: 'none' }, 'No quotations yet. Finish a build, compare prices, then make one.')]));
  $('#builds').replaceChildren(...(builds.length ? builds.map((b) => h('li', {},
    h('a', { href: `/?build=${b.code}` }, h('strong', {}, b.name), h('small', {}, `${b.parts} ${b.parts === 1 ? 'part' : 'parts'}, changed ${ago(b.updated_at)}`)),
    h('a', { href: `/prices.html?build=${b.code}` }, 'Prices'),
    h('button', { type: 'button', class: 'link', 'aria-label': `Delete ${b.name}`, onclick: () => remove(b) }, 'Delete'))) : [h('li', { class: 'none' }, 'No saved builds yet.')]));
}
async function remove(b) {
  if (!confirm(`Delete the build "${b.name}"? Quotations made from it are kept.`)) return;
  try {
    await api(`/builds/${b.code}`, 'DELETE');
    if (store.get('rigfit.build') === b.code) store.set('rigfit.build', null);
    await load();
  } catch (err) { toast(err.message); }
}
load().catch((err) => toast(err.message));
