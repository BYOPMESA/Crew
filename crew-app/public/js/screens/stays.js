import { api } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { head, photoStyle } from '../lib/trip-ui.js';
import { busy, errorBox, icon, link, screen } from '../lib/ui.js';

const NOTE = 'These are stay ideas by area and type. Real listings, prices and ratings are not in crew.com yet.';

/** A15: stay ideas for the trip's destination. Tick the ones you like, then shortlist them for the crew vote. */
export async function staysScreen(me, { params }) {
  document.title = 'Compare stays · crew.com';
  const id = params.id;
  const data = await api('GET', `/trips/${id}/stays`);
  const err = errorBox();
  const status = h('div', { class: 'small', role: 'status' });

  if (!data.supported) {
    return screen(
      head(`/trips/${id}`, 'Back to trip', data.destination ?? 'Stays', 'Compare ', h('em', {}, 'stays.')),
      h('div', { class: 'card' }, h('b', {}, data.destination ? `No stay ideas for ${data.destination} yet` : 'Choose a destination first'), h('p', { class: 'small', style: 'margin:6px 0 0' }, 'We only show suggestions we actually have, so there is nothing to compare here yet.')),
      link(`/trips/${id}/where`, { class: 'cta' }, 'Choose a destination'),
    );
  }

  const chosen = new Set(data.shortlist.mine);
  let filter = 'All';
  const types = ['All', ...new Set(data.stays.map((s) => s.type))];
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by type' });
  const list = h('div', { class: 'sec', style: 'gap:12px' });
  const save = h('button', { class: 'cta', type: 'button' });

  const paintSave = () => {
    save.disabled = !data.shortlist_ready;
    save.textContent = chosen.size ? `Shortlist ${chosen.size} for the vote` : 'Save my shortlist';
  };
  function paint() {
    chips.replaceChildren(...types.map((t) => h('button', { type: 'button', class: `chip${t === filter ? ' sel' : ''}`, 'aria-pressed': String(t === filter), onclick: () => { filter = t; paint(); } }, t)));
    list.replaceChildren(...data.stays.filter((s) => filter === 'All' || s.type === filter).map((s) => {
      const on = chosen.has(s.id);
      const others = (data.shortlist.counts[s.id] ?? 0) - (data.shortlist.mine.includes(s.id) ? 1 : 0);
      return h('div', { class: 'card', style: 'padding:0;overflow:hidden' },
        h('div', { class: 'photo', style: `${photoStyle(s.photo)};height:110px;border-radius:0` }, h('span', { class: 'badge best', style: 'position:absolute;top:10px;left:10px;z-index:2' }, s.type)),
        h('div', { style: 'padding:10px 14px 12px;display:flex;gap:10px;align-items:flex-start' },
          h('div', { style: 'flex:1' },
            link(`/trips/${id}/stays/${s.id}`, { style: 'font-weight:700;font-size:14px;color:var(--ink)' }, s.title),
            h('div', { class: 'small', style: 'font-size:11px;margin-top:3px' }, s.note),
            others > 0 && h('div', { class: 'small', style: 'margin-top:4px' }, `${others} other${others === 1 ? '' : 's'} shortlisted this`)),
          h('button', { type: 'button', class: `chip${on ? ' sel' : ''}`, 'aria-pressed': String(on), 'aria-label': `${on ? 'Remove' : 'Add'} ${s.title} ${on ? 'from' : 'to'} my shortlist`, onclick: () => { on ? chosen.delete(s.id) : chosen.add(s.id); status.textContent = ''; paint(); } }, on ? 'Selected' : 'Select')));
    }));
    paintSave();
  }
  save.addEventListener('click', async () => {
    err.clear();
    try {
      await busy(save, 'Saving…', () => api('PUT', `/trips/${id}/stays/shortlist`, { stay_ids: [...chosen] }));
      data.shortlist.mine = [...chosen];
      status.textContent = 'Shortlist saved.';
      paint();
    } catch (error) {
      err.show(error.message);
    }
  });
  paint();

  return screen(
    head(`/trips/${id}`, 'Back to trip', data.destination, 'Compare ', h('em', {}, 'stays.')),
    h('div', { class: 'small', style: 'display:flex;gap:6px;align-items:center' }, icon('sparkle'), NOTE),
    chips,
    list,
    !data.shortlist_ready && h('div', { class: 'small' }, 'Shortlisting needs a database update that has not been applied yet.'),
    err.node,
    status,
    save,
    link(`/trips/${id}/vote`, { class: 'cta2' }, 'Go to the vote'),
  );
}

/** A16: one stay idea in detail. */
export async function stayDetailScreen(me, { params }) {
  document.title = 'Stay idea · crew.com';
  const id = params.id;
  const data = await api('GET', `/trips/${id}/stays/${params.stayId}`);
  const { stay } = data;
  let on = data.shortlisted;
  let count = data.shortlisted_by;
  const err = errorBox();
  const toggle = h('button', { type: 'button', class: 'cta' });
  const note = h('div', { class: 'small', role: 'status' });
  const paint = () => {
    toggle.textContent = on ? 'Remove from my shortlist' : 'Add to my shortlist';
    toggle.disabled = !data.shortlist_ready;
    note.textContent = count ? `Shortlisted by ${count} ${count === 1 ? 'person' : 'people'} in the crew.` : 'Nobody has shortlisted this yet.';
  };
  toggle.addEventListener('click', async () => {
    err.clear();
    try {
      await busy(toggle, 'Saving…', () => api(on ? 'DELETE' : 'POST', `/trips/${id}/stays/${stay.id}/shortlist`));
      count += on ? -1 : 1;
      on = !on;
      paint();
    } catch (error) {
      err.show(error.message);
    }
  });
  paint();
  return screen(
    h('div', { class: 'hero', style: photoStyle(stay.photo) },
      h('span', { class: 'badge best' }, stay.type),
      h('div', { class: 'tx' }, h('div', { class: 'hdr' }, link(`/trips/${id}/stays`, { class: 'back', 'aria-label': 'Back to stays', title: 'Back to stays' }, icon('back'))), h('h1', {}, stay.title), h('div', { style: 'font-size:12px;margin-top:4px' }, `${stay.area} · ${data.destination}`))),
    h('div', { class: 'card sec' }, h('b', {}, 'About this idea'), h('p', { style: 'margin:0;font-size:13px' }, stay.note), h('div', { class: 'small' }, NOTE)),
    note,
    err.node,
    toggle,
    link(`/trips/${id}/stays`, { class: 'cta2' }, 'Back to all stays'),
  );
}
