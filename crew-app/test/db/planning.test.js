// Plan, stays, votes, expenses and settle-up through HTTP against REAL Postgres running the real migrations
// (including the five new ones). RLS, grants and the SQL functions are real; only Supabase Auth is simulated.
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startServer } from '../helpers.js';
import { actAs, addUser, admin, freshDb } from './pg.js';
import { pgliteGateway } from './gateway.js';

let db, srv, trip, org, ann, ben, stranger;
const tokens = new Map();
const hit = (method, path, who, body) => srv.request(method, `/api/trips/${trip}${path}`, { headers: who ? { cookie: `crew_at=${who}` } : {}, body });
const json = async (res) => ({ status: res.status, body: await res.json() });
const call = async (...args) => json(await hit(...args));
const rows = (sql, params) => admin(db).rows(sql, params);

async function person(name, token) {
  const id = await addUser(db, name);
  tokens.set(token, { id, email: `${token}@example.test` });
  return { id, token };
}

before(async () => {
  db = await freshDb();
  srv = await startServer(pgliteGateway(db, tokens));
  org = await person('Chris', 'org');
  ann = await person('Ann', 'ann');
  ben = await person('Ben', 'ben');
  stranger = await person('Stranger', 'stranger');
  trip = (await actAs(db, org.id).rows(`insert into public.trips (organiser_id, name, destination, start_date, end_date, expected_size) values ($1, 'Goa gang', 'Goa', '2026-12-20', '2026-12-23', 3) returning id`, [org.id]))[0].id;
  for (const m of [ann, ben]) await rows(`insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'member')`, [trip, m.id]);
});
after(async () => {
  await srv.close();
  await db.close();
});

const setPrefs = (who, interests, vibe, budgetRupees) =>
  rows(`insert into public.preferences (trip_id, user_id, interests, vibe) values ($1, $2, $3, $4)
        on conflict (trip_id, user_id) do update set interests = excluded.interests, vibe = excluded.vibe`, [trip, who.id, interests, vibe]).then(() =>
    budgetRupees && rows(`insert into public.member_budgets (trip_id, user_id, amount_minor) values ($1, $2, $3) on conflict (trip_id, user_id) do update set amount_minor = excluded.amount_minor`, [trip, who.id, budgetRupees * 100]));

describe('crew_preferences (used by plan generation)', () => {
  before(async () => {
    await setPrefs(org, ['Beaches', 'Nightlife'], 'packed', 9000);
    await setPrefs(ann, ['Beaches', 'Water sports'], 'packed', 8000);
  });

  test('returns only counts for the whole crew, never whose answers they are', async () => {
    const asBen = await actAs(db, ben.id).rows('select public.crew_preferences($1) as p', [trip]); // Ben saved nothing but may see the aggregate
    assert.equal(asBen[0].p.submitted, 2);
    assert.deepEqual(asBen[0].p.interests, { Beaches: 2, Nightlife: 1, 'Water sports': 1 });
    assert.deepEqual(asBen[0].p.vibes, { packed: 2 });
    assert.ok(!JSON.stringify(asBen[0].p).includes(org.id), 'no person ids anywhere');
  });

  test('crew_preferences hides a lone other-person submission, like the budget average', async () => {
    await rows('delete from public.preferences where trip_id = $1', [trip]);
    await setPrefs(org, ['Beaches'], 'chill', null);
    const asBen = await actAs(db, ben.id).rows('select public.crew_preferences($1) as p', [trip]);
    assert.equal(asBen[0].p.submitted, 1);
    assert.deepEqual(asBen[0].p.interests, {});
    const asOrg = await actAs(db, org.id).rows('select public.crew_preferences($1) as p', [trip]);
    assert.deepEqual(asOrg[0].p.interests, { Beaches: 1 });
    assert.equal((await actAs(db, stranger.id).try('select public.crew_preferences($1)', [trip])).ok, false, 'non-members are refused');
    assert.equal((await actAs(db, null).try('select public.crew_preferences($1)', [trip])).ok, false, 'anon is refused');
  });
});

