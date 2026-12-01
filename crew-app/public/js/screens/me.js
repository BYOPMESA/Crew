import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { head, money } from '../lib/trip-ui.js';
import { link, screen } from '../lib/ui.js';

/**
 * "Where am I": how much of MY budget is left on this trip. It is only about the signed-in person: their own private budget
 * minus their share of what the crew has spent so far. Nobody else's budget or share is ever shown here.
 */
export async function meScreen(me, { params }) {
  document.title = 'Where am I · crew.com';
  const id = params.id;
  const d = await api('GET', `/trips/${id}/my-budget`);
  const hasBudget = d.budget_minor != null;
  const pct = hasBudget ? Math.min(100, Math.round((d.spent_minor / d.budget_minor) * 100)) : 0;
  const low = hasBudget && !d.over_budget && d.left_minor <= d.budget_minor * 0.2;

  const hero = hasBudget
    ? h('div', { class: `card mehero${d.over_budget ? ' over' : low ? ' low' : ''}` },
        h('div', { class: 'melabel' }, d.over_budget ? 'Over budget by' : 'Left to spend'),
        h('div', { class: 'meamount', role: 'status' }, money(Math.abs(d.left_minor))),
        h('div', { class: 'mesub' }, `of your ${money(d.budget_minor)} budget`),
        h('div', { class: 'metrack', role: 'progressbar', 'aria-label': 'Share of your budget spent', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, h('i', { style: `width:${pct}%` })),
        h('div', { class: 'menote' }, d.over_budget ? `You have spent ${money(d.spent_minor)}, which is ${money(d.spent_minor - d.budget_minor)} more than your budget.` : low ? 'Running low: less than a fifth of your budget is left.' : d.expense_count === 0 ? 'Nothing spent yet, so your whole budget is still available.' : `${pct}% of your budget is spent.`))
    : h('div', { class: 'card sec' },
        h('b', {}, "You haven't set a budget yet"),
        h('p', { class: 'small', style: 'margin:0;font-size:13px' }, 'Add one and this page will show how much you have left to spend on this trip.'),
        link(`/trips/${id}/preferences`, { class: 'cta' }, 'Set my budget'));

  const stats = h('div', { class: 'stats' },
    h('div', { class: 'm' }, h('b', {}, hasBudget ? money(d.budget_minor) : '—'), ' ', h('span', {}, 'Your budget')),
    h('div', { class: 'm' }, h('b', {}, money(d.spent_minor)), ' ', h('span', {}, 'Your share so far')),
    h('div', { class: 'm' }, h('b', {}, money(d.paid_by_me_minor)), ' ', h('span', {}, 'You paid upfront')));

  const biggest = Math.max(1, ...d.by_category.map((c) => c.amount_minor));
  const cats = d.by_category.length > 0 && h('div', { class: 'sec' }, h('span', { class: 'eyebrow' }, 'Where your money went'),
    h('div', { class: 'card bars' }, ...d.by_category.map((c) => h('div', { class: 'bar' }, h('span', {}, c.category), h('div', { class: 'tr' }, h('i', { style: `width:${Math.round((c.amount_minor / biggest) * 100)}%` })), h('span', {}, money(c.amount_minor))))));

  const recent = d.expenses.length > 0 && h('div', { class: 'sec' }, h('span', { class: 'eyebrow' }, 'Your share of recent expenses'),
    ...d.expenses.map((e) => h('div', { class: 'card rowbet', style: 'padding:12px 14px' },
      h('div', {}, h('b', { style: 'font-size:13.5px;display:block' }, e.description), h('span', { class: 'small', style: 'font-size:12px' }, `${e.category}${e.paid_by_me ? ' · you paid' : ''}`)),
      h('b', {}, money(e.my_share_minor)))));

  return screen(
    head(`/trips/${id}`, 'Back to trip', d.destination ?? d.trip_name, 'Where am ', h('em', {}, 'I?')),
    hero,
    stats,
    cats,
    recent,
    h('div', { class: 'small', style: 'font-size:12px' }, 'Only you can see this. Your budget is never shown to the crew; they only ever see the average.'),
    link(`/trips/${id}/expenses`, { class: 'cta2' }, 'Add or view expenses'),
  );
}
