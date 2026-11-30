import { h } from './dom.js';
import { backLink, link, screen } from './ui.js';

export const photoUrl = (name) => `/assets/photos/${name}.jpg`;
export const photoStyle = (name) => `background-image:url(${photoUrl(name)})`;

/** Integer paise -> "₹33.33" (or "₹1,200" when it is a whole number of rupees). */
export function money(minor) {
  const value = Number(minor ?? 0) / 100;
  const whole = Number.isInteger(value);
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** The standard header: back arrow, a small label, and the page title. */
export const head = (back, backLabel, label, ...title) =>
  h('div', { class: 'step-head' }, h('div', { class: 'top' }, backLink(back, backLabel), h('div', { class: 'eyebrow active' }, label)), h('h1', {}, ...title));

/** Shown instead of a feature when the project's database has not had the newer migrations applied yet (HTTP 503). */
export const needsUpdateScreen = (tripId, what) =>
  screen(
    head(`/trips/${tripId}`, 'Back to trip', 'Not ready yet', what),
    h('div', { class: 'card' }, h('p', { style: 'margin:0' }, 'This part of crew.com needs a database update that has not been applied to this project yet. Nothing is wrong with your trip.')),
    link(`/trips/${tripId}`, { class: 'cta' }, 'Back to the trip'),
  );

/** Run an API call; a 503 "needs update" becomes `{ unavailable: true }` instead of an error page. */
export async function guarded(fn) {
  try {
    return { data: await fn() };
  } catch (err) {
    if (err.status === 503) return { unavailable: true };
    throw err;
  }
}
