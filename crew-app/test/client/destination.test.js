import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { assertClean, mockApi, mount, resetDom, text, tick, window } from './env.js';
import { clearMe } from '../../public/js/lib/api.js';
import { start } from '../../public/js/lib/router.js';
import { rankDestinations } from '../../server/lib/destinations.js';
import { destinationScreen, picksScreen } from '../../public/js/screens/destination.js';
import { basicsScreen } from '../../public/js/screens/basics.js';

start(document.getElementById('app'));
const ID = '22222222-2222-4222-8222-222222222222';
const ME = { id: 'me-1', display_name: 'Saqeeb Chand', email: 's@x.com' };
const trip = (extra = {}) => ({ trip: { id: ID, name: 'Goa gang', destination: null }, is_organiser: true, ...extra });
const payload = (interests, extra = {}) => ({ ...rankDestinations({ interests }), basis_source: 'crew', current: null, prices: 'not_available', ...extra });
const routes = (p, extra = {}) => ({ [`GET /api/trips/${ID}`]: trip(), [`GET /api/trips/${ID}/destinations`]: p, ...extra });
beforeEach(() => { clearMe(); resetDom(`/trips/${ID}/where`); });

describe('A07 Where to', () => {
  test('lists many sourced destinations ordered by fit, with source links, no prices, and search filters', async () => {
    mockApi(routes(payload(['Beaches', 'Nightlife', 'Seafood'])));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    const t = text(node);
    assert.match(t, /Step 3 of 3/);
    assert.match(t, /Goa.*Best fit.*Calangute, Baga, Anjuna and Agonda beaches/);
    assert.equal(node.querySelectorAll('[data-dest]').length, 10);
    assert.equal(node.querySelectorAll('img.ph').length, 10, 'a real photo per place, no letter tiles');
    assert.ok(node.querySelector('img.ph').getAttribute('src').startsWith('/assets/photos/dest/'));
    assert.match(t, /Photos:.*Goa \(Sam 8393, CC BY-SA 4\.0\)/);
    assert.match(t, /Budget, vibe and stay style are not used yet/);
    assert.ok(!/Fits |of the \d|\d interests|\d people/.test(t), 'never states which or how many interests the crew has');
    assert.match(t, /Wikivoyage/);
    assert.ok(!t.includes('₹') && !/\d+%/.test(t));
    assert.ok(node.querySelector('a[href="https://en.wikivoyage.org/wiki/Goa"]'));
    assert.ok(node.querySelector('a[href^="https://goa-tourism.com/"]'), 'official page linked for Goa');
    assertClean(node, 'A07');
    const search = node.querySelector('#dest-search');
    search.value = 'mana';
    search.dispatchEvent(new window.Event('input'));
    assert.deepEqual([...node.querySelectorAll('[data-dest]')].map((b) => b.dataset.dest), ['Manali', 'mana']);
    search.value = 'bazaar';
    search.dispatchEvent(new window.Event('input'));
    assert.deepEqual([...node.querySelectorAll('[data-dest]')].map((b) => b.dataset.dest), ['Jaipur', 'Udaipur', 'bazaar']);
  });

  test('Continue stays disabled until a place is chosen; a typed place is allowed and saved', async () => {
    const calls = mockApi(routes(payload(['Treks']), { [`PATCH /api/trips/${ID}`]: { destination: 'Spiti' } }));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    assert.equal(node.querySelector('button.cta').disabled, true);
    const search = node.querySelector('#dest-search');
    search.value = 'Spiti';
    search.dispatchEvent(new window.Event('input'));
    node.querySelector('[data-dest="Spiti"]').click();
    assert.equal(node.querySelector('button.cta').disabled, false);
    node.querySelector('button.cta').click();
    await tick();
    assert.deepEqual(calls.find((c) => c.method === 'PATCH').body, { destination: 'Spiti' });
  });

  test('a non-organiser is sent back to the trip and sees nothing', async () => {
    mockApi({ [`GET /api/trips/${ID}`]: trip({ is_organiser: false }) });
    assert.equal(await destinationScreen(ME, { params: { id: ID } }), undefined);
  });
});

