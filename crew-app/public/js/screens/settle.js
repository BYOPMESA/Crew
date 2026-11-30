import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { firstName } from '../lib/format.js';
import { head, money } from '../lib/trip-ui.js';
import { bottomNav, busy, errorBox, link, screen } from '../lib/ui.js';

/** A19 / B10: the fewest payments that settle everyone. "Mark paid" records a payment (cash or any other way). */
export async function settleScreen(me, { params }) {
  document.title = 'Settle up · crew.com';
  const id = params.id;
  let data = await api('GET', `/trips/${id}/settle`);
  const err = errorBox();
  const root = h('div', { class: 'sec', style: 'gap:12px;flex:1' });

  async function markPaid(p, button) {
    err.clear();
    try {
      await busy(button, 'Saving…', () => api('POST', `/trips/${id}/settlements`, { from_user: p.from, to_user: p.to, amount_minor: p.amount_minor }));
      data = await api('GET', `/trips/${id}/settle`);
      paint();
    } catch (error) {
      err.show(error.message);
    }
  }

  function paint() {
    const net = data.owed_to_me_minor - data.i_owe_minor;
    const headline = data.settled_up ? ['Everyone is', 'All settled up'] : net >= 0 ? ['You are owed', money(net)] : ['You owe', money(-net)];
    root.replaceChildren(...[
      h('div', { class: 'card' }, h('div', { class: 'small', style: 'font-size:12px' }, headline[0]), h('div', { style: 'font-size:34px;font-weight:800;color:var(--teal)', role: 'status' }, headline[1])),
      !data.settled_up && h('span', { class: 'eyebrow' }, 'Who owes who'),
      ...data.payments.map((p) => {
        const mineToPay = p.from === me.id;
        const button = h('button', { type: 'button', class: 'pill-btn', 'aria-label': `Mark ${money(p.amount_minor)} as paid` }, 'Mark paid');
        button.addEventListener('click', () => markPaid(p, button));
        return h('div', { class: 'card rowbet', style: 'padding:12px 14px' },
          h('div', {}, h('b', { style: 'display:block' }, mineToPay ? firstName(p.to_name) : firstName(p.from_name)), h('span', { class: 'small', style: 'font-size:12px' }, mineToPay ? `you owe ${money(p.amount_minor)}` : p.to === me.id ? `owes you ${money(p.amount_minor)}` : `${firstName(p.from_name)} owes ${firstName(p.to_name)} ${money(p.amount_minor)}`)),
          p.from === me.id || p.to === me.id ? button : h('span', { class: 'small' }, 'Between others'));
      }),
      err.node,
      h('div', { class: 'small' }, 'This is the fewest payments that settle everyone. Pay however you like, then tap Mark paid. crew.com does not move money.'),
    ].filter(Boolean)); // replaceChildren would print a literal "false" for a skipped item
  }
  paint();
  return screen(head(`/trips/${id}/expenses`, 'Back to expenses', 'Trip expenses', 'Settle ', h('em', {}, 'up.')), root, link(`/trips/${id}/expenses`, { class: 'cta2' }, 'Back to expenses'), bottomNav('expenses', id));
}
