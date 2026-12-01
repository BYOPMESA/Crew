import { h, svg } from './dom.js';

const stroke = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  home: `<svg width="22" height="22" viewBox="0 0 24 24" ${stroke}><path d="M3 11l9-8 9 8M5 10v10h14V10"/></svg>`,
  person: `<svg width="22" height="22" viewBox="0 0 24 24" ${stroke}><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>`,
  back: `<svg width="18" height="18" viewBox="0 0 24 24" ${stroke}><path d="M15 6l-6 6 6 6"/></svg>`,
  arrow: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  pin: `<svg width="26" height="26" viewBox="0 0 24 24" ${stroke}><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>`,
  search: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6E847F" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>`,
  briefcase: `<svg width="22" height="22" viewBox="0 0 24 24" ${stroke}><rect x="3" y="7" width="18" height="13" rx="3"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>`,
  wallet: `<svg width="22" height="22" viewBox="0 0 24 24" ${stroke}><path d="M4 7a2 2 0 0 1 2-2h11v4"/><path d="M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r="1.2" fill="currentColor"/></svg>`,
  sparkle: `<svg width="12" height="12" viewBox="0 0 24 24" fill="#8A6400"><path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>`,
  check: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>`,
  // Up next row icons (A12 mockup uses 16px glyphs in a tinted square)
  clock: `<svg width="16" height="16" viewBox="0 0 24 24" ${stroke}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  users: `<svg width="16" height="16" viewBox="0 0 24 24" ${stroke}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  sliders: `<svg width="16" height="16" viewBox="0 0 24 24" ${stroke}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>`,
  calendar: `<svg width="16" height="16" viewBox="0 0 24 24" ${stroke}><rect x="3" y="4" width="18" height="18" rx="3"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`,
  vote: `<svg width="16" height="16" viewBox="0 0 24 24" ${stroke}><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h9"/></svg>`,
  chev: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#A3B8B2" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>`,
};
// Icons are decorative: the surrounding text or aria-label carries the meaning.
export const icon = (name) => {
  const el = svg(ICONS[name]);
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  return el;
};

export const logo = () =>
  h(
    'div',
    { class: 'logo' },
    h('div', { class: 'logo-mark' }, svg(
      '<svg viewBox="0 0 220 220" width="38" height="38" aria-hidden="true"><rect width="220" height="220" rx="50" fill="#1F8A87"/><path d="M143.4 70.2 A52 52 0 1 0 143.4 149.8" fill="none" stroke="#FAF6EE" stroke-width="28" stroke-linecap="round"/><circle cx="160" cy="110" r="18" fill="#F5B800"/></svg>',
    )),
    h('span', { class: 'logo-word' }, 'crew.com'),
  );

// id + tabindex make this the target of the "Skip to content" link.
// Every screen inside a trip (/trips/:id/...) gets the bottom bar, including the trip's Expenses tab, unless the screen
// already draws its own. Login, sign up, the invite landing and the home list are not inside a trip, so they are unchanged.
export const screen = (...children) => {
  const trip = typeof location !== 'undefined' && location.pathname.match(/^\/trips\/([^/]+)(?:\/|$)/);
  const hasNav = children.flat(Infinity).some((c) => c?.classList?.contains?.('nav'));
  const here = !trip ? null : /\/(expenses|settle)\/?$/.test(location.pathname) ? 'expenses' : /\/me\/?$/.test(location.pathname) ? 'me' : null;
  return h('main', { class: 'screen', id: 'main', tabindex: '-1' }, ...children, trip && !hasNav ? bottomNav(here, trip[1]) : null);
};

export const link = (href, attrs, ...children) => h('a', { href, 'data-link': '', ...attrs }, ...children);

export const backLink = (href, label = 'Back') =>
  link(href, { class: 'back', 'aria-label': label, title: label }, icon('back'));

export const avatar = (letter, tone = 't') => h('div', { class: `step-av` }, letter);

/**
 * Bottom bar, with a visible label under each icon. Inside a trip (tripId given) it also has "Where am I" (how much of my
 * budget is left on this trip) and the trip's Expenses tab.
 */
export function bottomNav(active, tripId = null) {
  const item = (href, name, label, key = name) =>
    link(href, { class: active === key ? 'on' : '', 'aria-label': label, title: label, 'aria-current': active === key ? 'page' : null }, icon(name), h('span', { class: 'lbl', 'aria-hidden': 'true' }, label));
  return h('nav', { class: 'nav', 'aria-label': 'Main' },
    item('/', 'home', 'Home'),
    tripId && item(`/trips/${tripId}/me`, 'wallet', 'Where am I', 'me'),
    tripId && item(`/trips/${tripId}/expenses`, 'briefcase', 'Expenses', 'expenses'),
    item('/profile', 'person', 'Profile'));
}

/** Inline error area that screen readers announce. */
export function errorBox() {
  const box = h('div', { class: 'err', role: 'alert', hidden: true });
  return {
    node: box,
    show(message) {
      box.textContent = message;
      box.hidden = false;
    },
    clear() {
      box.hidden = true;
      box.textContent = '';
    },
  };
}

/** Disable a submit button while an async action runs; always re-enables. */
export async function busy(button, label, fn) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  try {
    return await fn();
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

export function field({ id, label, type = 'text', value = '', placeholder = '', autocomplete, required = false, maxlength, inputmode }) {
  const input = h('input', { id, name: id, type, value, placeholder, autocomplete, required, maxlength, inputmode });
  const node = h('div', { class: 'fgroup' }, h('label', { class: 'lbl', for: id }, label), h('div', { class: 'field' }, input));
  return { node, input };
}