describe('A08 picks', () => {
  test('best first with the reason; Lock saves the destination and heads to invites', async () => {
    const calls = mockApi(routes(payload(['Treks', 'Cafes']), { [`PATCH /api/trips/${ID}`]: { destination: 'Manali' } }));
    const node = mount(await picksScreen(ME, { params: { id: ID } }));
    const t = text(node);
    assert.match(t, /Best fit.*Manali.*Beas Kund and Chandrakhani Pass treks/);
    assert.ok(!/Fits |of the \d|interests your crew picked/.test(t));
    assert.equal(node.querySelectorAll('[data-lock]').length, 3);
    assert.ok(!t.includes('%') && !t.includes('₹'), 'no invented match percentages or prices');
    assertClean(node, 'A08');
    node.querySelector('[data-lock="Manali"]').click();
    await tick();
    assert.deepEqual(calls.find((c) => c.method === 'PATCH').body, { destination: 'Manali' });
  });

  test('no saved interests: says so and points to preferences instead of faking picks', async () => {
    mockApi(routes(payload([])));
    const node = mount(await picksScreen(ME, { params: { id: ID } }));
    assert.match(text(node), /No picks yet/);
    assert.ok(node.querySelector(`a[href="/trips/${ID}/preferences"]`));
    assert.equal(node.querySelectorAll('[data-lock]').length, 0);
  });

  test('interests saved but no place matches: says so instead of "no interests saved"', async () => {
    mockApi(routes(payload(['Skiing'], { basis_source: 'crew' })));
    const t = text(mount(await picksScreen(ME, { params: { id: ID } })));
    assert.match(t, /No matching places/);
    assert.match(t, /None of the places on this list has a named activity/);
    assert.ok(!/No interests saved yet/.test(t));
    assert.equal(rankDestinations({ interests: ['Skiing'] }).basis.ranked, true);
  });

  test('server without the crew function: says it is only your own interests', async () => {
    mockApi(routes(payload(['Beaches'], { basis_source: 'you_only' })));
    assert.match(text(mount(await picksScreen(ME, { params: { id: ID } }))), /interests you saved/);
  });
});

describe('one Where-to flow: basics -> /where -> dashboard or picks, no dead ends', () => {
  const full = (over = {}) => ({ trip: { id: ID, name: 'Goa gang', destination: null, crew_name: null, start_date: null, end_date: null, expected_size: 4, notes: null, status: 'planning', organiser_id: ME.id, created_at: '2026-11-25T00:00:00Z', ...over }, is_organiser: true, members: [], crew_budget: {}, my_preferences: null, my_budget_minor: null });

  test('saving the basics lands on Where to (the one entry route)', async () => {
    mockApi({ [`GET /api/trips/${ID}`]: full(), [`PATCH /api/trips/${ID}`]: ({ body }) => ({ ...full().trip, ...body }) });
    resetDom(`/trips/${ID}/basics`);
    const node = mount(await basicsScreen(ME, { params: { id: ID } }));
    node.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
    await tick(30);
    assert.equal(window.location.pathname, `/trips/${ID}/where`);
  });

  test('from Where to: Continue goes to the dashboard, Skip goes to the dashboard, and Show picks is reachable', async () => {
    mockApi(routes(payload(['Beaches']), { [`PATCH /api/trips/${ID}`]: ({ body }) => ({ id: ID, ...body }) }));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    assert.equal(node.querySelector('a.skip').getAttribute('href'), `/trips/${ID}`);
    assert.equal([...node.querySelectorAll('a')].find((a) => /Show picks/.test(a.textContent)).getAttribute('href'), `/trips/${ID}/picks`);
    node.querySelector('[data-dest="Goa"]').click();
    node.querySelector('.ctabar button.cta').click();
    await tick(30);
    assert.equal(window.location.pathname, `/trips/${ID}`);
  });

  test('picks leads back to Where to, never to a missing route', async () => {
    mockApi(routes(payload(['Beaches'])));
    const node = mount(await picksScreen(ME, { params: { id: ID } }));
    assert.equal(node.querySelector('a.back').getAttribute('href'), `/trips/${ID}/where`);
  });

  test('a freely typed destination (outside the catalogue) can still be chosen and saved', async () => {
    const calls = mockApi(routes(payload(['Beaches']), { [`PATCH /api/trips/${ID}`]: ({ body }) => ({ id: ID, ...body }) }));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    const search = node.querySelector('#dest-search');
    search.value = 'Coorg';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    node.querySelector('[data-dest="Coorg"]').click();
    node.querySelector('.ctabar button.cta').click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.method === 'PATCH').body, { destination: 'Coorg' });
  });
});

