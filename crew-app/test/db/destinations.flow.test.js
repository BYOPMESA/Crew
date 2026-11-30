// Destination picks through HTTP: real Express app, real migrations and RLS in real Postgres (PGlite), local fixtures.
// NOT the hosted project: the migration is not applied there yet. Covers the invitee path (invited friend joins, saves
// interests, the organiser's picks change) and the "migration missing" fallback.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startServer } from '../helpers.js';
import { actAs, addUser, admin, freshDb } from './pg.js';
import { pgliteGateway } from './gateway.js';

let db, srv, org, trip, counter = 0;
const tokens = new Map();
const hit = (method, path, who, body) => srv.request(method, path, { headers: who ? { cookie: `crew_at=${who}` } : {}, body });
async function person(label, token) {
  const id = await addUser(db, `${label} ${(counter += 1)}`);
  tokens.set(token, { id, email: `${counter}@example.test` });
  return id;
}
const savePrefs = (id, interests, mustVisit = null) =>
  actAs(db, id).rows(`insert into public.preferences (trip_id, user_id, interests, must_visit) values ($1, $2, $3, $4)`, [trip, id, interests, mustVisit]);
const picks = async (who) => {
  const res = await hit('GET', `/api/trips/${trip}/destinations`, who);
  return { status: res.status, body: await res.json() };
};

before(async () => {
  db = await freshDb();
  srv = await startServer(pgliteGateway(db, tokens), { publicUrl: 'http://localhost:3003', inviteRateLimit: 100_000 });
  org = await person('Chris', 'org');
  trip = (await actAs(db, org).rows(`insert into public.trips (organiser_id, name, expected_size) values ($1, 'Gang', 4) returning id`, [org]))[0].id;
});
after(async () => {
  await srv.close();
  await db.close();
});

describe('destination picks over HTTP against real Postgres', () => {
  test('before anyone saves preferences: nothing is ranked, no invented picks', async () => {
    const { status, body } = await picks('org');
    assert.equal(status, 200);
    assert.equal(body.basis_source, 'crew');
    assert.equal(body.basis.ranked, false);
    assert.ok(body.destinations.every((d) => d.rank === null));
  });

  test('organiser alone: ranking follows the organiser\'s own interests', async () => {
    await savePrefs(org, ['Beaches', 'Water sports'], 'Gokarna');
    const { body } = await picks('org');
    // Beaches + Water sports: the beach places with water-sport activities lead; inland towns do not.
    const top = body.destinations.filter((d) => d.rank === 1).map((d) => d.name);
    assert.ok(top.includes('Havelock Island') && top.includes('Goa'));
    assert.ok(!top.includes('Jaipur') && !top.includes('Udaipur'));
    assert.equal(body.destinations.find((d) => d.name === 'Gokarna').must_visit, true);
  });

  test('invited friend joins through a real invite link, saves different interests, and the organiser\'s picks change', async () => {
    const created = await (await hit('POST', `/api/trips/${trip}/invitations`, 'org', { invitee_name: 'Ann' })).json();
    const friend = await person('Ann', 'friend');
    const join = await hit('POST', `/api/invitations/${created.link.split('/join/')[1]}/accept`, 'friend', {});
    assert.equal(join.status, 200);
    const before = (await picks('org')).body;
    await savePrefs(friend, ['Treks', 'Cafes', 'History']);
    const after = (await picks('org')).body;
    // The friend adds Treks, Cafes and History: Gokarna (beach + water sports + cafes + trek + temple town) now leads alone.
    const rank1 = (b) => b.destinations.filter((d) => d.rank === 1).map((d) => d.name).sort();
    assert.ok(rank1(before).includes('Havelock Island'));
    assert.deepEqual(rank1(after), ['Gokarna']);
  });

  test('privacy: no counts, matched interests or per-person data in the response (also when the database function is called directly)', async () => {
    const res = JSON.stringify((await picks('org')).body);
    for (const k of ['matched', 'fits', 'sets', 'interests', 'count', 'user_id', 'amount', 'budget']) assert.ok(!res.includes(`"${k}"`), k);
    assert.ok(!/\bAnn\b|\bChris\b/.test(res), 'no member names');
    const [fn] = await actAs(db, org).rows('select public.crew_destination_ranking($1) as r', [trip]);
    assert.ok(fn.r.places.every((row) => Object.keys(row).sort().join() === 'id,rank'), 'ids and ranks only, even when the function is called directly');
  });

  test('the invitee cannot open the organiser\'s picks or set the destination; a stranger and a logged-out caller are refused', async () => {
    assert.equal((await picks('friend')).status, 404);
    const patch = await hit('PATCH', `/api/trips/${trip}`, 'friend', { destination: 'Goa' });
    assert.equal(patch.status, 404);
    const stranger = await person('Stranger', 'stranger');
    assert.ok(stranger);
    assert.equal((await picks('stranger')).status, 404);
    assert.equal((await picks(null)).status, 401);
  });

  test('organiser locking a pick saves the destination for everyone on the trip', async () => {
    const top = (await picks('org')).body.destinations[0].name;
    assert.equal((await hit('PATCH', `/api/trips/${trip}`, 'org', { destination: top })).status, 200);
    const [row] = await admin(db).rows('select destination from public.trips where id = $1', [trip]);
    assert.equal(row.destination, top);
    assert.equal((await picks('org')).body.current, top);
  });

  test('migration not applied yet: falls back to the organiser\'s own interests and says so, instead of failing', async () => {
    await admin(db).rows('drop function public.crew_destination_ranking(uuid)');
    const { status, body } = await picks('org');
    assert.equal(status, 200);
    assert.equal(body.basis_source, 'you_only');
    assert.ok(body.destinations.some((d) => d.rank === 1));
  });
});
