import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, test } from 'node:test';
import { CATALOGUE, SOURCE, coverage, rankDestinations, rankFromServer } from '../server/lib/destinations.js';
import { AUTH_COOKIE, USER, USER2, fakeGateway, goodAuth, startServer } from './helpers.js';
import { INTERESTS } from '../server/schemas.js';

const names = (r) => r.destinations.map((d) => d.name);

describe('destination catalogue (hand-qualified, sourced)', () => {
  test('ten places; every activity names an interest the app has, quotes its Wikivoyage sentence, and no price or rating fields exist', () => {
    assert.equal(CATALOGUE.length, 10);
    for (const d of CATALOGUE) {
      assert.deepEqual(Object.keys(d).sort(), ['activities', 'id', 'name', 'photo', 'source']);
      assert.ok(d.activities.length >= 2, d.name);
      for (const a of d.activities) {
        assert.ok(INTERESTS.includes(a.interest), `${d.name}: ${a.interest}`);
        assert.ok(a.label.length > 3 && a.quote.length > 8, `${d.name}: ${a.label}`);
      }
      assert.match(d.source.url, /^https:\/\/en\.wikivoyage\.org\/wiki\//);
      assert.ok(Number.isInteger(d.source.revid));
      assert.match(d.photo.src, /^\/assets\/photos\/dest\/[a-z]+\.jpg$/);
      assert.ok(existsSync(new URL(`../public${d.photo.src}`, import.meta.url)), `${d.name} photo file exists`);
      assert.match(d.photo.license, /^CC BY/);
      assert.ok(d.photo.author && d.photo.page.startsWith('https://commons.wikimedia.org/'));
    }
    assert.equal(new Set(CATALOGUE.map((d) => d.id)).size, CATALOGUE.length);
    assert.equal(SOURCE.license, 'CC BY-SA 4.0');
  });

  test('every interest in the app is covered by at least one place', () => {
    for (const i of INTERESTS) assert.ok(CATALOGUE.some((d) => d.activities.some((a) => a.interest === i)), i);
  });
});

// Intent tests: what a sensible traveller would expect, stated as who must be at the top and who must not, not as a copy of
// the ranker's output. They check catalogue + ranking together. They do not prove the catalogue is the best advice.
describe('destination ranking against sensible crews', () => {
  const top = (interests) => rankDestinations({ interests }).destinations.filter((d) => d.rank === 1).map((d) => d.name);

  test('beach + nightlife + seafood: Goa is the only top pick; inland heritage towns are not ranked at all', () => {
    assert.deepEqual(top(['Beaches', 'Nightlife', 'Seafood']), ['Goa']);
    for (const inland of ['Jaipur', 'Udaipur', 'Manali', 'Munnar', 'Hampi']) assert.ok(rankDestinations({ interests: ['Beaches', 'Nightlife', 'Seafood'] }).destinations.find((d) => d.name === inland).rank !== 1, inland);
  });

  test('treks + cafes: hill and trail places (Manali, Gokarna) lead; Goa has no trek entry any more and is not a top pick', () => {
    const t = top(['Treks', 'Cafes']);
    assert.deepEqual([...t].sort(), ['Gokarna', 'Manali']);
    assert.ok(!t.includes('Goa'));
  });

  test('a trek-only crew never gets Goa, and Munnar is only there for its official trekking, not boating', () => {
    assert.ok(!top(['Treks']).includes('Goa'));
    assert.ok(top(['Treks']).includes('Munnar'));
    assert.ok(!rankDestinations({ interests: ['Water sports'] }).destinations.find((d) => d.name === 'Munnar').rank);
  });

  test('heritage + shopping: Jaipur and Udaipur are top picks, beach islands are not', () => {
    const t = top(['History', 'Shopping']);
    assert.ok(t.includes('Jaipur') && t.includes('Udaipur'));
    assert.ok(!t.includes('Havelock Island'));
    assert.equal(rankDestinations({ interests: ['History', 'Shopping'] }).destinations.find((d) => d.name === 'Havelock Island').rank, null);
  });

  test('water sports + nightlife: Goa alone', () => assert.deepEqual(top(['Water sports', 'Nightlife']), ['Goa']));

  test('a one-interest crew is not forced into a winner: equal fit shares rank 1', () => {
    const r = rankDestinations({ interests: ['Shopping'] });
    assert.deepEqual(r.destinations.filter((d) => d.rank === 1).map((d) => d.name).sort(), ['Goa', 'Jaipur', 'Manali', 'Udaipur']);
  });

  test('contrasting crews get different top picks', () => {
    assert.notDeepEqual(top(['Beaches', 'Nightlife', 'Seafood']), top(['Treks', 'Cafes']));
  });
});

describe('official sources', () => {
  test('every place has at least one activity quoted from an official page, and community-tier items say so', () => {
    for (const d of CATALOGUE) {
      assert.ok(d.activities.some((a) => a.tier === 'official'), d.name);
      for (const a of d.activities) {
        assert.ok(['official', 'community'].includes(a.tier));
        if (a.tier === 'official') assert.match(a.url, /goa-tourism\.com|karnatakatourism\.org|himachaltourism\.gov\.in|uttarakhandtourism\.gov\.in|whc\.unesco\.org|andamantourism\.gov\.in|tourism\.py\.gov\.in|incredibleindia\.gov\.in|tourism\.rajasthan\.gov\.in|keralatourism\.org/);
        else assert.match(a.url, /^https:\/\/en\.wikivoyage\.org\//);
      }
    }
  });
  test('removed on review: no Goa trekking entry, no Munnar boating-as-water-sports', () => {
    assert.ok(!CATALOGUE.find((d) => d.id === 'goa').activities.some((a) => a.interest === 'Treks'));
    assert.ok(!CATALOGUE.find((d) => d.id === 'munnar').activities.some((a) => a.interest === 'Water sports'));
  });
});

describe('server ranking contract', () => {
  test('rankFromServer returns the same output shape as the local ranker and nothing about the crew', () => {
    const r = rankFromServer({ saved: true, places: [{ id: 'goa', rank: 1 }, { id: 'manali', rank: 2 }, { id: 'nope', rank: 1 }] });
    assert.deepEqual(r.destinations.filter((d) => d.rank).map((d) => [d.name, d.rank]), [['Goa', 1], ['Manali', 2]]);
    assert.deepEqual(Object.keys(r.destinations[0]).sort(), ['highlights', 'id', 'must_visit', 'name', 'photo', 'rank', 'source']);
    assert.equal(rankFromServer({ saved: false, places: [] }).basis.ranked, false);
    assert.equal(rankFromServer({ saved: true, places: [] }).basis.ranked, true, 'saved interests but no matching place is not "no interests"');
  });
  test('coverage (what the database ranks on) matches the catalogue', () => {
    assert.equal(coverage().length, CATALOGUE.length);
    for (const c of coverage()) assert.deepEqual(c.interests, [...new Set(CATALOGUE.find((d) => d.id === c.id).activities.map((a) => a.interest))].sort());
  });
});

describe('destination ranking output', () => {
  test('exposes only ranked places and the places\' own highlights: no crew interests, counts, fit numbers or matched lists', () => {
    const a = rankDestinations({ interests: ['Beaches', 'Nightlife', 'Seafood'] });
    const b = rankDestinations({ interests: ['Beaches', 'Nightlife', 'Seafood', 'Treks', 'Cafes'] });
    assert.deepEqual(Object.keys(a).sort(), ['basis', 'destinations', 'source']);
    assert.deepEqual(Object.keys(a.basis), ['ranked']);
    assert.deepEqual(Object.keys(a.destinations[0]).sort(), ['highlights', 'id', 'must_visit', 'name', 'photo', 'rank', 'source']);
    for (const k of ['matched', 'fits', 'sets', 'interests', 'uncovered_interests', 'count']) assert.ok(!JSON.stringify(a).includes(`"${k}"`), k);
    // highlights are the same for every crew
    assert.deepEqual(a.destinations.map((d) => [d.name, d.highlights]).sort(), b.destinations.map((d) => [d.name, d.highlights]).sort());
  });

  test('no interests: nothing is ranked and no rank numbers are invented', () => {
    const r = rankDestinations({ interests: [] });
    assert.equal(r.basis.ranked, false);
    assert.ok(r.destinations.every((d) => d.rank === null));
  });

  test('unknown interests rank nothing', () => {
    assert.ok(rankDestinations({ interests: ['Skiing'] }).destinations.every((d) => d.rank === null));
  });

  test('must-visit matching a place name is flagged', () => {
    const r = rankDestinations({ interests: ['Treks'], mustVisit: 'hampi' });
    assert.equal(r.destinations.find((d) => d.name === 'Hampi').must_visit, true);
    assert.equal(r.destinations.find((d) => d.name === 'Goa').must_visit, false);
  });
});

const TRIP = '22222222-2222-4222-8222-222222222222';
const tripDb = ({ organiser = USER.id, prefs = { interests: ['Treks'], must_visit: null } } = {}) => ({
  from: (table) => ({
    select: () => ({
      eq: () => ({
        single: async () => ({ data: { id: TRIP, organiser_id: organiser, destination: 'Goa' }, error: null }),
        eq: () => ({ maybeSingle: async () => ({ data: table === 'preferences' ? prefs : null, error: null }) }),
      }),
    }),
  }),
});

describe('GET /api/trips/:id/destinations', () => {
  test('organiser gets the crew-wide ranking from the database function (ids and ranks only), with no prices, counts or matched interests', async () => {
    const srv = await startServer(fakeGateway({ auth: goodAuth, db: tripDb(), rpc: async (name, args) => (name === 'crew_destination_ranking' && args.p_trip === TRIP ? { data: { saved: true, places: [{ id: 'goa', rank: 1 }, { id: 'gokarna', rank: 2 }] }, error: null } : { data: null, error: { code: 'x' } }) }));
    const res = await srv.request('GET', `/api/trips/${TRIP}/destinations`, { headers: { cookie: AUTH_COOKIE } });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.basis_source, 'crew');
    assert.equal(body.destinations[0].name, 'Goa');
    assert.equal(body.destinations[0].rank, 1);
    assert.ok(!JSON.stringify(body).includes('"matched"'));
    assert.equal(body.prices, 'not_available');
    assert.equal(body.current, 'Goa');
    assert.ok(!JSON.stringify(body).includes('₹'));
    await srv.close();
  });

  test('project without the migration: falls back to the organiser\'s own interests and says so', async () => {
    const srv = await startServer(fakeGateway({ auth: goodAuth, db: tripDb() })); // rpc unstubbed = function not found
    const body = await (await srv.request('GET', `/api/trips/${TRIP}/destinations`, { headers: { cookie: AUTH_COOKIE } })).json();
    assert.equal(body.basis_source, 'you_only');
    assert.deepEqual(body.destinations.filter((d) => d.rank === 1).map((d) => d.name).sort(), ['Gokarna', 'Manali', 'Munnar']);
    await srv.close();
  });

  test('a non-organiser gets 404, an anonymous caller 401, and other database errors are not swallowed', async () => {
    const srv = await startServer(fakeGateway({ auth: goodAuth, db: tripDb({ organiser: USER2.id }) }));
    assert.equal((await srv.request('GET', `/api/trips/${TRIP}/destinations`, { headers: { cookie: AUTH_COOKIE } })).status, 404);
    assert.equal((await srv.request('GET', `/api/trips/${TRIP}/destinations`)).status, 401);
    await srv.close();
    const srv2 = await startServer(fakeGateway({ auth: goodAuth, db: tripDb(), rpc: async () => ({ data: null, error: { code: '42501', message: 'not a member' } }) }));
    assert.notEqual((await srv2.request('GET', `/api/trips/${TRIP}/destinations`, { headers: { cookie: AUTH_COOKIE } })).status, 200);
    await srv2.close();
  });
});
