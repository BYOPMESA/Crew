import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { guarded, head } from '../lib/trip-ui.js';
import { errorBox, link, screen } from '../lib/ui.js';

const FILTERS = ['All', 'Water', 'Culture', 'Food', 'Night', 'Outdoors'];
const BLOCK = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };

/** A14 / A14b: things to do from the local list. Tick any two to compare them; the vote buttons reuse the crew vote. */
export async function experiencesScreen(me, { params }) {
  document.title = 'Experiences · crew.com';
  const id = params.id;
  const data = await api('GET', `/trips/${id}/experiences`);
  if (!data.supported) {
    return screen(
      head(`/trips/${id}`, 'Back to trip', data.destination ?? 'Experiences', h('em', {}, 'Experiences.')),
      h('div', { class: 'card' }, h('b', {}, data.destination ? `Nothing to show for ${data.destination} yet` : 'Choose a destination first'), h('p', { class: 'small', style: 'margin:6px 0 0' }, 'We only list things we actually have, so there are no experiences here yet.')),
      link(`/trips/${id}/where`, { class: 'cta' }, 'Choose a destination'),
    );
  }
  const votes = await guarded(() => api('GET', `/trips/${id}/votes`));
  let summary = votes.data?.experience ?? { tallies: {}, mine: null, locked: null };
  const canVote = !votes.unavailable;
  const err = errorBox();
  let filter = 'All';
  const picked = [];
  const root = h('div', { class: 'sec', style: 'gap:10px;flex:1' });

  async function vote(optionId) {
    err.clear();
    try {
      await api('PUT', `/trips/${id}/votes/experience`, { option_id: optionId });
      summary = (await api('GET', `/trips/${id}/votes`)).experience;
      paint();
    } catch (error) {
      err.show(error.message);
    }
  }
  const voteButton = (o) => h('button', { type: 'button', class: summary.mine === o.id ? 'chip sel' : 'chip', 'aria-pressed': String(summary.mine === o.id), disabled: !canVote || Boolean(summary.locked), onclick: () => vote(o.id) }, summary.mine === o.id ? 'Your vote' : 'Vote');

  function compare() {
    const two = picked.map((pid) => data.experiences.find((e) => e.id === pid));
    const col = (o) => h('div', { class: 'card sec', style: 'flex:1;min-width:0' }, h('b', { style: 'font-size:13px' }, o.title), h('div', { class: 'small' }, `Kind: ${o.category}`), h('div', { class: 'small' }, `Fits: ${BLOCK[o.block]}`), h('div', { class: 'small' }, `Suits: ${o.tags.length ? o.tags.join(', ') : 'anyone'}`), h('div', { class: 'small' }, `${summary.tallies[o.id] ?? 0} vote${(summary.tallies[o.id] ?? 0) === 1 ? '' : 's'}`), voteButton(o));
    return h('div', { class: 'sec', role: 'region', 'aria-label': 'Compare' }, h('span', { class: 'eyebrow' }, 'Compare'), h('div', { class: 'row2' }, ...two.map(col)), h('div', { class: 'small' }, 'Compared on what we actually know about each. Prices and ratings are not shown: crew.com has no real data for them.'));
  }

  function paint() {
    const shown = data.experiences.filter((e) => filter === 'All' || e.category === filter);
    root.replaceChildren(...[
      h('div', { class: 'small' }, 'Tick any two to compare. One vote each for a favourite.'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by kind' }, FILTERS.map((f) => h('button', { type: 'button', class: `chip${f === filter ? ' sel' : ''}`, 'aria-pressed': String(f === filter), onclick: () => { filter = f; paint(); } }, f))),
      ...shown.map((o) => {
        const on = picked.includes(o.id);
        return h('div', { class: `card rowbet${on ? ' tintsun' : ''}`, style: 'padding:12px 14px;gap:10px' },
          h('div', { style: 'flex:1;min-width:0' }, h('b', { style: 'font-size:13px;display:block' }, o.title), h('span', { class: 'small' }, `${o.category} · ${BLOCK[o.block]}${summary.tallies[o.id] ? ` · ${summary.tallies[o.id]} vote${summary.tallies[o.id] === 1 ? '' : 's'}` : ''}`)),
          h('button', { type: 'button', class: `chip${on ? ' sel' : ''}`, 'aria-pressed': String(on), 'aria-label': `${on ? 'Stop comparing' : 'Compare'} ${o.title}`, onclick: () => { if (on) picked.splice(picked.indexOf(o.id), 1); else { if (picked.length === 2) picked.shift(); picked.push(o.id); } paint(); } }, on ? 'Comparing' : 'Compare'),
          voteButton(o));
      }),
      picked.length === 2 && compare(),
      !canVote && h('div', { class: 'small' }, 'Voting needs a database update that has not been applied yet.'),
      err.node,
    ].filter(Boolean)); // replaceChildren would print a literal "false" for a skipped item
  }
  paint();
  return screen(head(`/trips/${id}`, 'Back to trip', data.destination, h('em', {}, 'Experiences.')), root, link(`/trips/${id}/vote`, { class: 'cta2' }, 'Go to the vote'));
}
