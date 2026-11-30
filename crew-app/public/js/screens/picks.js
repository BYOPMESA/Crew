import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { navigate } from '../lib/router.js';
import { photoStyle, head } from '../lib/trip-ui.js';
import { errorBox, icon, link, screen } from '../lib/ui.js';

/** A08: picks for your crew. Ranked on the server from the crew's saved interests, vibe and average budget. */
export async function picksScreen(me, { params }) {
  document.title = 'Picks for your crew · crew.com';
  const { picks, current, is_organiser: isOrganiser, basis } = await api('GET', `/trips/${params.id}/picks`);
  const err = errorBox();
  let saving = false;

  const basisText = basis.submitted === 0
    ? 'No preferences are saved yet, so this is just a starting list.'
    : basis.personal_only
      ? 'Ranked from your own saved preferences.'
      : `Ranked from ${basis.submitted} saved preference set${basis.submitted === 1 ? '' : 's'}${basis.has_budget ? " and the crew's average budget" : ''}.`;

  async function choose(pick) {
    if (saving) return;
    saving = true;
    err.clear();
    try {
      await api('PATCH', `/trips/${params.id}`, { destination: pick.name });
      navigate(`/trips/${params.id}`);
    } catch (error) {
      saving = false;
      err.show(error.message);
    }
  }
  const tap = (pick, attrs, ...kids) =>
    isOrganiser
      ? h('button', { type: 'button', 'aria-label': `Choose ${pick.name}`, onclick: () => choose(pick), ...attrs }, ...kids)
      : h('div', attrs, ...kids);

  const [first, ...rest] = picks;
  const hero = tap(first, { class: 'card', style: 'padding:0;overflow:hidden;width:100%;text-align:left;font:inherit;color:inherit;border:0;cursor:pointer' },
    h('div', { class: 'photo scrim', style: `${photoStyle(first.photo)};height:140px;border-radius:0` },
      basis.submitted > 0 && h('span', { class: 'badge best', style: 'position:absolute;top:10px;left:10px;z-index:2' }, 'Top pick'),
      h('div', { class: 'on' }, h('b', { style: 'font-size:22px;font-family:var(--serif)' }, first.name))),
    h('div', { style: 'padding:10px 14px 12px' }, h('span', { class: 'chip', style: 'white-space:normal' }, first.why)));

  const rows = rest.map((p) =>
    tap(p, { class: 'dest', style: 'width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer' },
      h('div', { class: 'ph', 'aria-hidden': 'true', style: photoStyle(p.photo) }),
      h('div', {}, h('div', { class: 'nm' }, p.name), h('div', { class: 'tg', style: 'margin-top:5px' }, p.why))));

  return screen(
    head(`/trips/${params.id}`, 'Back to trip', 'Our trip', 'Picks for ', h('em', {}, 'your crew.')),
    h('div', { class: 'small', style: 'display:flex;gap:6px;align-items:center' }, icon('sparkle'), basisText),
    hero,
    ...rows,
    err.node,
    current && h('div', { class: 'small' }, `The trip's destination is currently ${current}.`),
    isOrganiser ? h('div', { class: 'small' }, 'Tap a place to make it the trip destination.') : h('div', { class: 'small' }, 'Only the organiser can choose the destination.'),
    link(`/trips/${params.id}`, { class: 'cta2' }, 'Back to the trip'),
  );
}
