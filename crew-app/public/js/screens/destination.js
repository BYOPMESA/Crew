import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { initial } from '../lib/format.js';
import { navigate } from '../lib/router.js';
import { backLink, busy, errorBox, icon, link, screen } from '../lib/ui.js';

const LIMITS = 'Based on interests only. Budget, vibe and stay style are not used yet, and no prices are shown because no price source has been chosen.';

/** The one sentence that says what the ordering is. Never states how many people or which interests. */
function basisNote(data) {
  if (!data.basis.ranked) return 'Save your preferences and we will order these places by how well they fit your interests.';
  if (!data.destinations.some((d) => d.rank)) return `None of the places on this list has a named activity for the interests ${data.basis_source === 'you_only' ? 'you saved' : 'your crew saved'}. You can still search or type any destination. ${LIMITS}`;
  const who = data.basis_source === 'you_only' ? 'the interests you saved (crew-wide picks are not available on this server yet)' : 'the interests your crew saved';
  return `Ordered by how many of ${who} each place has named activities for. ${LIMITS}`;
}

/** The place's named activities, e.g. "A · B · C". In the long list only the first few are shown (with "+N more") so cards scan quickly. */
const highlightText = (d, max = Infinity) => {
  const labels = d.highlights.map((x) => x.label);
  return labels.length > max ? `${labels.slice(0, max).join(' · ')} · +${labels.length - max} more` : labels.join(' · ');
};
const sourceLink = (d) => {
  const official = d.highlights.find((x) => x.tier === 'official');
  return h('div', { class: 'src' },
    official && h('a', { href: official.url, target: '_blank', rel: 'noopener', 'aria-label': `${d.name} official tourism page` }, 'Official page'),
    official && ' · ',
    h('a', { href: d.source.url, target: '_blank', rel: 'noopener', 'aria-label': `${d.name} on Wikivoyage` }, 'Wikivoyage article'));
};
const attribution = (data) =>
  h('div', { class: 'note' },
    h('p', {}, 'Activities: ', h('a', { href: 'https://en.wikivoyage.org/', target: '_blank', rel: 'noopener' }, data.source.name), ' (', h('a', { href: data.source.licenseUrl, target: '_blank', rel: 'noopener' }, data.source.license), '). Most places link to an official tourism or UNESCO page for their main activities; the rest comes from Wikivoyage only.'),
    h('p', {}, 'Photos: ', ...data.destinations.flatMap((d, i) => [i ? ', ' : '', h('a', { href: d.photo.page, target: '_blank', rel: 'noopener' }, `${d.name} (${d.photo.author}, ${d.photo.license})`)])),
  );
const photo = (d, cls = 'ph') => h('img', { class: cls, src: d.photo.src, alt: `${d.name}`, loading: 'lazy', width: 800, height: 600 });

async function choose(tripId, name, button, err, to) {
  try {
    await busy(button, 'Saving…', () => api('PATCH', `/trips/${tripId}`, { destination: name }));
    navigate(to);
  } catch (error) {
    err.show(error.message);
  }
}

async function load(me, params) {
  const trip = await api('GET', `/trips/${params.id}`);
  if (!trip.is_organiser) {
    navigate(`/trips/${params.id}`, { replace: true });
    return null;
  }
  return api('GET', `/trips/${params.id}/destinations`);
}