describe('plan (A10 / A11 / B07)', () => {
  before(async () => {
    await rows('delete from public.preferences where trip_id = $1', [trip]);
    await setPrefs(org, ['Beaches', 'Seafood'], 'packed', 9000);
    await setPrefs(ann, ['Beaches'], 'packed', 8000);
  });

  test('before anything is generated, members read "no plan"', async () => {
    const r = await call('GET', '/plan', 'ann');
    assert.equal(r.status, 200);
    assert.equal(r.body.plan, null);
    assert.equal(r.body.is_organiser, false);
  });

  test('only the organiser can generate: a member gets 403 and nothing is stored', async () => {
    assert.equal((await hit('POST', '/plan', 'ann')).status, 403);
    assert.equal((await hit('POST', '/plan', 'stranger')).status, 404);
    assert.equal((await hit('POST', '/plan', null)).status, 401);
    assert.equal((await rows('select plan from public.trips where id = $1', [trip]))[0].plan, null);
  });

  test('the organiser builds a plan from destination, dates, vibe and interests, stored on the trip', async () => {
    const r = await call('POST', '/plan', 'org');
    assert.equal(r.status, 201);
    const plan = r.body.plan;
    assert.equal(plan.destination, 'Goa');
    assert.equal(plan.days.length, 3);
    assert.equal(plan.vibe, 'packed');
    assert.equal(plan.days[0].blocks.afternoon.length, 3);
    assert.ok(plan.days[0].blocks.afternoon[0].tags.includes('Beaches'), 'the crew\'s beach interest comes first');
    const [stored] = await rows('select plan from public.trips where id = $1', [trip]);
    assert.deepEqual(stored.plan.days[0], plan.days[0]);
  });

  test('members read it through RLS (read-only); strangers cannot', async () => {
    const asAnn = await call('GET', '/plan', 'ann');
    assert.equal(asAnn.status, 200);
    assert.equal(asAnn.body.plan.destination, 'Goa');
    assert.equal(asAnn.body.is_organiser, false);
    assert.equal((await hit('GET', '/plan', 'stranger')).status, 404);
    // and the database itself refuses a member's write, whatever the app does:
    const direct = await actAs(db, ann.id).rows(`update public.trips set plan = '{}'::jsonb where id = $1 returning id`, [trip]);
    assert.equal(direct.length, 0, 'RLS: a member cannot update the trip');
  });

  test('the organiser picks an option per block; a member cannot, and a made-up option is refused', async () => {
    const plan = (await call('GET', '/plan', 'org')).body.plan;
    const opt = plan.days[0].blocks.morning[1].id;
    const ok = await call('PUT', '/plan/selection', 'org', { day: 1, block: 'morning', option_id: opt });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.plan.selected['1.morning'], opt);
    assert.equal((await call('GET', '/plan', 'ann')).body.plan.selected['1.morning'], opt, 'members see the organiser\'s choice');
    assert.equal((await hit('PUT', '/plan/selection', 'ann', { day: 1, block: 'morning', option_id: opt })).status, 403);
    assert.equal((await hit('PUT', '/plan/selection', 'org', { day: 1, block: 'morning', option_id: 'goa-999' })).status, 400);
    assert.equal((await hit('PUT', '/plan/selection', 'org', { day: 1, block: 'noon', option_id: opt })).status, 400);
  });

  test('refuses (422) instead of inventing: unknown destination, or no dates', async () => {
    await rows(`update public.trips set destination = 'Atlantis' where id = $1`, [trip]);
    const unknown = await call('POST', '/plan', 'org');
    assert.equal(unknown.status, 422);
    assert.equal(unknown.body.error, 'no_local_data');
    await rows(`update public.trips set destination = 'Goa', start_date = null where id = $1`, [trip]);
    assert.equal((await call('POST', '/plan', 'org')).body.error, 'dates_needed');
    await rows(`update public.trips set destination = null, start_date = '2026-12-20' where id = $1`, [trip]);
    assert.equal((await call('POST', '/plan', 'org')).body.error, 'destination_needed');
    await rows(`update public.trips set destination = 'Goa' where id = $1`, [trip]);
  });
});

