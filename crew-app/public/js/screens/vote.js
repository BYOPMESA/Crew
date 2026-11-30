import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { guarded, head, needsUpdateScreen } from '../lib/trip-ui.js';
import { errorBox, link, screen } from '../lib/ui.js';

const PLAN_OPTIONS = [
  { id: 'yes', title: "Yes, I'm in" },
  { id: 'change', title: 'No, suggest a change' },
];

/** A17 (organiser) / B08 (invitee): one vote per member. Everyone sees counts and who has voted, only you see your own pick. */
export async function voteScreen(me, { params }) {
  document.title = 'Crew vote · crew.com';
  const id = params.id;
  const first = await guarded(() => api('GET', `/trips/${id}/votes`));
  if (first.unavailable) return needsUpdateScreen(id, 'Crew vote');
  let data = first.data;
  const err = errorBox();
  const root = h('div', { class: 'sec', style: 'gap:14px;flex:1' });

  async function reload() {
    data = await api('GET', `/trips/${id}/votes`);
    paint();
  }
  async function act(fn) {
    err.clear();
    try {
      await fn();
      await reload();
    } catch (error) {
      err.show(error.message);
    }
  }

  /** The option with the most votes; null on a tie or when nobody has voted. */
  function leader(tallies) {
    const ranked = Object.entries(tallies).sort((a, b) => b[1] - a[1]);
    return ranked.length && (ranked.length === 1 || ranked[0][1] > ranked[1][1]) ? ranked[0][0] : null;
  }

  function section(scope, title, options, s) {
    const lead = leader(s.tallies);
    const total = s.voters.length;
    const voted = s.voters.filter((v) => v.voted).length;
    const locked = s.locked;
    const nameOf = (optId) => options.find((o) => o.id === optId)?.title ?? optId;
    return h('div', { class: 'card sec', 'aria-label': title },
      h('div', { class: 'rowbet' }, h('b', {}, title), h('span', { class: 'badge joined' }, `${voted} of ${total} voted`)),
      h('div', { class: 'tally', role: 'progressbar', 'aria-label': `${title}: people who have voted`, 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(voted) }, h('i', { style: `width:${total ? Math.round((voted / total) * 100) : 0}%` })),
      options.length === 0 && h('div', { class: 'small' }, scope === 'stay' ? 'Nothing to vote on yet. Shortlist some stays first.' : 'Nothing to vote on yet.'),
      ...options.map((o) => {
        const count = s.tallies[o.id] ?? 0;
        const mine = s.mine === o.id;
        return h('button', { type: 'button', class: `opt-card${mine ? ' hl' : ''}`, 'aria-pressed': String(mine), disabled: Boolean(locked), style: 'width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer;display:flex;gap:8px;align-items:center', onclick: () => act(() => api('PUT', `/trips/${id}/votes/${scope}`, { option_id: o.id })) },
          h('div', { style: 'flex:1' }, h('b', { style: 'font-size:13px;display:block' }, o.title), o.sub && h('span', { class: 'small' }, o.sub)),
          h('span', { class: 'small', style: 'font-weight:700' }, `${count} vote${count === 1 ? '' : 's'}`),
          lead === o.id && !locked && h('span', { class: 'badge best' }, 'Leading'),
          mine && h('span', { class: 'badge joined' }, 'Your vote'));
      }),
      h('div', { class: 'small' }, s.voters.map((v) => `${v.display_name}: ${v.voted ? 'voted' : 'not yet'}`).join(' · ')),
      locked
        ? h('div', { class: 'badge joined', role: 'status' }, `Locked: ${nameOf(locked)}`)
        : data.is_organiser && lead && h('button', { type: 'button', class: 'cta2', onclick: () => act(() => api('POST', `/trips/${id}/votes/${scope}/lock`, { option_id: lead })) }, `Lock ${nameOf(lead)} as the winner`),
    );
  }

  function paint() {
    const plan = data.plan.available;
    root.replaceChildren(
      h('div', { class: 'small' }, 'One vote each. You can change yours until the organiser locks a winner. You only ever see your own choice; everyone sees the counts.'),
      plan
        ? section('plan', 'The flexible plan', PLAN_OPTIONS, data.plan)
        : h('div', { class: 'card' }, h('b', {}, 'The plan'), h('p', { class: 'small', style: 'margin:6px 0 0' }, 'There is no plan to vote on yet.'), link(`/trips/${id}/plan`, { class: 'cta2', style: 'margin-top:8px' }, 'Go to the plan')),
      section('stay', 'Where to stay', data.stay.options.map((o) => ({ id: o.id, title: o.title, sub: o.note })), data.stay),
      section('experience', 'A favourite experience', data.experience.options.map((o) => ({ id: o.id, title: o.title, sub: o.tags.join(' · ') })), data.experience),
      err.node,
    );
  }
  paint();

  return screen(head(`/trips/${id}`, 'Back to trip', data.destination ?? 'Crew vote', 'Crew ', h('em', {}, 'vote.')), root, link(`/trips/${id}`, { class: 'cta2' }, 'Back to the trip'));
}
