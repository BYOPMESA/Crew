// crew_destination_ranking: ids and ranks only, organiser only; per-person rows stay private. Real Postgres (PGlite), local fixture.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { CATALOGUE, coverage, rankDestinations } from '../../server/lib/destinations.js';
import { actAs, addUser, admin, freshDb } from './pg.js';

let db, alice, bob, carol, trip;
before(async () => {
  db = await freshDb();
  alice = await addUser(db, 'Alice');
  bob = await addUser(db, 'Bob');
  carol = await addUser(db, 'Carol');
  [{ id: trip }] = await actAs(db, alice).rows(`insert into public.trips (organiser_id, name) values ($1, 'Goa') returning id`, [alice]);
  await admin(db).rows(`insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'member')`, [trip, bob]);
  await actAs(db, alice).rows(`insert into public.preferences (trip_id, user_id, interests, must_visit) values ($1, $2, '{Beaches,Nightlife}', 'Baga')`, [trip, alice]);
  await actAs(db, bob).rows(`insert into public.preferences (trip_id, user_id, interests) values ($1, $2, '{Beaches,Treks}')`, [trip, bob]);
});
after(() => db.close());

const callFull = async (who) => (await actAs(db, who).rows('select public.crew_destination_ranking($1) as r', [trip]))[0].r;
const call = async (who) => (await callFull(who)).places;

describe('crew_destination_ranking', () => {
  test('organiser gets only { id, rank } rows: no interests, counts, names of people, must-visit text', async () => {
    const r = await call(alice);
    assert.ok(r.length > 0);
    for (const row of r) assert.deepEqual(Object.keys(row).sort(), ['id', 'rank']);
    assert.deepEqual(Object.keys(await callFull(alice)).sort(), ['places', 'saved']);
    const s = JSON.stringify(r);
    assert.ok(!/Baga|Beaches|Treks|Alice|Bob|count|interests/.test(s));
  });

  test('matches the JS ranker on the crew\'s combined interests (Beaches, Nightlife, Treks)', async () => {
    const sql = new Map((await call(alice)).map((x) => [x.id, Number(x.rank)]));
    const js = rankDestinations({ interests: ['Beaches', 'Nightlife', 'Treks'] }).destinations.filter((d) => d.rank);
    assert.equal(sql.size, js.length);
    for (const d of js) assert.equal(sql.get(d.id), d.rank, d.name);
    assert.equal(sql.get('goa'), 1, 'Goa has beaches and nightlife');
  });

  test('the coverage table the function ranks on matches the catalogue', async () => {
    const rows = await admin(db).rows('select id, interests from public.destination_coverage order by id');
    assert.deepEqual(rows.map((r) => ({ id: r.id, interests: [...r.interests].sort() })).sort((a, b) => a.id.localeCompare(b.id)), coverage().sort((a, b) => a.id.localeCompare(b.id)));
    assert.equal(rows.length, CATALOGUE.length);
  });

  test('an ordinary member is refused (organiser only), a non-member is refused, and anon cannot call it', async () => {
    assert.equal((await actAs(db, bob).try('select public.crew_destination_ranking($1)', [trip])).ok, false);
    assert.equal((await actAs(db, carol).try('select public.crew_destination_ranking($1)', [trip])).ok, false);
    assert.equal((await actAs(db, null).try('select public.crew_destination_ranking($1)', [trip])).ok, false);
  });

  test('no one saved yet: empty list', async () => {
    const [{ id }] = await actAs(db, carol).rows(`insert into public.trips (organiser_id, name) values ($1, 'Empty') returning id`, [carol]);
    const [r] = await actAs(db, carol).rows('select public.crew_destination_ranking($1) as r', [id]);
    assert.deepEqual(r.r, { saved: false, places: [] });
  });

  test('interests saved but no place covers them: saved is true and places is empty (not the same as nothing saved)', async () => {
    const [{ id }] = await actAs(db, carol).rows(`insert into public.trips (organiser_id, name) values ($1, 'Odd') returning id`, [carol]);
    await actAs(db, carol).rows(`insert into public.preferences (trip_id, user_id, interests) values ($1, $2, '{Skiing}')`, [id, carol]);
    const [r] = await actAs(db, carol).rows('select public.crew_destination_ranking($1) as r', [id]);
    assert.deepEqual(r.r, { saved: true, places: [] });
  });

  test('the preferences table itself stays private: Bob still cannot read Alice\'s row', async () => {
    const rows = await actAs(db, bob).rows('select user_id from public.preferences');
    assert.deepEqual(rows.map((x) => x.user_id), [bob]);
  });
});