describe('stays shortlist (A15 / A16)', () => {
  let stays;
  before(async () => {
    stays = (await call('GET', '/stays', 'org')).body.stays;
  });

  test('stays come from the local list for the trip destination, with photos and no prices', async () => {
    const r = await call('GET', '/stays', 'ann');
    assert.equal(r.body.supported, true);
    assert.equal(r.body.stays.length, 4);
    assert.ok(r.body.stays.every((s) => s.photo && s.id.startsWith('goa-stay-')));
    assert.ok(!/₹|price|rating/i.test(JSON.stringify(r.body.stays)));
  });

  test('a member shortlists; others see the count but own list stays separate', async () => {
    assert.equal((await hit('POST', `/stays/${stays[0].id}/shortlist`, 'ann')).status, 201);
    assert.equal((await hit('POST', `/stays/${stays[0].id}/shortlist`, 'ann')).status, 201, 'doing it twice is harmless');
    assert.equal((await hit('POST', `/stays/${stays[0].id}/shortlist`, 'ben')).status, 201);
    const asBen = (await call('GET', '/stays', 'ben')).body.shortlist;
    assert.deepEqual(asBen.mine, [stays[0].id]);
    assert.equal(asBen.counts[stays[0].id], 2);
    const detail = await call('GET', `/stays/${stays[0].id}`, 'ann');
    assert.equal(detail.body.shortlisted, true);
    assert.equal(detail.body.shortlisted_by, 2);
  });

  test('PUT replaces my shortlist; unknown stays are refused; I cannot touch anyone else\'s rows', async () => {
    assert.equal((await call('PUT', '/stays/shortlist', 'ann', { stay_ids: [stays[1].id, stays[2].id] })).status, 200);
    assert.deepEqual((await call('GET', '/stays', 'ann')).body.shortlist.mine.sort(), [stays[1].id, stays[2].id].sort());
    assert.equal((await hit('PUT', '/stays/shortlist', 'ann', { stay_ids: ['nope'] })).status, 400);
    assert.equal((await call('GET', '/stays', 'ben')).body.shortlist.counts[stays[0].id], 1, 'Ann\'s change did not touch Ben\'s row');
    const del = await actAs(db, ann.id).rows(`delete from public.stays_shortlist where user_id = $1 returning stay_id`, [ben.id]);
    assert.equal(del.length, 0, 'RLS: cannot delete another member\'s shortlist');
    const forge = await actAs(db, ann.id).try(`insert into public.stays_shortlist (trip_id, user_id, stay_id) values ($1, $2, 'x')`, [trip, ben.id]);
    assert.equal(forge.ok, false, 'RLS: cannot add a row as someone else');
  });

  test('DELETE removes only mine; non-members get nothing', async () => {
    assert.equal((await hit('DELETE', `/stays/${stays[0].id}/shortlist`, 'ben')).status, 200);
    assert.deepEqual((await call('GET', '/stays', 'ben')).body.shortlist.mine, []);
    assert.equal((await hit('GET', '/stays', 'stranger')).status, 404);
    assert.equal((await hit('GET', `/stays/${stays[0].id}`, 'org')).status, 200);
    assert.equal((await hit('GET', '/stays/not-a-stay', 'org')).status, 404);
  });
});