/** A07: Where to? Search the destinations or type your own; the list is ordered by fit with the crew. */
export async function destinationScreen(me, { params }) {
  document.title = 'Where to? · crew.com';
  const data = await load(me, params);
  if (!data) return;
  const err = errorBox();
  let selected = data.current ?? null;

  const search = h('input', { id: 'dest-search', type: 'search', maxlength: 120, placeholder: 'Search a destination', autocomplete: 'off', 'aria-label': 'Search a destination' }); // starts empty so all places show; a saved choice is just highlighted
  const results = h('div', { class: 'sec dlist' });
  const cta = h('button', { class: 'cta', type: 'button' }, 'Continue ', icon('arrow'));

  const paint = () => {
    const q = search.value.trim().toLowerCase();
    const shown = data.destinations.filter((d) => !q || d.name.toLowerCase().includes(q) || d.highlights.some((x) => x.label.toLowerCase().includes(q)));
    const rows = shown.map((d) =>
      h('div', { class: `dest${selected === d.name ? ' hl' : ''}${d.rank && d.rank <= 3 ? ' top' : ''}` },
        h('button', { type: 'button', class: 'dpick', 'aria-pressed': String(selected === d.name), 'data-dest': d.name, onclick: () => { selected = d.name; paint(); } },
          photo(d),
          h('div', { class: 'dtx' },
            h('div', { class: 'nm' }, d.name, d.rank && d.rank <= 3 ? h('span', { class: 'chip sel filter' }, d.rank === 1 ? 'Best fit' : `Fit #${d.rank}`) : null),
            h('div', { class: 'tg' }, highlightText(d, 3)),
          ),
        ),
        sourceLink(d),
      ),
    );
    const typed = search.value.trim();
    if (typed && !data.destinations.some((d) => d.name.toLowerCase() === typed.toLowerCase())) {
      rows.push(h('div', { class: `dest${selected === typed ? ' hl' : ''}` },
        h('button', { type: 'button', class: 'dpick', 'data-dest': typed, onclick: () => { selected = typed; paint(); } },
          h('div', { class: 'dtx', style: 'padding:10px 8px' }, h('div', { class: 'nm' }, `Use "${typed}"`), h('div', { class: 'tg' }, 'Your own destination. No details for places outside this list.')))));
    }
    if (!rows.length) rows.push(h('div', { class: 'tg' }, 'Nothing matches. Type the place you want and use it.'));
    results.replaceChildren(...rows);
    cta.firstChild.textContent = selected ? `Continue with ${selected} ` : 'Pick a place to continue ';
    cta.disabled = !selected;
  };
  search.addEventListener('input', paint); // typing only filters the list; it never un-chooses your pick
  cta.addEventListener('click', () => choose(params.id, selected, cta, err, `/trips/${params.id}`));
  paint();

  return screen(
    h('div', { class: 'step-head' },
      h('div', { class: 'top' }, backLink(`/trips/${params.id}/basics`, 'Back to trip details'), h('div', { class: 'step-av', 'aria-hidden': 'true' }, initial(me.display_name)), h('div', { class: 'eyebrow active' }, 'Step 3 of 3 · Our trip')),
      h('h1', {}, 'Where ', h('em', {}, 'to?')),
    ),
    h('div', { class: 'field' }, search),
    h('div', { class: 'banner' },
      h('div', {}, h('b', {}, 'Not sure? See the top picks'), h('div', { class: 's' }, basisNote(data))),
      link(`/trips/${params.id}/picks`, { class: 'txtbtn' }, 'Show picks'),
    ),
    results,
    attribution(data),
    err.node,
    h('div', { class: 'grow' }),
    h('div', { class: 'ctabar' }, cta, link(`/trips/${params.id}`, { class: 'skip' }, 'Skip for now')),
  );
}

/** A08: top picks for the crew with the reason for each rank. Interest fit only; nothing here is a price or a rating. */
export async function picksScreen(me, { params }) {
  document.title = 'Picks for your crew · crew.com';
  const data = await load(me, params);
  if (!data) return;
  const err = errorBox();
  const top = data.destinations.filter((d) => d.rank).slice(0, 3);

  const body = [];
  if (!data.basis.ranked || !top.length) {
    body.push(h('div', { class: 'card' }, h('b', {}, data.basis.ranked ? 'No matching places' : 'No picks yet'), h('div', { class: 'tg', style: 'margin-top:6px' }, basisNote(data)),
      link(`/trips/${params.id}/preferences`, { class: 'cta2', style: 'margin-top:12px' }, data.basis.ranked ? 'Review my preferences' : 'Save my preferences')));
  } else {
    top.forEach((d, i) => {
      const lock = h('button', { type: 'button', class: i === 0 ? 'cta' : 'cta2', 'data-lock': d.name }, `Choose ${d.name}`);
      lock.addEventListener('click', () => choose(params.id, d.name, lock, err, `/trips/${params.id}`));
      body.push(
        h('div', { class: 'rank' },
          photo(d, 'big'),
          h('div', { class: 'rbody' },
            h('div', { class: 'eyebrow active' }, d.rank === 1 ? 'Best fit' : `Fit #${d.rank}`),
            h('div', { class: 'nm big-nm' }, d.name),
            h('div', { class: 'tg' }, highlightText(d)),
            d.must_visit && h('div', { class: 'tg' }, 'You listed this as a must-visit.'),
            sourceLink(d),
            lock,
          ),
        ),
      );
    });
  }

  return screen(
    h('div', { class: 'step-head' },
      h('div', { class: 'top' }, backLink(`/trips/${params.id}/where`, 'Back to destinations')),
      h('h1', {}, 'Picks for ', h('em', {}, 'your crew.')),
      h('div', { class: 'tg' }, basisNote(data)),
    ),
    h('div', { class: 'sec', style: 'gap:12px' }, ...body),
    attribution(data),
    err.node,
    h('div', { class: 'grow' }),
  );
}
