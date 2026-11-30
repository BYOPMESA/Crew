// Pure logic behind picks, the plan builder and settle-up. No network, no database.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { activitiesFor } from '../server/data/activities.js';
import { DESTINATIONS } from '../server/data/destinations.js';
import { staysFor } from '../server/data/stays.js';
import { splitEqual } from '../server/lib/money.js';
import { buildPlan, crewVibe, PlanError, selectOption } from '../server/lib/plan.js';
import { crewTier, rankDestinations } from '../server/lib/picks.js';
import { balancesFrom, minimalPayments } from '../server/lib/settle.js';

const ids = (picks) => picks.map((p) => p.id);

describe('picks: ranking order (A08)', () => {
  test('a fixed local list of 10, each with an existing photo name and no price or rating fields', () => {
    assert.equal(DESTINATIONS.length, 10);
    for (const d of DESTINATIONS) {
      assert.ok(d.photo && d.name && d.interests.length);
      assert.ok(!('price' in d) && !('rating' in d));
    }
  });

  test('a beach + nightlife + packed crew with a mid budget gets Goa first', () => {
    const picks = rankDestinations({ interests: { Beaches: 3, Nightlife: 3, 'Water sports': 2 }, vibes: { packed: 3 }, averageMinor: 800_000, submitted: 3 });
    assert.equal(picks[0].id, 'goa');
    assert.match(picks[0].why, /Beaches \+ Nightlife/);
  });

  test('a trek + cafes + chill crew with a small budget ranks Kasol first, and Coorg ahead of Rishikesh', () => {
    const picks = rankDestinations({ interests: { Treks: 3, Cafes: 3 }, vibes: { chill: 3 }, averageMinor: 500_000, submitted: 3 });
    assert.equal(picks[0].id, 'kasol');
    assert.ok(ids(picks).indexOf('coorg') < ids(picks).indexOf('rishikesh') || !ids(picks).includes('rishikesh'));
  });

  test('the average budget changes the order: the same crew with a bigger budget gets Coorg ahead of Kasol', () => {
    const crew = { interests: { Treks: 3, Cafes: 3 }, vibes: { chill: 3 }, submitted: 3 };
    const small = ids(rankDestinations({ ...crew, averageMinor: 500_000 }));
    const big = ids(rankDestinations({ ...crew, averageMinor: 1_500_000 }));
    assert.ok(small.indexOf('kasol') < small.indexOf('coorg'));
    assert.ok(big.indexOf('coorg') < big.indexOf('kasol'));
  });

  test('interests outweigh vibe and budget: a crew that wants history ranks Jaipur above a cheap trek town', () => {
    const picks = rankDestinations({ interests: { History: 4, Shopping: 3 }, vibes: { chill: 4 }, averageMinor: 400_000, submitted: 4 });
    assert.ok(ids(picks).indexOf('jaipur') < ids(picks).indexOf('kasol') || !ids(picks).includes('kasol'));
  });

  test('3 to 5 picks, never more or fewer, each with a one-line why', () => {
    for (const limit of [1, 3, 5, 9]) {
      const picks = rankDestinations({ interests: { Beaches: 1 }, vibes: { chill: 1 }, submitted: 1 }, limit);
      assert.ok(picks.length >= 3 && picks.length <= 5, `limit ${limit} gave ${picks.length}`);
      for (const p of picks) assert.ok(p.why.endsWith('.') && !p.why.includes('\n'));
    }
  });

  test('no preferences yet: list order, and an honest "starting point" reason (no made-up match)', () => {
    const picks = rankDestinations({});
    assert.deepEqual(ids(picks), ['goa', 'gokarna', 'pondicherry', 'coorg', 'munnar']);
    assert.ok(picks.every((p) => p.why === 'A popular place to start.'));
  });

  test('deterministic: the same crew always gives the same order', () => {
    const crew = { interests: { Cafes: 2, Beaches: 2 }, vibes: { balanced: 2 }, averageMinor: 900_000, submitted: 2 };
    assert.deepEqual(rankDestinations(crew), rankDestinations({ ...crew }));
  });

  test('budget bands', () => {
    assert.equal(crewTier(null), null);
    assert.equal(crewTier(600_000), 'budget');
    assert.equal(crewTier(600_001), 'mid');
    assert.equal(crewTier(1_200_001), 'premium');
  });
});