describe('vote (A17 / B08): one vote per member, never counted twice', () => {
  test('a second vote by the same member REPLACES the first: one row, one count', async () => {
    assert.equal((await hit('PUT', '/votes/plan', 'ann', { option_id: 'yes' })).status, 200);
    assert.equal((await hit('PUT', '/votes/plan', 'ann', { option_id: 'change' })).status, 200);
    assert.equal((await hit('PUT', '/votes/plan', 'ann', { option_id: 'change' })).status, 200);
    const [{ n }] = await rows(`select count(*)::int n from public.option_votes where trip_id = $1 and scope = 'plan' and user_id = $2`, [trip, ann.id]);
    assert.equal(n, 1);
    const v = (await call('GET', '/votes', 'org')).body.plan;
    assert.deepEqual(v.tallies, { change: 1 }, 'counted once, as the latest choice');
  });

  test('counts and who has voted are shared, but a member sees only THEIR OWN choice', async () => {
    await hit('PUT', '/votes/plan', 'org', { option_id: 'yes' });
    const asBen = (await call('GET', '/votes', 'ben')).body;
    assert.deepEqual(asBen.plan.tallies, { yes: 1, change: 1 });
    assert.equal(asBen.plan.mine, null, 'Ben has not voted, and does not learn how others voted');
    const voted = Object.fromEntries(asBen.plan.voters.map((x) => [x.display_name, x.voted]));
    assert.deepEqual(voted, { Chris: true, Ann: true, Ben: false });
    assert.ok(asBen.plan.voters.every((x) => !('choice' in x) && !('option_id' in x)), 'no per-person choice is exposed');
    const direct = await actAs(db, ben.id).rows('select user_id from public.option_votes where trip_id = $1', [trip]);
    assert.equal(direct.length, 0, 'RLS: Ben cannot read other members\' votes');
    const asAnn = (await call('GET', '/votes', 'ann')).body;
    assert.equal(asAnn.plan.mine, 'change');
  });

  test('votes are validated: plan only takes yes/change, stays must be shortlisted-able, strangers cannot vote', async () => {
    assert.equal((await hit('PUT', '/votes/plan', 'ben', { option_id: 'maybe' })).status, 400);
    assert.equal((await hit('PUT', '/votes/stay', 'ben', { option_id: 'not-a-stay' })).status, 400);
    assert.equal((await hit('PUT', '/votes/bogus', 'ben', { option_id: 'yes' })).status, 404);
    assert.equal((await hit('PUT', '/votes/plan', 'stranger', { option_id: 'yes' })).status, 404);
    const forged = await actAs(db, ann.id).try(`insert into public.option_votes (trip_id, scope, option_id, user_id) values ($1, 'plan', 'yes', $2)`, [trip, ben.id]);
    assert.equal(forged.ok, false, 'RLS: cannot vote as someone else');
    const dup = await actAs(db, ann.id).try(`insert into public.option_votes (trip_id, scope, option_id, user_id) values ($1, 'plan', 'yes', $2)`, [trip, ann.id]);
    assert.equal(dup.ok, false, 'the primary key itself rejects a second row for the same member');
  });

  test('stays and experiences have their own single vote each; the leading option is the highest count', async () => {
    const stays = (await call('GET', '/stays', 'org')).body.stays;
    await hit('PUT', '/stays/shortlist', 'org', { stay_ids: [stays[0].id, stays[1].id] });
    await hit('PUT', '/votes/stay', 'org', { option_id: stays[0].id });
    await hit('PUT', '/votes/stay', 'ann', { option_id: stays[0].id });
    await hit('PUT', '/votes/stay', 'ben', { option_id: stays[1].id });
    const v = (await call('GET', '/votes', 'org')).body.stay;
    assert.deepEqual(v.tallies, { [stays[0].id]: 2, [stays[1].id]: 1 });
    assert.ok(v.options.some((o) => o.id === stays[0].id), 'options are the shortlisted stays');
    const exp = (await call('GET', '/experiences', 'ann')).body.experiences;
    assert.equal((await hit('PUT', '/votes/experience', 'ann', { option_id: exp[0].id })).status, 200);
    assert.deepEqual((await call('GET', '/votes', 'org')).body.experience.tallies, { [exp[0].id]: 1 });
  });

  test('the organiser locks the winner: members cannot lock, a second lock is refused, and voting then closes', async () => {
    const stays = (await call('GET', '/stays', 'org')).body.stays;
    assert.equal((await hit('POST', '/votes/stay/lock', 'ann', { option_id: stays[0].id })).status, 403);
    assert.equal((await hit('POST', '/votes/stay/lock', 'org', { option_id: 'nope' })).status, 400);
    const lock = await call('POST', '/votes/stay/lock', 'org', { option_id: stays[0].id });
    assert.equal(lock.status, 201);
    assert.equal((await hit('POST', '/votes/stay/lock', 'org', { option_id: stays[1].id })).status, 409);
    assert.equal((await call('GET', '/votes', 'ben')).body.stay.locked, stays[0].id);
    const late = await hit('PUT', '/votes/stay', 'ben', { option_id: stays[0].id });
    assert.equal(late.status, 403, 'cannot change a vote after the lock');
    assert.equal((await call('GET', '/votes', 'ann')).body.stay.tallies[stays[0].id], 2, 'the tally did not move');
    const overwrite = await actAs(db, org.id).try(`update public.vote_locks set option_id = 'x' where trip_id = $1`, [trip]);
    assert.equal(overwrite.ok, false, 'a lock cannot be edited (no update grant)');
  });
});

