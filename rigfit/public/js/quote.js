// Shows one saved quotation, ready to print or save as PDF.
import { $, h, api, day, moneyFor } from './ui.js';
import { slotName } from './compat.js';

async function start() {
  const q = await api(`/quotes/${encodeURIComponent(new URLSearchParams(location.search).get('no') ?? '')}`);
  const money = await moneyFor(q.market);
  document.title = `Quotation ${q.quote_no}`;
  $('#no').textContent = q.quote_no;
  $('#to').replaceChildren(h('strong', {}, q.customer_name), ...[q.customer_phone, q.customer_email].filter(Boolean).map((x) => h('span', {}, x)));
  $('#date').textContent = day(q.created_at);
  $('#valid').textContent = day(q.valid_until);
  $('#build').textContent = q.build_name;
  $('#rows').replaceChildren(...q.items.map((i) => h('tr', {},
    h('td', {}, slotName(i.slot)),
    h('td', {}, i.url ? h('a', { href: i.url, target: '_blank', rel: 'noopener noreferrer' }, i.part_name) : i.part_name),
    h('td', {}, i.store_name ?? 'Estimate', i.priced_at && h('small', {}, `price on ${new Date(i.priced_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`)),
    h('td', { class: 'num' }, String(i.qty)), h('td', { class: 'num' }, money(i.unit_price)), h('td', { class: 'num' }, money(i.unit_price * i.qty)))));
  const line = (label, value, cls) => h('div', { class: cls }, h('dt', {}, label), h('dd', {}, value));
  $('#totals').replaceChildren(line('Parts', money(q.parts_total)),
    q.service_charge ? line('Assembly and service', money(q.service_charge)) : '', line('Total', money(q.grand_total), 'grand'));

  const byStore = new Map();
  for (const i of q.items.filter((x) => x.store_name)) byStore.set(i.store_name, (byStore.get(i.store_name) ?? 0) + i.unit_price * i.qty);
  $('#buy').replaceChildren(...[...byStore].sort((a, b) => b[1] - a[1]).map(([name, total]) => h('li', {}, h('strong', {}, name), ` ${money(total)}: `,
    q.items.filter((i) => i.store_name === name).map((i) => i.part_name).join(', '))));
  const guesses = q.items.filter((i) => !i.store_name);
  if (guesses.length) $('#buy').append(h('li', {}, h('strong', {}, 'Ask a store for a price'), `: ${guesses.map((i) => i.part_name).join(', ')}`));

  $('#notes').replaceChildren(h('li', {}, `All parts were checked and fit together. Power at full load is about ${q.power_draw} W.`),
    ...q.warnings.map((w) => h('li', {}, w)),
    h('li', {}, 'Store prices change daily. Delivery is not included.'),
    guesses.length ? h('li', {}, `${guesses.length} ${guesses.length === 1 ? 'price is an estimate' : 'prices are estimates'} because no store price was found.`) : '');
  $('#sheet').hidden = false;
}
$('#print').addEventListener('click', () => window.print());
start().catch((err) => { $('#problem').textContent = err.message; $('#print').hidden = true; });
