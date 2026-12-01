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

/**
 * "Your budget" card for the Expenses screen: how much of MY budget is left on this trip (my private budget minus my share of
 * what the crew has spent). Only about the signed-in person. `d` is the answer of GET /trips/:id/my-budget.
 */
export function budgetCard(d, tripId) {
  if (d.budget_minor == null) {
    return h('div', { class: 'card sec' },
      h('b', {}, "You haven't set a budget yet"),
      h('p', { class: 'small', style: 'margin:0;font-size:13px' }, 'Add one and this card will show how much of it you have left on this trip.'),
      link(`/trips/${tripId}/preferences`, { class: 'cta', style: 'height:46px' }, 'Set my budget'));
  }
  const pct = Math.min(100, Math.round((d.spent_minor / d.budget_minor) * 100));
  const low = !d.over_budget && d.left_minor <= d.budget_minor * 0.2;
  return h('div', { class: `card bcard${d.over_budget ? ' over' : low ? ' low' : ''}`, 'aria-label': 'Your budget' },
    h('div', { class: 'blabel' }, d.over_budget ? 'Over your budget by' : 'Left in your budget'),
    h('div', { class: 'bamount', role: 'status' }, money(Math.abs(d.left_minor))),
    h('div', { class: 'bsub' }, `of your ${money(d.budget_minor)} budget · private to you`),
    h('div', { class: 'btrack', role: 'progressbar', 'aria-label': 'Share of your budget spent', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct) }, h('i', { style: `width:${pct}%` })),
    h('div', { class: 'bnote' }, d.over_budget
      ? `Your share of costs is ${money(d.spent_minor)}, which is ${money(d.spent_minor - d.budget_minor)} more than your budget.`
      : low ? 'Running low: less than a fifth of your budget is left.'
      : d.expense_count === 0 ? 'Nothing spent yet, so your whole budget is still available.'
      : `${pct}% of your budget is spent (your share of costs is ${money(d.spent_minor)}).`));
}

/** Run an API call; a 503 "needs update" becomes `{ unavailable: true }` instead of an error page. */
export async function guarded(fn) {
  try {
    return { data: await fn() };
  } catch (err) {
    if (err.status === 503) return { unavailable: true };
    throw err;
  }
}