describe('expenses and settle up (A18 / A19)', () => {
  test('an amount that does not divide evenly splits to the paisa: shares sum exactly to the total', async () => {
    const r = await call('POST', '/expenses', 'org', { description: 'Dinner at Thalassa', amount_rupees: 100, category: 'Food' });
    assert.equal(r.status, 201);
    assert.equal(r.body.amount_minor, 10_000);
    const shares = (await rows('select share_minor from public.expense_splits where expense_id = $1 order by share_minor desc', [r.body.id])).map((x) => Number(x.share_minor));
    assert.deepEqual(shares, [3334, 3333, 3333]);
    assert.equal(shares.reduce((a, b) => a + b, 0), 10_000);
  });

  test('rupee amounts become integer paise without float drift (33.33 -> 3333, 0.1+0.2 style amounts)', async () => {
    const r = await call('POST', '/expenses', 'ann', { description: 'Snacks', amount_rupees: 33.33, category: 'Food', payer_id: ann.id });
    assert.equal(r.body.amount_minor, 3333);
    assert.equal(r.body.splits.reduce((a, s) => a + s.share_minor, 0), 3333);
  });

  test('a subset of the crew can split an expense; strangers cannot be added', async () => {
    const r = await call('POST', '/expenses', 'ben', { description: 'Scooter', amount_rupees: 500, category: 'Travel', participant_ids: [ben.id, ann.id] });
    assert.equal(r.status, 201);
    assert.deepEqual(r.body.splits.map((s) => s.share_minor), [25_000, 25_000]);
    assert.equal((await hit('POST', '/expenses', 'ben', { description: 'x', amount_rupees: 10, category: 'Other', participant_ids: [stranger.id] })).status, 400);
    assert.equal((await hit('POST', '/expenses', 'ben', { description: 'x', amount_rupees: 10, category: 'Other', payer_id: stranger.id })).status, 400);
  });

  test('validation: positive amount, known category, a description; and only members', async () => {
    assert.equal((await hit('POST', '/expenses', 'org', { description: 'x', amount_rupees: 0, category: 'Food' })).status, 400);
    assert.equal((await hit('POST', '/expenses', 'org', { description: 'x', amount_rupees: -5, category: 'Food' })).status, 400);
    assert.equal((await hit('POST', '/expenses', 'org', { description: '', amount_rupees: 5, category: 'Food' })).status, 400);
    assert.equal((await hit('POST', '/expenses', 'org', { description: 'x', amount_rupees: 5, category: 'Gold' })).status, 400);
    const before = (await rows('select count(*)::int n from public.expenses'))[0].n;
    assert.notEqual((await hit('POST', '/expenses', 'stranger', { description: 'x', amount_rupees: 5, category: 'Food' })).status, 201);
    assert.equal((await hit('POST', '/expenses', null, { description: 'x', amount_rupees: 5, category: 'Food' })).status, 401);
    assert.equal((await rows('select count(*)::int n from public.expenses'))[0].n, before, 'nothing was written');
  });

  test('add_expense refuses shares that do not add up, and negative shares, even if called directly', async () => {
    const bad = await actAs(db, org.id).try(`select public.add_expense($1, $2, 'x', 1000, 'Food', $3::jsonb)`, [trip, org.id, JSON.stringify([{ user_id: org.id, share_minor: 999 }])]);
    assert.equal(bad.ok, false);
    assert.match(bad.message, /add up/);
    const neg = await actAs(db, org.id).try(`select public.add_expense($1, $2, 'x', 1000, 'Food', $3::jsonb)`, [trip, org.id, JSON.stringify([{ user_id: org.id, share_minor: 1500 }, { user_id: ann.id, share_minor: -500 }])]);
    assert.equal(neg.ok, false);
    const outsider = await actAs(db, org.id).try(`select public.add_expense($1, $2, 'x', 1000, 'Food', $3::jsonb)`, [trip, org.id, JSON.stringify([{ user_id: stranger.id, share_minor: 1000 }])]);
    assert.equal(outsider.ok, false);
    const direct = await actAs(db, stranger.id).try(`select public.add_expense($1, $2, 'x', 1000, 'Food', $3::jsonb)`, [trip, stranger.id, JSON.stringify([{ user_id: stranger.id, share_minor: 1000 }])]);
    assert.equal(direct.ok, false, 'a non-member cannot call it');
    assert.equal((await actAs(db, org.id).try('insert into public.expense_splits (expense_id, user_id, share_minor) values (gen_random_uuid(), $1, 1)', [org.id])).ok, false, 'splits cannot be written directly');
  });

  test('the list shows totals, my share, a category breakdown and who paid', async () => {
    const r = await call('GET', '/expenses', 'ann');
    assert.equal(r.status, 200);
    assert.equal(r.body.total_minor, 10_000 + 3333 + 50_000);
    assert.equal(r.body.expenses.length, 3);
    assert.ok(r.body.expenses.every((e) => e.payer_name && Number.isInteger(e.amount_minor)));
    assert.deepEqual(r.body.by_category.map((c) => c.category).sort(), ['Food', 'Travel']);
    assert.equal(r.body.my_share_minor, 3333 + 1111 + 25_000, 'Ann\'s share of the three expenses (3333 of 10000, 1111 of 3333, 25000 of 500)');
    assert.equal((await hit('GET', '/expenses', 'stranger')).status === 200, false);
  });

  test('settle up suggests the fewest payments and everyone ends exactly even', async () => {
    const r = await call('GET', '/settle', 'org');
    assert.equal(r.status, 200);
    assert.ok(r.body.payments.length <= 2, 'three people never need more than two payments');
    const net = {};
    for (const p of r.body.payments) {
      net[p.from] = (net[p.from] ?? 0) - p.amount_minor;
      net[p.to] = (net[p.to] ?? 0) + p.amount_minor;
    }
    // independent check against the raw ledger
    const ledger = await rows(`select
      (select coalesce(sum(amount_minor), 0) from public.expenses where payer_id = $1)::bigint paid,
      (select coalesce(sum(share_minor), 0) from public.expense_splits s join public.expenses e on e.id = s.expense_id where s.user_id = $1 and e.trip_id = $2)::bigint owed`, [org.id, trip]);
    const orgNet = Number(ledger[0].paid) - Number(ledger[0].owed);
    assert.equal(net[org.id] ?? 0, orgNet, 'the suggested payments settle exactly what the ledger says');
    assert.equal(r.body.owed_to_me_minor - r.body.i_owe_minor, orgNet);
    assert.equal(r.body.settled_up, false);
  });

  test('marking a payment as paid reduces what is owed; once all are paid, the crew is settled', async () => {
    let r = (await call('GET', '/settle', 'org')).body;
    for (const p of r.payments) {
      const mover = p.from === org.id ? 'org' : p.from === ann.id ? 'ann' : 'ben';
      assert.equal((await hit('POST', '/settlements', mover, { from_user: p.from, to_user: p.to, amount_minor: p.amount_minor })).status, 201);
    }
    r = (await call('GET', '/settle', 'org')).body;
    assert.deepEqual(r.payments, []);
    assert.equal(r.settled_up, true);
  });

  test('you can only record a payment you made or received, between members', async () => {
    assert.equal((await hit('POST', '/settlements', 'org', { from_user: ann.id, to_user: ben.id, amount_minor: 100 })).status, 400);
    assert.equal((await hit('POST', '/settlements', 'org', { from_user: org.id, to_user: org.id, amount_minor: 100 })).status, 400);
    assert.equal((await hit('POST', '/settlements', 'org', { from_user: org.id, to_user: stranger.id, amount_minor: 100 })).status, 400);
    assert.equal((await hit('POST', '/settlements', 'org', { from_user: org.id, to_user: ann.id, amount_minor: 0 })).status, 400);
    assert.equal((await hit('POST', '/settlements', 'org', { from_user: org.id, to_user: ann.id, amount_minor: 1.5 })).status, 400);
  });

  test('another trip\'s expenses are invisible: a stranger\'s own trip stays separate', async () => {
    const otherTrip = (await actAs(db, stranger.id).rows(`insert into public.trips (organiser_id, name) values ($1, 'Mine') returning id`, [stranger.id]))[0].id;
    const r = await json(await srv.request('GET', `/api/trips/${otherTrip}/expenses`, { headers: { cookie: 'crew_at=stranger' } }));
    assert.equal(r.status, 200);
    assert.equal(r.body.expenses.length, 0);
    assert.equal(r.body.total_minor, 0);
  });
});