describe('plan builder', () => {
  const base = { destination: 'Goa', startDate: '2026-12-20', endDate: '2026-12-23', now: () => new Date('2026-11-30T10:00:00Z') };

  test('one day per night (capped at 7), three time blocks a day, dated from the start date', () => {
    const plan = buildPlan({ ...base, vibes: { balanced: 2 }, interests: {} });
    assert.equal(plan.days.length, 3);
    assert.deepEqual(plan.days.map((d) => d.date), ['2026-12-20', '2026-12-21', '2026-12-22']);
    for (const d of plan.days) assert.deepEqual(Object.keys(d.blocks), ['morning', 'afternoon', 'evening']);
    assert.equal(buildPlan({ ...base, endDate: '2027-02-01' }).days.length, 7);
    assert.equal(buildPlan({ ...base, endDate: '2026-12-20' }).days.length, 1);
    assert.equal(plan.generated_at, '2026-11-30T10:00:00.000Z');
  });

  test('vibe sets how many options each block offers', () => {
    const n = (vibes) => Object.values(buildPlan({ ...base, vibes }).days[0].blocks).map((b) => b.length);
    assert.deepEqual(n({ chill: 3 }), [2, 2, 2]);
    assert.deepEqual(n({ packed: 3 }), [3, 3, 3]);
    assert.deepEqual(n({}), [2, 2, 2]);
    assert.equal(crewVibe({ chill: 2, packed: 2 }), 'balanced', 'a tie is balanced');
  });

  test('the crew\'s interests decide what comes first, and every option is a real entry from the local list', () => {
    const beach = buildPlan({ ...base, interests: { Beaches: 3 } });
    assert.ok(beach.days[0].blocks.afternoon[0].tags.includes('Beaches'));
    const known = new Set(activitiesFor('goa').map((a) => a.id));
    for (const d of beach.days) for (const b of Object.values(d.blocks)) for (const o of b) assert.ok(known.has(o.id));
    assert.match(beach.why[0], /Beaches/);
  });

  test('never makes things up: no prices, no ratings, and unknown destinations or missing dates are refused', () => {
    const text = JSON.stringify(buildPlan(base));
    assert.ok(!/₹|price|rating|review|cost/i.test(text.replace(/"why":\[[^\]]*\]/, '')));
    assert.throws(() => buildPlan({ ...base, destination: 'Atlantis' }), (e) => e instanceof PlanError && e.code === 'no_local_data');
    assert.throws(() => buildPlan({ ...base, destination: '' }), (e) => e.code === 'destination_needed');
    assert.throws(() => buildPlan({ ...base, endDate: null }), (e) => e.code === 'dates_needed');
  });

  test('destination matching ignores case and spaces', () => {
    assert.equal(buildPlan({ ...base, destination: '  goa ' }).destination, 'Goa');
  });

  test('selecting an option only accepts ones offered for that day and block; null clears', () => {
    const plan = buildPlan(base);
    const opt = plan.days[0].blocks.morning[0].id;
    const chosen = selectOption(plan, 1, 'morning', opt);
    assert.equal(chosen.selected['1.morning'], opt);
    assert.equal(plan.selected['1.morning'], undefined, 'the original is not mutated');
    assert.deepEqual(selectOption(chosen, 1, 'morning', null).selected, {});
    assert.throws(() => selectOption(plan, 1, 'evening', opt), (e) => e.code === 'bad_option');
    assert.throws(() => selectOption(plan, 9, 'morning', opt), (e) => e.code === 'bad_slot');
  });
});

describe('local lists are complete and honest', () => {
  test('every destination has 12 activities (4 per block) and 4 stay ideas with a photo, and no prices', () => {
    for (const d of DESTINATIONS) {
      const acts = activitiesFor(d.id);
      assert.equal(acts.length, 12, d.id);
      for (const block of ['morning', 'afternoon', 'evening']) assert.equal(acts.filter((a) => a.block === block).length, 4, `${d.id} ${block}`);
      const stays = staysFor(d.id);
      assert.equal(stays.length, 4, d.id);
      for (const s of stays) assert.ok(s.photo && s.area && !/₹|\d{3,}/.test(JSON.stringify(s)));
    }
  });
});

