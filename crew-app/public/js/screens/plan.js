import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { dateRange } from '../lib/format.js';
import { guarded, head, needsUpdateScreen } from '../lib/trip-ui.js';
import { errorBox, icon, link, screen } from '../lib/ui.js';

const BLOCKS = [
  ['morning', 'Morning', '9 AM – 12 PM'],
  ['afternoon', 'Afternoon', '12 – 5 PM'],
  ['evening', 'Evening', '5 PM – late'],
];

/** A10 (building) -> A11 (organiser) / B07 (invitee): a flexible day-by-day plan with options in each time block. */
export async function planScreen(me, { params }) {
  document.title = 'The plan · crew.com';
  const id = params.id;
  const got = await guarded(() => api('GET', `/trips/${id}/plan`));
  if (got.unavailable) return needsUpdateScreen(id, 'The plan');
  const info = got.data;
  const root = h('div', { class: 'sec', style: 'gap:12px;flex:1' });
  const label = `${info.destination ?? 'Trip'}${info.start_date ? ` · ${dateRange(info.start_date, info.end_date)}` : ''}`;
  const wrapper = (...kids) => screen(head(`/trips/${id}`, 'Back to trip', label, 'Your flexible ', h('em', {}, 'plan.')), root, ...kids);

  // ---------------------------------------------------------------- A10: generating
  function showGenerating() {
    root.replaceChildren(
      h('div', { class: 'card', style: 'text-align:center;padding:26px 16px', role: 'status' },
        h('div', { style: 'display:grid;place-items:center;margin-bottom:10px' }, icon('sparkle')),
        h('h2', { style: 'margin:0 0 6px' }, 'Building your ', info.destination, ' plan…'),
        h('p', { class: 'small', style: 'margin:0 0 14px' }, "One plan from the crew's saved preferences. This only takes a moment."),
        h('div', { class: 'prog', 'aria-hidden': 'true' }, h('i', { style: 'width:60%' }))),
    );
  }

  async function generate() {
    showGenerating();
    try {
      const res = await api('POST', `/trips/${id}/plan`);
      info.plan = res.plan;
      paint();
    } catch (error) {
      const retry = h('button', { type: 'button', class: 'cta', onclick: generate }, 'Try again');
      root.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'err', role: 'alert' }, error.message), ...(error.code === 'dates_needed' ? [link(`/trips/${id}/basics`, { class: 'cta2' }, 'Set the dates')] : error.code === 'destination_needed' || error.code === 'no_local_data' ? [link(`/trips/${id}/where`, { class: 'cta2' }, 'Choose a destination')] : [retry])));
    }
  }

  // ---------------------------------------------------------------- A11 / B07: the plan
  let day = 1;
  function paint() {
    const plan = info.plan;
    if (!plan) {
      root.replaceChildren(
        info.is_organiser
          ? h('div', { class: 'card sec' },
              h('b', {}, 'No plan yet'),
              h('p', { class: 'small', style: 'margin:0' }, `We will build a day-by-day plan from the destination, dates and what the crew picked. It only uses suggestions we actually have, and never invents prices or ratings.`),
              h('button', { type: 'button', class: 'cta', onclick: generate }, 'Build the plan'))
          : h('div', { class: 'card' }, h('b', {}, 'No plan yet'), h('p', { class: 'small', style: 'margin:6px 0 0' }, 'The organiser has not built the plan yet. You will see it here when they do.')),
      );
      return;
    }
    const err = errorBox();
    const d = plan.days.find((x) => x.day === day) ?? plan.days[0];
    const tabs = h('div', { class: 'chips', role: 'group', 'aria-label': 'Days' }, plan.days.map((x) =>
      h('button', { type: 'button', class: `chip${x.day === d.day ? ' sel' : ''}`, 'aria-pressed': String(x.day === d.day), onclick: () => { day = x.day; paint(); } }, `Day ${x.day}`)));

    async function pick(block, optionId) {
      err.clear();
      const key = `${d.day}.${block}`;
      try {
        const res = await api('PUT', `/trips/${id}/plan/selection`, { day: d.day, block, option_id: plan.selected[key] === optionId ? null : optionId });
        info.plan = res.plan;
        paint();
      } catch (error) {
        err.show(error.message);
      }
    }

    const blockCard = ([block, title, hours]) =>
      h('div', { class: 'card sec', 'aria-label': `${title} ${hours}` },
        h('div', { class: 'eyebrow' }, `${title} · ${hours}`),
        ...d.blocks[block].map((o) => {
          const chosen = plan.selected[`${d.day}.${block}`] === o.id;
          const body = [h('div', {}, h('b', { style: 'font-size:12.5px;display:block' }, o.title), o.tags.length > 0 && h('span', { class: 'small' }, o.tags.join(' · '))), h('span', { class: 'rd', style: `margin-left:auto;width:18px;height:18px;border-radius:50%;border:1.5px solid ${chosen ? 'var(--teal)' : 'var(--dim)'};background:${chosen ? 'var(--teal)' : 'transparent'};flex:none`, 'aria-hidden': 'true' })];
          return info.is_organiser
            ? h('button', { type: 'button', class: 'opt', 'aria-pressed': String(chosen), style: 'width:100%;text-align:left;font:inherit;color:inherit;background:none;border:0;padding:6px 0;cursor:pointer', onclick: () => pick(block, o.id) }, ...body)
            : h('div', { class: 'opt', style: 'padding:6px 0' }, ...body, chosen && h('span', { class: 'badge joined' }, 'Chosen'));
        }));

    const anySelected = Object.keys(plan.selected).length > 0;
    root.replaceChildren(
      h('div', { class: 'small', style: 'display:flex;gap:6px;align-items:center' }, icon('sparkle'),
        info.is_organiser ? 'Not a fixed schedule: each time block has options. Tap the ones the crew should go with.' : 'Not a fixed schedule: each time block has options. The organiser picks what the crew does.'),
      tabs,
      ...BLOCKS.map(blockCard),
      h('div', { class: 'card sec' }, h('b', {}, 'Why this fits'), ...plan.why.map((w) => h('div', { class: 'small', style: 'font-size:11px' }, w)), h('div', { class: 'small' }, 'Prices are not shown: Crew has no real price data yet.')),
      err.node,
      h('div', { class: 'btnrow', style: 'flex:none' },
        info.is_organiser && !anySelected && h('button', { type: 'button', class: 'cta2', onclick: generate }, 'Rebuild plan'),
        link(`/trips/${id}/vote`, { class: 'cta' }, info.is_organiser ? 'Send to vote' : 'Cast your vote')),
    );
  }

  paint();
  return wrapper();
}