describe('older databases are reported plainly, not crashed', () => {
  test('without the newer migrations, the routes answer 503 needs_database_update (the stays list and the normal trip page still work)', async () => {
    const { freshDb: fresh } = await import('./pg.js');
    const old = await fresh({ upTo: '20261125092535_invitation_functions.sql' });
    const tk = new Map();
    const s = await startServer(pgliteGateway(old, tk));
    try {
      const id = await addUser(old, 'Old');
      tk.set('old', { id, email: 'o@example.test' });
      const t = (await actAs(old, id).rows(`insert into public.trips (organiser_id, name, destination, start_date, end_date) values ($1, 'Old', 'Goa', '2026-12-20', '2026-12-23') returning id`, [id]))[0].id;
      const get = (p, m = 'GET', b) => s.request(m, `/api/trips/${t}${p}`, { headers: { cookie: 'crew_at=old' }, body: b });
      assert.equal((await get('/plan')).status, 503);
      assert.equal((await get('/votes')).status, 503);
      assert.equal((await get('/plan', 'POST')).status, 503);
      assert.equal((await get('/expenses', 'POST', { description: 'x', amount_rupees: 5, category: 'Food' })).status, 503);
      const stays = await get('/stays');
      assert.equal(stays.status, 200);
      assert.equal((await stays.json()).shortlist_ready, false);
      assert.equal((await get('/')).status, 200, 'the normal trip page is untouched');
    } finally {
      await s.close();
      await old.close();
    }
  });
});

