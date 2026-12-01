import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { firstName } from '../lib/format.js';
import { budgetCard, head, money } from '../lib/trip-ui.js';
import { bottomNav, busy, errorBox, link, screen } from '../lib/ui.js';

const CATEGORIES = ['Stay', 'Food', 'Travel', 'Activities', 'Other'];

/** A18 / B09: what the crew has spent, where it went, and an add-expense sheet. */
export async function expensesScreen(me, { params }) {
  document.title = 'Expenses · crew.com';
  const id = params.id;
  // The budget card is a bonus: if it cannot be loaded, the expenses still show.
  const loadBudget = () => api('GET', `/trips/${id}/my-budget`).catch(() => null);
  let [data, budget] = await Promise.all([api('GET', `/trips/${id}/expenses`), loadBudget()]);
  let filter = 'All';
  let sheetOpen = false;
  const root = h('div', { class: 'sec', style: 'gap:12px;flex:1' });

  async function reload() {
    [data, budget] = await Promise.all([api('GET', `/trips/${id}/expenses`), loadBudget()]); // adding an expense changes what is left
    paint();
  }

  function sheet() {
    const err = errorBox();
    const description = h('input', { id: 'exp-desc', type: 'text', maxlength: 120, required: true, autocomplete: 'off', placeholder: 'e.g. Dinner at Thalassa' });
    const amount = h('input', { id: 'exp-amount', type: 'number', inputmode: 'decimal', min: '0.01', step: '0.01', placeholder: '0' });
    let category = 'Food';
    const catChips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Category' });
    const paintCats = () => catChips.replaceChildren(...CATEGORIES.map((c) => h('button', { type: 'button', class: `chip${c === category ? ' sel' : ''}`, 'aria-pressed': String(c === category), onclick: () => { category = c; paintCats(); } }, c)));
    paintCats();
    const payer = h('select', { id: 'exp-payer', style: 'width:100%;height:100%;border:0;background:transparent;font:inherit' }, data.members.map((m) => h('option', { value: m.user_id, selected: m.user_id === me.id }, m.user_id === me.id ? `${m.display_name} (you)` : m.display_name)));
    const boxes = data.members.map((m) => h('input', { type: 'checkbox', id: `split-${m.user_id}`, checked: true, value: m.user_id }));
    const submit = h('button', { class: 'cta', type: 'submit' }, 'Add expense');
    return h('form', {
      class: 'card sec',
      novalidate: true,
      'aria-label': 'Add an expense',
      onsubmit: async (e) => {
        e.preventDefault();
        err.clear();
        const value = Number(amount.value);
        if (!description.value.trim()) return err.show('Say what it was for.');
        if (!Number.isFinite(value) || value <= 0) return err.show('Enter an amount above zero.');
        const participants = boxes.filter((b) => b.checked).map((b) => b.value);
        if (!participants.length) return err.show('Choose at least one person to split with.');
        try {
          await busy(submit, 'Adding…', () => api('POST', `/trips/${id}/expenses`, { description: description.value.trim(), amount_rupees: value, category, payer_id: payer.value, participant_ids: participants }));
          sheetOpen = false;
          await reload();
        } catch (error) {
          err.show(error.message);
        }
      },
    },
    h('b', {}, 'Add an expense'),
    h('div', { class: 'sec' }, h('label', { class: 'eyebrow', for: 'exp-desc' }, 'What was it for?'), h('div', { class: 'field' }, description)),
    h('div', { class: 'sec' }, h('label', { class: 'eyebrow', for: 'exp-amount' }, 'Amount'), h('div', { class: 'field' }, h('span', { class: 'prefix' }, '₹'), amount)),
    h('div', { class: 'sec' }, h('span', { class: 'eyebrow' }, 'Category'), catChips),
    h('div', { class: 'sec' }, h('label', { class: 'eyebrow', for: 'exp-payer' }, 'Paid by'), h('div', { class: 'field' }, payer)),
    h('fieldset', { style: 'border:0;padding:0;margin:0' }, h('legend', { class: 'eyebrow' }, 'Split equally between'),
      ...data.members.map((m, i) => h('div', { style: 'display:flex;gap:8px;align-items:center;padding:4px 0' }, boxes[i], h('label', { for: `split-${m.user_id}` }, m.user_id === me.id ? `${m.display_name} (you)` : m.display_name)))),
    err.node,
    submit,
    h('button', { type: 'button', class: 'cta2', onclick: () => { sheetOpen = false; paint(); } }, 'Cancel'));
  }

  function paint() {
    const shown = data.expenses.filter((e) => filter === 'All' || e.category === filter);
    const biggest = Math.max(1, ...data.by_category.map((c) => c.amount_minor));
    root.replaceChildren(...[
      budget && budgetCard(budget, id),
      h('div', { class: 'stats' },
        h('div', { class: 'm' }, h('b', {}, money(data.total_minor)), ' ', h('span', {}, 'Trip total')),
        h('div', { class: 'm' }, h('b', {}, money(data.my_share_minor)), ' ', h('span', {}, 'Your share'))),
      data.i_owe_minor > 0 && h('div', { class: 'small center' }, `You owe ${money(data.i_owe_minor)} right now.`),
      sheetOpen ? sheet() : h('button', { type: 'button', class: 'cta', onclick: () => { sheetOpen = true; paint(); document.getElementById('exp-desc')?.focus(); } }, '+ Add expense'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by category' }, ['All', ...CATEGORIES].map((c) => h('button', { type: 'button', class: `chip${c === filter ? ' sel' : ''}`, 'aria-pressed': String(c === filter), onclick: () => { filter = c; paint(); } }, c))),
      data.by_category.length > 0 && h('div', { class: 'sec' }, h('span', { class: 'eyebrow' }, 'Where it went'),
        h('div', { class: 'card bars' }, ...data.by_category.map((c) => h('div', { class: 'bar' }, h('span', {}, c.category), h('div', { class: 'tr' }, h('i', { style: `width:${Math.round((c.amount_minor / biggest) * 100)}%` })), h('span', {}, `${Math.round((c.amount_minor / Math.max(1, data.total_minor)) * 100)}%`))))),
      shown.length === 0
        ? h('div', { class: 'card small' }, data.expenses.length ? 'No expenses in this category.' : 'No expenses yet. Add the first one above.')
        : h('div', { class: 'sec', style: 'gap:8px' }, ...shown.map((e) => h('div', { class: 'card rowbet', style: 'padding:12px 14px' },
            h('div', {}, h('b', { style: 'font-size:13px;display:block' }, e.description), h('span', { class: 'small' }, `${e.category} · paid by ${e.payer_id === me.id ? 'you' : firstName(e.payer_name)} · split ${e.split_count} way${e.split_count === 1 ? '' : 's'}`)),
            h('b', {}, money(e.amount_minor))))),
      link(`/trips/${id}/settle`, { class: 'txtbtn', style: 'font-size:13px' }, 'Settle up →'),
    ].filter(Boolean)); // replaceChildren would print a literal "false" for a skipped item
  }
  paint();
  return screen(head(`/trips/${id}`, 'Back to trip', 'Trip expenses', h('em', {}, 'Expenses.')), root, bottomNav('expenses', id));
}
