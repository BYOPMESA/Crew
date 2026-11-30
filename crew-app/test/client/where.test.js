// A07 "Where to": suggestions + search, saved to the existing trip destination field through PATCH /api/trips/:id.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { mockApi, mount, resetDom, text, tick, window } from './env.js';
import { clearMe } from '../../public/js/lib/api.js';
import { start } from '../../public/js/lib/router.js';
import { basicsScreen } from '../../public/js/screens/basics.js';
import { whereScreen } from '../../public/js/screens/where.js';

start(document.getElementById('app'));

const ID = '22222222-2222-4222-8222-222222222222';
const ME = { id: 'me-1', display_name: 'Saqeeb Chand', email: 's@x.com' };
const TRIP = { id: ID, name: 'Our trip', crew_name: null, destination: null, start_date: null, end_date: null, expected_size: 4, notes: null, status: 'planning', organiser_id: ME.id, created_at: '2026-11-25T00:00:00Z' };
const detail = (over = {}, isOrganiser = true) => ({
  trip: { ...TRIP, ...over },
  is_organiser: isOrganiser,
  members: [{ user_id: ME.id, display_name: 'Saqeeb Chand', role: 'organiser', has_preferences: true, has_budget: false }],
  crew_budget: { average_minor: null, submitted: 0, expected: 4 },
  my_preferences: null,
  my_budget_minor: null,
});
const params = { params: { id: ID } };
const names = (node) => [...node.querySelectorAll('button.dest .nm')].map((n) => n.textContent);
const type = (node, value) => {
  const input = node.querySelector('#dest-search');
  input.value = value;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
};

beforeEach(() => {
  clearMe();
  resetDom(`/trips/${ID}/where`);
});

describe('where to (A07)', () => {
  test('shows the mockup suggestions with no invented prices or AI ranking, and nothing chosen yet', async () => {
    mockApi({ [`GET /api/trips/${ID}`]: detail() });
    const node = mount(await whereScreen(ME, params));
    assert.deepEqual(names(node), ['Goa', 'Manali', 'Pondicherry', 'Coorg']);
    assert.match(text(node.querySelector('h1')), /Where to\?/);
    assert.match(text(node), /Step 3 of 3/);
    assert.ok(!text(node).includes('₹'), 'no per-person prices: there is no real data behind them');
    assert.ok(!/AI/.test(text(node)), 'no AI picks: not built');
    assert.equal(node.querySelectorAll('button.dest.hl').length, 0);
    const cta = node.querySelector('button.cta');
    assert.equal(cta.disabled, true);
    assert.match(text(cta), /Pick a destination/);
    assert.equal(node.querySelector('a[href$="/basics"]').getAttribute('aria-label'), 'Back to trip details');
  });

  test('choosing a card saves it via the existing trips update route, then goes to the trip', async () => {
    const calls = mockApi({
      [`GET /api/trips/${ID}`]: detail(),
      [`PATCH /api/trips/${ID}`]: ({ body }) => ({ ...TRIP, ...body }),
    });
    const node = mount(await whereScreen(ME, params));
    node.querySelectorAll('button.dest')[1].click();
    assert.equal(node.querySelectorAll('button.dest.hl').length, 1);
    assert.equal(node.querySelector('button.dest.hl').getAttribute('aria-pressed'), 'true');
    const cta = node.querySelector('button.cta');
    assert.equal(cta.disabled, false);
    assert.match(text(cta), /Continue with Manali/);
    cta.click();
    await tick(30);
    const patch = calls.filter((c) => c.method === 'PATCH');
    assert.equal(patch.length, 1);
    assert.deepEqual(patch[0].body, { destination: 'Manali' });
    assert.equal(window.location.pathname, `/trips/${ID}`);
  });

  test('search filters the suggestions; text that matches none can be used as the destination', async () => {
    const calls = mockApi({ [`GET /api/trips/${ID}`]: detail(), [`PATCH /api/trips/${ID}`]: ({ body }) => ({ ...TRIP, ...body }) });
    const node = mount(await whereScreen(ME, params));
    type(node, 'trek');
    assert.deepEqual(names(node), ['Manali', 'Coorg', 'trek'], 'matches the short description as well as the name; the typed text is offered last');
    type(node, 'Hampi');
    assert.deepEqual(names(node), ['Hampi'], 'only the typed text is offered');
    node.querySelector('button.dest').click();
    node.querySelector('button.cta').click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.method === 'PATCH').body, { destination: 'Hampi' });
    type(node, 'goa');
    assert.deepEqual(names(node).filter((n) => n.toLowerCase() === 'goa'), ['Goa'], 'typing a listed name does not add a duplicate');
  });

  test('a saved destination is pre-selected, including one that is not on the list', async () => {
    mockApi({ [`GET /api/trips/${ID}`]: detail({ destination: 'goa' }) });
    let node = mount(await whereScreen(ME, params));
    assert.equal(text(node.querySelector('button.dest.hl .nm')), 'Goa');
    assert.equal(node.querySelector('button.cta').disabled, false);

    mockApi({ [`GET /api/trips/${ID}`]: detail({ destination: 'Gokarna' }) });
    node = mount(await whereScreen(ME, params));
    assert.deepEqual(names(node)[0], 'Gokarna');
    assert.equal(text(node.querySelector('button.dest.hl .nm')), 'Gokarna');
  });

  test('skip goes straight to the trip without saving anything', async () => {
    const calls = mockApi({ [`GET /api/trips/${ID}`]: detail() });
    const node = mount(await whereScreen(ME, params));
    assert.equal(node.querySelector('a.txtbtn').getAttribute('href'), `/trips/${ID}`);
    assert.ok(!calls.some((c) => c.method === 'PATCH'));
  });

  test('a failed save shows the error, stays on the screen, and keeps the choice', async () => {
    mockApi({
      [`GET /api/trips/${ID}`]: detail(),
      [`PATCH /api/trips/${ID}`]: { status: 400, body: { error: 'invalid', message: 'Could not save.' } },
    });
    const node = mount(await whereScreen(ME, params));
    node.querySelectorAll('button.dest')[0].click();
    node.querySelector('button.cta').click();
    await tick(30);
    assert.equal(node.querySelector('.err').hidden, false);
    assert.match(text(node.querySelector('.err')), /Could not save/);
    assert.equal(window.location.pathname, `/trips/${ID}/where`);
    assert.match(text(node.querySelector('button.cta')), /Continue with Goa/);
    assert.equal(node.querySelector('button.cta').disabled, false);
  });

  test('a non-organiser is sent back to the trip', async () => {
    mockApi({ [`GET /api/trips/${ID}`]: detail({}, false) });
    assert.equal(await whereScreen(ME, params), undefined);
    await tick(20);
    assert.equal(window.location.pathname, `/trips/${ID}`);
  });
});

describe('flow: basics -> where to', () => {
  test('saving the basics lands on Where to', async () => {
    mockApi({ [`GET /api/trips/${ID}`]: detail(), [`PATCH /api/trips/${ID}`]: ({ body }) => ({ ...TRIP, ...body }) });
    resetDom(`/trips/${ID}/basics`);
    const node = mount(await basicsScreen(ME, params));
    node.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
    await tick(30);
    assert.equal(window.location.pathname, `/trips/${ID}/where`);
  });
});