describe('where am I: GET /my-budget (my own budget minus my share of the costs)', () => {
  let t2;
  const as = (who, path = '/my-budget') => srv.request('GET', `/api/trips/${t2}${path}`, { headers: who ? { cookie: `crew_at=${who}` } : {} });
  const post = (who, path, body) => srv.request('POST', `/api/trips/${t2}${path}`, { headers: { cookie: `crew_at=${who}` }, body });

  before(async () => {
    t2 = (await actAs(db, org.id).rows(`insert into public.trips (organiser_id, name, destination, start_date, end_date, expected_size) values ($1, 'Budget trip', 'Goa', '2026-12-20', '2026-12-23', 3) returning id`, [org.id]))[0].id;
    for (const m of [ann, ben]) await rows(`insert into public.trip_members (trip_id, user_id, role) values ($1, $2, 'member')`, [t2, m.id]);
    await rows(`insert into public.member_budgets (trip_id, user_id, amount_minor) values ($1, $2, 900000), ($1, $3, 800000)`, [t2, org.id, ann.id]); // Ben sets none
    assert.equal((await post('org', '/expenses', { description: 'Villa advance', amount_rupees: 24000, category: 'Stay' })).status, 201);
    assert.equal((await post('org', '/expenses', { description: 'Dinner', amount_rupees: 100, category: 'Food' })).status, 201); // 3334 / 3333 / 3333 paise
  });

  test('exact paise: budget minus my share, an overspend of one third of a rupee is reported as such', async () => {
    const r = await (await as('ann')).json();
    assert.equal(r.budget_minor, 800_000);
    assert.equal(r.spent_minor, 800_000 + 3_333);
    assert.equal(r.left_minor, -3_333);
    assert.equal(r.over_budget, true);
    assert.equal(r.paid_by_me_minor, 0);
    assert.deepEqual(r.by_category, [{ category: 'Stay', amount_minor: 800_000 }, { category: 'Food', amount_minor: 3_333 }]);
    assert.equal(r.expense_count, 2);
  });

  test('the organiser sees their own numbers, including what they paid upfront (not what others owe)', async () => {
    const r = await (await as('org')).json();
    assert.equal(r.budget_minor, 900_000);
    assert.equal(r.spent_minor, 800_000 + 3_334);
    assert.equal(r.left_minor, 900_000 - 803_334);
    assert.equal(r.over_budget, false);
    assert.equal(r.paid_by_me_minor, 2_400_000 + 10_000);
  });

  test('no budget saved: left is null (never a made-up number), spending is still reported', async () => {
    const r = await (await as('ben')).json();
    assert.equal(r.budget_minor, null);
    assert.equal(r.left_minor, null);
    assert.equal(r.over_budget, false);
    assert.equal(r.spent_minor, 803_333);
  });

  test('private: a member never sees anyone else\'s budget, share or id in the response', async () => {
    const text = JSON.stringify(await (await as('ann')).json());
    assert.ok(!text.includes('900000') && !text.includes('2410000'), "Maya's budget and payments are not in Ann's answer");
    assert.ok(!text.includes(org.id) && !text.includes(ben.id), 'no other person ids');
  });

  test('only people on the trip: a stranger gets 404, signed-out gets 401', async () => {
    assert.equal((await as('stranger')).status, 404);
    assert.equal((await as(null)).status, 401);
  });

  test('an expense I am not part of does not count towards me', async () => {
    assert.equal((await post('org', '/expenses', { description: 'Org and Ben only', amount_rupees: 50, category: 'Other', participant_ids: [org.id, ben.id] })).status, 201);
    const r = await (await as('ann')).json();
    assert.equal(r.spent_minor, 803_333, 'Ann is not in that split');
    assert.equal(r.expense_count, 2);
  });
});