describe('Where-to polish', () => {
  const calls = () => mockApi(routes(payload(['Beaches']), { [`PATCH /api/trips/${ID}`]: ({ body }) => ({ id: ID, ...body }) }));

  test('the search box starts empty so every place shows, and a saved choice is just highlighted', async () => {
    mockApi(routes(payload(['Beaches'], { current: 'Gokarna' })));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    assert.equal(node.querySelector('#dest-search').value, '');
    assert.equal(node.querySelectorAll('[data-dest]').length, 10);
    assert.equal(node.querySelectorAll('.dest.hl').length, 1);
    assert.equal(node.querySelector('.dest.hl [data-dest]').dataset.dest, 'Gokarna');
    assert.equal(node.querySelector('button.cta').disabled, false);
  });

  test('typing only filters: it does not un-choose the saved place', async () => {
    mockApi(routes(payload(['Beaches'], { current: 'Gokarna' })));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    const search = node.querySelector('#dest-search');
    search.value = 'jaipur';
    search.dispatchEvent(new window.Event('input'));
    assert.equal(node.querySelector('button.cta').disabled, false);
    assert.match(text(node.querySelector('button.cta')), /Continue with Gokarna/);
  });

  test('the button says Continue (the trip already exists), and no interests gives a friendly prompt, not a warning', async () => {
    calls();
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    node.querySelector('[data-dest="Goa"]').click();
    assert.equal(text(node.querySelector('button.cta')), 'Continue with Goa');
    assert.ok(!/Create trip/.test(text(node)));
    mockApi(routes(payload([])));
    const empty = text(mount(await destinationScreen(ME, { params: { id: ID } })));
    assert.match(empty, /Save your preferences and we will order these places/);
    assert.ok(!/No interests saved yet|nothing is ranked/.test(empty));
  });

  test('cards show at most three activities with "+N more", so they scan quickly', async () => {
    mockApi(routes(payload(['Beaches'])));
    const node = mount(await destinationScreen(ME, { params: { id: ID } }));
    const goa = node.querySelector('[data-dest="Goa"]').closest('.dest');
    assert.match(text(goa.querySelector('.tg')), /\+3 more$/, 'Goa has 6 named activities, 3 shown');
    assert.equal(text(goa.querySelector('.tg')).split(' · ').length, 4);
  });

  test('picks: the button says Choose and goes back to the dashboard, not to the invite page', async () => {
    const c = mockApi(routes(payload(['Treks', 'Cafes']), { [`PATCH /api/trips/${ID}`]: { destination: 'Manali' } }));
    const node = mount(await picksScreen(ME, { params: { id: ID } }));
    assert.match(text(node.querySelector('[data-lock="Manali"]')), /^Choose Manali$/);
    node.querySelector('[data-lock="Manali"]').click();
    await tick(30);
    assert.deepEqual(c.find((x) => x.method === 'PATCH').body, { destination: 'Manali' });
    assert.equal(window.location.pathname, `/trips/${ID}`);
  });
});
