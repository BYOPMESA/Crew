import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { assertClean, mockApi, mount, resetDom, text, tick, window } from './env.js';
import { clearMe } from '../../public/js/lib/api.js';
import { start } from '../../public/js/lib/router.js';
import { rankDestinations } from '../../server/lib/destinations.js';
import { destinationScreen, picksScreen } from '../../public/js/screens/destination.js';

start(document.getElementById('app'));
const ID = '22222222-2222-4222-8222-222222222222';
const ME = { id: 'me-1', display_name: 'Saqeeb Chand', email: 's@x.com' };
const trip = (extra = {}) => ({ trip: { id: ID, name: 'Goa gang', destination: null }, is_organiser: true, ...extra });
const payload = (interests, extra = {}) => ({ ...rankDestinations({ interests }), basis_source: 'crew', current: null, prices: 'not_available', ...extra });
const routes = (p, extra = {}) => ({ [`GET /api/trips/${ID}`]: trip(), [`GET /api/trips/${ID}/destinations`]: p, ...extra });
beforeEach(() => { clearMe(); resetDom(`/trips/${ID}/destination`); });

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
