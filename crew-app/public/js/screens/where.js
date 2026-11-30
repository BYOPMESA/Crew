import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { initial } from '../lib/format.js';
import { navigate } from '../lib/router.js';
import { backLink, busy, errorBox, icon, link, screen } from '../lib/ui.js';

// Suggestions from the A07 mockup. Only the name, photo and a short description are shown: the mockup's
// "per person" prices and the AI ranking are NOT shown, because there is no real data behind them yet.
export const DESTINATIONS = [
  { name: 'Goa', photo: 'beach', tags: 'Beaches · Nightlife · Seafood' },
  { name: 'Manali', photo: 'manali', tags: 'Snow · Treks · Cafes' },
  { name: 'Pondicherry', photo: 'pondicherry', tags: 'Beaches · Cafes · French town' },
  { name: 'Coorg', photo: 'coorg', tags: 'Coffee estates · Treks' },
];

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A07: where to. Pick a suggestion or type your own; saved to the trip's existing destination field. */
export async function whereScreen(me, { params }) {
  document.title = 'Where to · crew.com';
  const { trip, is_organiser: isOrganiser } = await api('GET', `/trips/${params.id}`);
  if (!isOrganiser) {
    navigate(`/trips/${params.id}`, { replace: true });
    return;
  }
  const err = errorBox();
  let selected = trip.destination?.trim() || null;

  const search = h('input', { id: 'dest-search', type: 'search', maxlength: 120, autocomplete: 'off', placeholder: 'Search a destination', 'aria-label': 'Search a destination' });
  const list = h('div', { class: 'sec', style: 'gap:10px', role: 'group', 'aria-label': 'Destinations' });
  const submit = h('button', { class: 'cta', type: 'submit' });

  const card = (name, tags, photo) =>
    h('button', {
      type: 'button',
      class: `dest${selected && same(selected, name) ? ' hl' : ''}`,
      'aria-pressed': selected && same(selected, name) ? 'true' : 'false',
      style: 'width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer',
      onclick: () => {
        selected = name;
        err.clear();
        paint();
      },
    },
    h('div', { class: 'ph', 'aria-hidden': 'true', style: photo ? `background-image:url(/assets/photos/${photo}.jpg)` : 'display:grid;place-items:center;color:var(--teal)' }, photo ? null : icon('pin')),
    h('div', {}, h('div', { class: 'nm' }, name), tags && h('div', { class: 'tg' }, tags)));

  function paint() {
    const q = search.value.trim();
    const shown = DESTINATIONS.filter((d) => !q || `${d.name} ${d.tags}`.toLowerCase().includes(q.toLowerCase()));
    const cards = shown.map((d) => card(d.name, d.tags, d.photo));
    // Anything else the crew has in mind: the typed text, or a destination saved earlier that is not on the list.
    const typed = q && !DESTINATIONS.some((d) => same(d.name, q)) ? q : null;
    const earlier = selected && !DESTINATIONS.some((d) => same(d.name, selected)) && !(typed && same(typed, selected)) ? selected : null;
    // The typed text comes last so a half-typed name ("go") still shows the suggestions first, yet any place can be used.
    list.replaceChildren(...[earlier && card(earlier, 'Your own destination'), ...cards, typed && card(typed, 'Use what you typed')].filter(Boolean));
    submit.disabled = !selected;
    submit.replaceChildren(selected ? `Continue with ${selected} ` : 'Pick a destination', ...(selected ? [icon('arrow')] : []));
  }
  search.addEventListener('input', paint);

  const form = h(
    'form',
    {
      class: 'sec',
      style: 'gap:13px',
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        err.clear();
        if (!selected) {
          err.show('Pick a destination, or skip for now.');
          return;
        }
        try {
          await busy(submit, 'Saving…', () => api('PATCH', `/trips/${params.id}`, { destination: selected.trim() }));
          navigate(`/trips/${params.id}`);
        } catch (error) {
          paint(); // busy() restores plain text; put the label and arrow back
          err.show(error.message);
        }
      },
    },
    h('div', { class: 'field' }, icon('search'), search),
    list,
    err.node,
    h('div', { class: 'grow' }),
    submit,
    link(`/trips/${params.id}`, { class: 'txtbtn', style: 'text-align:center;padding:6px' }, 'Skip for now'),
  );
  paint();

  return screen(
    h('div', { class: 'step-head' },
      h('div', { class: 'top' }, backLink(`/trips/${params.id}/basics`, 'Back to trip details'), h('div', { class: 'step-av', 'aria-hidden': 'true' }, initial(me.display_name)), h('div', { class: 'eyebrow active' }, 'Step 3 of 3 · Where to')),
      h('h1', {}, 'Where ', h('em', {}, 'to?')),
    ),
    form,
  );
}