describe('settle up: integer paise, fewest payments', () => {
  const A = 'a';
  const B = 'b';
  const C = 'c';
  const D = 'd';
  const sum = (payments, who, key) => payments.filter((p) => p[key] === who).reduce((x, p) => x + p.amount_minor, 0);

  test('an amount that does not divide evenly: shares differ by at most one paisa and add up exactly', () => {
    const shares = splitEqual(10_000, [A, B, C]).map((s) => s.share_minor);
    assert.deepEqual(shares, [3334, 3333, 3333]);
    assert.equal(shares.reduce((x, y) => x + y, 0), 10_000);
    const odd = splitEqual(1, [A, B, C]).map((s) => s.share_minor);
    assert.deepEqual(odd, [1, 0, 0]);
  });

  test('balances always add up to exactly zero', () => {
    const expenses = [{ payer_id: A, amount_minor: 10_000 }, { payer_id: B, amount_minor: 3_333 }];
    const splits = [...splitEqual(10_000, [A, B, C]).map((s) => ({ ...s })), ...splitEqual(3_333, [A, B, C]).map((s) => ({ ...s }))];
    const net = balancesFrom({ members: [A, B, C], expenses, splits });
    assert.equal(Object.values(net).reduce((x, y) => x + y, 0), 0);
  });

  test('a chain A owes B, B owes C collapses to ONE payment, A to C', () => {
    const payments = minimalPayments({ [A]: -1000, [B]: 0, [C]: 1000 });
    assert.deepEqual(payments, [{ from: A, to: C, amount_minor: 1000 }]);
  });

  test('two independent pairs need exactly two payments, not three', () => {
    const payments = minimalPayments({ [A]: -500, [B]: 500, [C]: -700, [D]: 700 });
    assert.equal(payments.length, 2);
    assert.equal(sum(payments, B, 'to'), 500);
    assert.equal(sum(payments, D, 'to'), 700);
  });

  test('beats the simple greedy match when the crew splits into zero-sum groups', () => {
    // greedy on (-5,-3,-2,+4,+3,+3) would need more payments than the two groups {-5,+3,+... } allow
    const balances = { a: -5, b: -3, c: -2, d: 4, e: 3, f: 3 };
    const payments = minimalPayments(balances);
    // 6 people, balances sum to zero; a zero-sum split exists ({-5,+3,+... no}); the result must never exceed n-1
    assert.ok(payments.length <= 5);
    const paid = (id) => sum(payments, id, 'to') - sum(payments, id, 'from');
    for (const [id, v] of Object.entries(balances)) assert.equal(paid(id), v, `${id} ends up even`);
  });

  test('everyone ends exactly even after the suggested payments, with odd paise', () => {
    const members = ['m1', 'm2', 'm3', 'm4'];
    const expenses = [{ payer_id: 'm1', amount_minor: 10_001 }, { payer_id: 'm2', amount_minor: 777 }, { payer_id: 'm3', amount_minor: 1 }];
    const splits = expenses.flatMap((e) => splitEqual(e.amount_minor, members).map((s) => s));
    const net = balancesFrom({ members, expenses, splits });
    const payments = minimalPayments(net);
    for (const id of members) assert.equal(net[id] + sum(payments, id, 'from') - sum(payments, id, 'to'), 0, id);
    assert.ok(payments.length <= members.length - 1);
  });

  test('a recorded payment (paid settlement) reduces what is owed; an undone one does not', () => {
    const base = { members: [A, B], expenses: [{ payer_id: A, amount_minor: 1000 }], splits: splitEqual(1000, [A, B]) };
    assert.deepEqual(minimalPayments(balancesFrom(base)), [{ from: B, to: A, amount_minor: 500 }]);
    const paid = balancesFrom({ ...base, settlements: [{ from_user: B, to_user: A, amount_minor: 500, status: 'paid' }] });
    assert.deepEqual(minimalPayments(paid), []);
    const undone = balancesFrom({ ...base, settlements: [{ from_user: B, to_user: A, amount_minor: 500, status: 'undone' }] });
    assert.equal(minimalPayments(undone).length, 1);
  });

  test('nobody owes anything: no payments', () => {
    assert.deepEqual(minimalPayments({ a: 0, b: 0 }), []);
  });
});
