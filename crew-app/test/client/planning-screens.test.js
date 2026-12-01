// The six planning screens (plan, stays, vote, expenses, settle up, experiences) rendered by the REAL browser modules under jsdom with a faked API. mount() also scans
// for stray null/undefined text and runs the structural accessibility audit on every screen.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { mockApi, mount, resetDom, text, tick, window } from './env.js';
import { clearMe } from '../../public/js/lib/api.js';
import { start } from '../../public/js/lib/router.js';
import { experiencesScreen } from '../../public/js/screens/experiences.js';
import { expensesScreen } from '../../public/js/screens/expenses.js';
import { planScreen } from '../../public/js/screens/plan.js';
import { settleScreen } from '../../public/js/screens/settle.js';
import { stayDetailScreen, staysScreen } from '../../public/js/screens/stays.js';
import { voteScreen } from '../../public/js/screens/vote.js';

start(document.getElementById('app'));

const ID = '22222222-2222-4222-8222-222222222222';
const ME = { id: 'me-1', display_name: 'Saqeeb Chand', email: 's@x.com' };
const params = { params: { id: ID } };
const T = (p) => `/api/trips/${ID}${p}`;
const NEEDS_UPDATE = { status: 503, body: { error: 'needs_database_update', message: 'x' } };
const no$ = (node) => assert.ok(!/\$|undefined/.test(text(node)));

beforeEach(() => {
  clearMe();
  resetDom(`/trips/${ID}`);
});

describe('plan (A10 / A11 / B07)', () => {
  const opt = (id, title, tags = []) => ({ id, title, tags });
  const mkPlan = (selected = {}) => ({
    version: 1, destination: 'Goa', vibe: 'balanced', selected,
    why: ['Includes Beaches picks from the crew.', 'Balanced pace: 2 options in each time block.'],
    days: [1, 2].map((d) => ({ day: d, date: `2026-12-2${d}`, blocks: { morning: [opt(`m${d}a`, `Morning A${d}`, ['History']), opt(`m${d}b`, `Morning B${d}`)], afternoon: [opt(`a${d}a`, `Afternoon A${d}`, ['Beaches'])], evening: [opt(`e${d}a`, `Evening A${d}`)] } })),
  });
  const info = (over = {}) => ({ plan: null, is_organiser: true, destination: 'Goa', start_date: '2026-12-20', end_date: '2026-12-22', ...over });

  test('organiser with no plan: Build, then the generating screen, then the plan', async () => {
    const calls = mockApi({ [`GET ${T('/plan')}`]: info(), [`POST ${T('/plan')}`]: { plan: mkPlan() } });
    const node = mount(await planScreen(ME, params));
    assert.match(text(node), /No plan yet/);
    node.querySelector('button.cta').click();
    assert.match(text(node.querySelector('[role="status"]')), /Building your Goa plan/, 'A10: shown while it builds');
    await tick(30);
    assert.ok(calls.some((c) => c.method === 'POST' && c.path === T('/plan')));
    assert.match(text(node), /Day 1/);
    assert.match(text(node), /Morning · 9 AM – 12 PM/);
    assert.match(text(node), /Morning A1/);
    assert.match(text(node), /Why this fits/);
    assert.ok(!text(node.querySelector('.opt')).includes('₹'));
    assert.match(text(node), /Prices are not shown/);
    no$(node);
  });

  test('day tabs switch the day; the organiser taps an option to choose it (saved), tapping again clears it', async () => {
    let plan = mkPlan();
    const calls = mockApi({ [`GET ${T('/plan')}`]: info({ plan }), [`PUT ${T('/plan/selection')}`]: ({ body }) => ({ plan: (plan = mkPlan(body.option_id ? { [`${body.day}.${body.block}`]: body.option_id } : {})) }) });
    const node = mount(await planScreen(ME, params));
    node.querySelectorAll('.chips button')[1].click();
    assert.match(text(node), /Morning A2/);
    assert.ok(!text(node).includes('Morning A1'));
    node.querySelector('button.opt').click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.method === 'PUT').body, { day: 2, block: 'morning', option_id: 'm2a' });
    assert.equal(node.querySelectorAll('button.opt[aria-pressed="true"]').length, 1);
    node.querySelector('button.opt[aria-pressed="true"]').click();
    await tick(30);
    assert.equal(calls.filter((c) => c.method === 'PUT')[1].body.option_id, null);
    assert.equal(node.querySelectorAll('button.opt[aria-pressed="true"]').length, 0);
  });

  test('a member (B07) sees the same plan read-only, the organiser\'s choice marked, and "Cast your vote"', async () => {
    mockApi({ [`GET ${T('/plan')}`]: info({ plan: mkPlan({ '1.morning': 'm1a' }), is_organiser: false }) });
    const node = mount(await planScreen(ME, params));
    assert.equal(node.querySelectorAll('button.opt').length, 0, 'nothing to tap');
    assert.match(text(node), /Chosen/);
    assert.match(text(node), /The organiser picks what the crew does/);
    assert.equal(node.querySelector('a.cta').getAttribute('href'), `/trips/${ID}/vote`);
    assert.match(text(node.querySelector('a.cta')), /Cast your vote/);
    assert.ok(![...node.querySelectorAll('button')].some((b) => /Rebuild|Build/.test(b.textContent)));
  });

  test('a member with no plan yet is told to wait; there is no Build button', async () => {
    mockApi({ [`GET ${T('/plan')}`]: info({ is_organiser: false }) });
    const node = mount(await planScreen(ME, params));
    assert.match(text(node), /organiser has not built the plan yet/);
    assert.equal(node.querySelector('button.cta'), null);
  });

  test('"Rebuild" only appears while nothing has been chosen, so a chosen option is never silently replaced', async () => {
    mockApi({ [`GET ${T('/plan')}`]: info({ plan: mkPlan() }) });
    assert.ok([...mount(await planScreen(ME, params)).querySelectorAll('button')].some((b) => b.textContent === 'Rebuild plan'));
    mockApi({ [`GET ${T('/plan')}`]: info({ plan: mkPlan({ '1.morning': 'm1a' }) }) });
    assert.ok(![...mount(await planScreen(ME, params)).querySelectorAll('button')].some((b) => b.textContent === 'Rebuild plan'));
  });

  test('refusals are explained and never fake a plan: unknown destination, missing dates, a failing server (retry)', async () => {
    mockApi({ [`GET ${T('/plan')}`]: info(), [`POST ${T('/plan')}`]: { status: 422, body: { error: 'no_local_data', message: 'We do not have suggestions for Atlantis yet.' } } });
    let node = mount(await planScreen(ME, params));
    node.querySelector('button.cta').click();
    await tick(30);
    assert.match(text(node.querySelector('.err')), /do not have suggestions/);
    assert.equal(node.querySelector('a.cta2').getAttribute('href'), `/trips/${ID}/where`);

    mockApi({ [`GET ${T('/plan')}`]: info(), [`POST ${T('/plan')}`]: { status: 422, body: { error: 'dates_needed', message: 'Set the trip dates first.' } } });
    node = mount(await planScreen(ME, params));
    node.querySelector('button.cta').click();
    await tick(30);
    assert.equal(node.querySelector('a.cta2').getAttribute('href'), `/trips/${ID}/basics`);

    mockApi({ [`GET ${T('/plan')}`]: info(), [`POST ${T('/plan')}`]: { status: 500, body: { error: 'server_error' } } });
    node = mount(await planScreen(ME, params));
    node.querySelector('button.cta').click();
    await tick(30);
    assert.match(text(node.querySelector('button.cta')), /Try again/);
  });

  test('on a database that has not been updated: a plain "not ready yet" page', async () => {
    mockApi({ [`GET ${T('/plan')}`]: NEEDS_UPDATE });
    const node = mount(await planScreen(ME, params));
    assert.match(text(node), /needs a database update/);
    assert.equal(node.querySelector('a.cta').getAttribute('href'), `/trips/${ID}`);
  });
});

describe('stays (A15 / A16)', () => {
  const stays = [
    { id: 'goa-stay-0', area: 'Palolem', type: 'Beach shack', note: 'Quiet south Goa beach.', photo: 'shack', title: 'Beach shack in Palolem' },
    { id: 'goa-stay-1', area: 'Baga', type: 'Hostel', note: 'Busy north Goa.', photo: 'hostel', title: 'Hostel in Baga' },
    { id: 'goa-stay-2', area: 'Anjuna', type: 'Villa', note: 'Cafes and markets.', photo: 'villa', title: 'Villa in Anjuna' },
  ];
  const data = (over = {}) => ({ destination: 'Goa', supported: true, stays, shortlist: { mine: [], counts: { 'goa-stay-1': 1 } }, shortlist_ready: true, ...over });

  test('list: photos, types, an honest "ideas, not listings" note, and no prices or ratings', async () => {
    mockApi({ [`GET ${T('/stays')}`]: data() });
    const node = mount(await staysScreen(ME, params));
    assert.match(text(node.querySelector('h1')), /Compare stays/);
    assert.equal(node.querySelectorAll('[style*="/assets/photos/"]').length, 3);
    assert.match(text(node), /stay ideas by area and type/);
    assert.ok(!/₹|★|\d reviews|\d\.\d/.test(text(node)), 'no prices, star ratings or review counts');
    assert.match(text(node), /1 other shortlisted this/);
    assert.equal(node.querySelector('a[href$="/stays/goa-stay-1"]').textContent, 'Hostel in Baga', 'each card opens its detail');
  });

  test('filter by type; select two; "Shortlist 2 for the vote" saves exactly those', async () => {
    const calls = mockApi({ [`GET ${T('/stays')}`]: data(), [`PUT ${T('/stays/shortlist')}`]: ({ body }) => ({ mine: body.stay_ids }) });
    const node = mount(await staysScreen(ME, params));
    [...node.querySelectorAll('.chips button')].find((b) => b.textContent === 'Hostel').click();
    assert.equal(node.querySelectorAll('a[href*="/stays/goa-stay-"]').length, 1);
    [...node.querySelectorAll('.chips button')].find((b) => b.textContent === 'All').click();
    node.querySelector('button[aria-label^="Add Beach shack"]').click();
    node.querySelector('button[aria-label^="Add Villa"]').click();
    const save = [...node.querySelectorAll('button.cta')].find((b) => /Shortlist/.test(b.textContent));
    assert.equal(save.textContent, 'Shortlist 2 for the vote');
    save.click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.method === 'PUT').body, { stay_ids: ['goa-stay-0', 'goa-stay-2'] });
    assert.match(text(node.querySelector('[role="status"]')), /Shortlist saved/);
  });

  test('a destination with no local data says so instead of showing anything made up', async () => {
    mockApi({ [`GET ${T('/stays')}`]: { destination: 'Atlantis', supported: false, stays: [], shortlist: { mine: [], counts: {} }, shortlist_ready: true } });
    const node = mount(await staysScreen(ME, params));
    assert.match(text(node), /No stay ideas for Atlantis yet/);
    assert.equal(node.querySelectorAll('[style*="/assets/photos/"]').length, 0);
  });

  test('detail: add and remove from my shortlist', async () => {
    const calls = mockApi({
      [`GET ${T('/stays/goa-stay-0')}`]: { destination: 'Goa', stay: stays[0], shortlisted: false, shortlisted_by: 0, shortlist_ready: true },
      [`POST ${T('/stays/goa-stay-0/shortlist')}`]: { shortlisted: true },
      [`DELETE ${T('/stays/goa-stay-0/shortlist')}`]: { shortlisted: false },
    });
    const node = mount(await stayDetailScreen(ME, { params: { id: ID, stayId: 'goa-stay-0' } }));
    assert.match(text(node), /Beach shack in Palolem/);
    assert.match(text(node), /Nobody has shortlisted this yet/);
    const toggle = node.querySelector('button.cta');
    toggle.click();
    await tick(30);
    assert.match(text(toggle), /Remove from my shortlist/);
    assert.match(text(node), /Shortlisted by 1 person/);
    toggle.click();
    await tick(30);
    assert.deepEqual(calls.filter((c) => c.method !== 'GET').map((c) => c.method), ['POST', 'DELETE']);
    assert.match(text(toggle), /Add to my shortlist/);
  });
});

describe('vote (A17 / B08)', () => {
  const voters = (...v) => [['me-1', 'Saqeeb Chand'], ['u2', 'Ann'], ['u3', 'Ben']].map(([user_id, display_name], i) => ({ user_id, display_name, voted: Boolean(v[i]) }));
  const base = (over = {}) => ({
    is_organiser: true, destination: 'Goa',
    plan: { available: true, tallies: {}, voters: voters(), locked: null, mine: null },
    stay: { options: [{ id: 'goa-stay-0', title: 'Beach shack in Palolem', note: 'Quiet.' }, { id: 'goa-stay-1', title: 'Hostel in Baga', note: 'Busy.' }], tallies: {}, voters: voters(), locked: null, mine: null },
    experience: { options: [{ id: 'goa-4', title: 'Baga Beach', tags: ['Beaches'] }], tallies: {}, voters: voters(), locked: null, mine: null },
    ...over,
  });

  test('plan vote: counts and who has voted, never anyone else\'s choice; the leading option is marked', async () => {
    mockApi({ [`GET ${T('/votes')}`]: base({ plan: { available: true, tallies: { yes: 2, change: 1 }, voters: voters(true, true, true), locked: null, mine: 'yes' } }) });
    const node = mount(await voteScreen(ME, params));
    assert.match(text(node.querySelector('h1')), /Crew vote/);
    assert.match(text(node), /3 of 3 voted/);
    assert.match(text(node), /Saqeeb Chand: voted · Ann: voted · Ben: voted/);
    const yes = [...node.querySelectorAll('button.opt-card')].find((b) => /I'm in/.test(b.textContent));
    assert.match(text(yes), /2 votes/);
    assert.match(text(yes), /Leading/);
    assert.match(text(yes), /Your vote/);
    assert.equal(yes.getAttribute('aria-pressed'), 'true');
    const progress = node.querySelector('[role="progressbar"]');
    assert.equal(progress.getAttribute('aria-valuenow'), '3');
  });

  test('voting sends one choice, then re-reads the counts (a changed vote replaces, never adds)', async () => {
    let mine = null;
    const calls = mockApi({
      [`GET ${T('/votes')}`]: () => base({ plan: { available: true, tallies: mine ? { [mine]: 1 } : {}, voters: voters(Boolean(mine)), locked: null, mine } }),
      [`PUT ${T('/votes/plan')}`]: ({ body }) => { mine = body.option_id; return { ok: true }; },
    });
    const node = mount(await voteScreen(ME, params));
    const button = (re) => [...node.querySelectorAll('button.opt-card')].find((b) => re.test(b.textContent));
    button(/I'm in/).click();
    await tick(30);
    assert.match(text(button(/I'm in/)), /1 vote/);
    button(/suggest a change/).click();
    await tick(30);
    assert.match(text(button(/suggest a change/)), /1 vote/);
    assert.match(text(button(/I'm in/)), /0 votes/, 'the first vote moved, it was not added to');
    assert.deepEqual(calls.filter((c) => c.method === 'PUT').map((c) => c.body.option_id), ['yes', 'change']);
  });

  test('the organiser can lock the leading option; once locked, everyone\'s buttons are disabled', async () => {
    const calls = mockApi({
      [`GET ${T('/votes')}`]: base({ stay: { options: base().stay.options, tallies: { 'goa-stay-1': 2, 'goa-stay-0': 1 }, voters: voters(true, true, true), locked: null, mine: null } }),
      [`POST ${T('/votes/stay/lock')}`]: { locked: 'goa-stay-1' },
    });
    const node = mount(await voteScreen(ME, params));
    const lock = [...node.querySelectorAll('button.cta2')].find((b) => /Lock Hostel in Baga/.test(b.textContent));
    assert.ok(lock, 'the winner can be locked');
    lock.click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.path.endsWith('/lock')).body, { option_id: 'goa-stay-1' });

    mockApi({ [`GET ${T('/votes')}`]: base({ stay: { options: base().stay.options, tallies: { 'goa-stay-1': 2 }, voters: voters(true, true, true), locked: 'goa-stay-1', mine: null } }) });
    const locked = mount(await voteScreen(ME, params));
    assert.match(text(locked), /Locked: Hostel in Baga/);
    const stayButtons = [...locked.querySelectorAll('button.opt-card')].filter((b) => /Hostel in Baga|Beach shack in Palolem/.test(b.textContent));
    assert.equal(stayButtons.length, 2);
    assert.ok(stayButtons.every((b) => b.disabled), 'a locked vote cannot be changed');
    assert.ok([...locked.querySelectorAll('button.opt-card')].filter((b) => /Baga Beach/.test(b.textContent)).every((b) => !b.disabled), 'other votes are unaffected');
  });

  test('a member never sees a lock button; a tie has no "Leading"; no plan yet says so', async () => {
    mockApi({ [`GET ${T('/votes')}`]: base({ is_organiser: false, plan: { available: false, tallies: {}, voters: voters(), locked: null, mine: null }, stay: { options: base().stay.options, tallies: { 'goa-stay-0': 1, 'goa-stay-1': 1 }, voters: voters(true, true), locked: null, mine: null } }) });
    const node = mount(await voteScreen(ME, params));
    assert.ok(![...node.querySelectorAll('button')].some((b) => /Lock/.test(b.textContent)));
    assert.ok(!text(node).includes('Leading'));
    assert.match(text(node), /There is no plan to vote on yet/);
  });

  test('a failed vote shows the reason and changes nothing; an old database gets the plain page', async () => {
    mockApi({ [`GET ${T('/votes')}`]: base(), [`PUT ${T('/votes/plan')}`]: { status: 403, body: { error: 'voting_closed', message: 'Voting on this is closed.' } } });
    const node = mount(await voteScreen(ME, params));
    [...node.querySelectorAll('button.opt-card')].find((b) => /I'm in/.test(b.textContent)).click();
    await tick(30);
    assert.match(text(node.querySelector('.err')), /closed/);
    mockApi({ [`GET ${T('/votes')}`]: NEEDS_UPDATE });
    assert.match(text(mount(await voteScreen(ME, params))), /needs a database update/);
  });
});

describe('expenses and settle up (A18 / A19)', () => {
  const members = [{ user_id: 'me-1', display_name: 'Saqeeb Chand', role: 'organiser' }, { user_id: 'u2', display_name: 'Ann Lee', role: 'member' }, { user_id: 'u3', display_name: 'Ben Roy', role: 'member' }];
  const data = (over = {}) => ({
    members, total_minor: 1_000_333, my_share_minor: 333_445, i_owe_minor: 12_500,
    by_category: [{ category: 'Stay', amount_minor: 600_000 }, { category: 'Food', amount_minor: 400_333 }],
    expenses: [
      { id: 'e1', description: 'Villa advance', amount_minor: 600_000, category: 'Stay', payer_id: 'u2', payer_name: 'Ann Lee', created_at: '2026-12-01T00:00:00Z', split_count: 3 },
      { id: 'e2', description: 'Dinner', amount_minor: 400_333, category: 'Food', payer_id: 'me-1', payer_name: 'Saqeeb Chand', created_at: '2026-12-02T00:00:00Z', split_count: 3 },
    ],
    ...over,
  });

  test('shows exact paise (no float drift), your share, what you owe, a category breakdown and who paid', async () => {
    mockApi({ [`GET ${T('/expenses')}`]: data() });
    const node = mount(await expensesScreen(ME, params));
    assert.match(text(node), /₹10,003\.33/);
    assert.match(text(node), /₹3,334\.45/);
    assert.match(text(node), /You owe ₹125 right now/);
    assert.match(text(node), /Stay · paid by Ann · split 3 ways/);
    assert.match(text(node), /Dinner/);
    assert.match(text(node), /Stay\s*60%/);
    assert.equal(node.querySelector('a[href$="/settle"]').textContent, 'Settle up →');
    no$(node);
  });

  test('filter by category', async () => {
    mockApi({ [`GET ${T('/expenses')}`]: data() });
    const node = mount(await expensesScreen(ME, params));
    [...node.querySelectorAll('.chips button')].find((b) => b.textContent === 'Food').click();
    assert.ok(text(node).includes('Dinner') && !text(node).includes('Villa advance'));
  });

  test('add-expense sheet: sends integer-ready rupees, who paid and who it is split between, then refreshes', async () => {
    let list = data();
    const calls = mockApi({ [`GET ${T('/expenses')}`]: () => list, [`POST ${T('/expenses')}`]: () => { list = data({ total_minor: 1_010_333 }); return { id: 'e3' }; } });
    const node = mount(await expensesScreen(ME, params));
    [...node.querySelectorAll('button.cta')].find((b) => /Add expense/.test(b.textContent)).click();
    const form = node.querySelector('form');
    assert.ok(form, 'the sheet opens');
    mount(node); // the open sheet is audited too (labels on every field)
    node.querySelector('#exp-desc').value = 'Scooters';
    node.querySelector('#exp-amount').value = '100.5';
    node.querySelector('#split-u3').checked = false;
    [...form.querySelectorAll('.chips button')].find((b) => b.textContent === 'Travel').click();
    form.dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
    await tick(40);
    const post = calls.find((c) => c.method === 'POST');
    assert.deepEqual(post.body, { description: 'Scooters', amount_rupees: 100.5, category: 'Travel', payer_id: 'me-1', participant_ids: ['me-1', 'u2'] });
    assert.equal(node.querySelector('form'), null, 'the sheet closes');
    assert.match(text(node), /₹10,103\.33/);
  });

  test('the sheet rejects an empty description, zero amount, or nobody to split with, and sends nothing', async () => {
    const calls = mockApi({ [`GET ${T('/expenses')}`]: data() });
    const node = mount(await expensesScreen(ME, params));
    [...node.querySelectorAll('button.cta')].find((b) => /Add expense/.test(b.textContent)).click();
    const form = node.querySelector('form');
    const submit = () => form.dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
    submit();
    assert.match(text(form.querySelector('.err')), /what it was for/);
    node.querySelector('#exp-desc').value = 'x';
    node.querySelector('#exp-amount').value = '0';
    submit();
    assert.match(text(form.querySelector('.err')), /above zero/);
    node.querySelector('#exp-amount').value = '5';
    form.querySelectorAll('input[type="checkbox"]').forEach((b) => { b.checked = false; });
    submit();
    assert.match(text(form.querySelector('.err')), /at least one person/);
    assert.ok(!calls.some((c) => c.method === 'POST'));
  });

  test('settle up: who owes you, what you owe, "Mark paid" records it, and "all settled up" when done', async () => {
    let payments = [{ from: 'u2', to: 'me-1', amount_minor: 85_000, from_name: 'Ann Lee', to_name: 'Saqeeb Chand' }, { from: 'me-1', to: 'u3', amount_minor: 25_000, from_name: 'Saqeeb Chand', to_name: 'Ben Roy' }];
    const view = () => ({ me: 'me-1', owed_to_me_minor: payments.filter((p) => p.to === 'me-1').reduce((a, p) => a + p.amount_minor, 0), i_owe_minor: payments.filter((p) => p.from === 'me-1').reduce((a, p) => a + p.amount_minor, 0), payments, settled_up: payments.length === 0 });
    const calls = mockApi({ [`GET ${T('/settle')}`]: view, [`POST ${T('/settlements')}`]: ({ body }) => { payments = payments.filter((p) => !(p.from === body.from_user && p.to === body.to_user)); return { ok: true }; } });
    const node = mount(await settleScreen(ME, params));
    assert.match(text(node), /You are owed\s*₹600/);
    assert.match(text(node), /owes you ₹850/);
    assert.match(text(node), /you owe ₹250/);
    assert.match(text(node), /does not move money/);
    assert.ok(!/UPI/.test(text(node)), 'no payment-app buttons: crew.com does not move money');
    node.querySelectorAll('button.pill-btn')[0].click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.method === 'POST').body, { from_user: 'u2', to_user: 'me-1', amount_minor: 85_000 });
    node.querySelector('button.pill-btn').click();
    await tick(30);
    assert.match(text(node), /All settled up/);
  });
});

describe('experiences (A14 / A14b)', () => {
  const experiences = [
    { id: 'goa-4', title: 'Baga Beach and water sports', block: 'afternoon', tags: ['Beaches', 'Water sports'], category: 'Water' },
    { id: 'goa-1', title: 'Fontainhas Latin Quarter walk', block: 'morning', tags: ['History', 'Cafes'], category: 'Food' },
    { id: 'goa-10', title: 'Nightlife around Baga and Calangute', block: 'evening', tags: ['Nightlife'], category: 'Night' },
  ];
  const votes = (over = {}) => ({ experience: { options: [], tallies: {}, voters: [], locked: null, mine: null, ...over } });

  test('cards from the local list, a filter, and no prices or ratings', async () => {
    mockApi({ [`GET ${T('/experiences')}`]: { destination: 'Goa', supported: true, experiences }, [`GET ${T('/votes')}`]: votes() });
    const node = mount(await experiencesScreen(ME, params));
    assert.match(text(node), /Baga Beach and water sports/);
    assert.ok(!/₹|rating|reviews|★|Real-time prices/.test(text(node)));
    [...node.querySelectorAll('.chips button')].find((b) => b.textContent === 'Night').click();
    assert.ok(text(node).includes('Nightlife around Baga') && !text(node).includes('Fontainhas'));
  });

  test('tick any two to compare them side by side (a third replaces the oldest)', async () => {
    mockApi({ [`GET ${T('/experiences')}`]: { destination: 'Goa', supported: true, experiences }, [`GET ${T('/votes')}`]: votes() });
    const node = mount(await experiencesScreen(ME, params));
    // labels flip between "Compare X" and "Stop comparing X" as you tick, so find each button by its title
    const cmp = (title) => [...node.querySelectorAll('button[aria-label]')].find((b) => b.getAttribute('aria-label').endsWith(title));
    cmp('Baga Beach and water sports').click();
    assert.equal(node.querySelector('[role="region"]'), null, 'one is not enough');
    cmp('Fontainhas Latin Quarter walk').click();
    const panel = node.querySelector('[role="region"]');
    assert.match(text(panel), /Baga Beach and water sports/);
    assert.match(text(panel), /Fontainhas Latin Quarter walk/);
    assert.match(text(panel), /Kind: Water/);
    assert.match(text(panel), /Fits: Morning/);
    assert.match(text(panel), /Prices and ratings are not shown/);
    cmp('Nightlife around Baga and Calangute').click();
    const after = text(node.querySelector('[role="region"]'));
    assert.ok(!after.includes('Baga Beach and water sports') && after.includes('Fontainhas') && after.includes('Nightlife around Baga'), 'the oldest pick dropped out');
  });

  test('vote buttons reuse the crew vote (scope "experience"); your pick is marked', async () => {
    let mine = null;
    const calls = mockApi({
      [`GET ${T('/experiences')}`]: { destination: 'Goa', supported: true, experiences },
      [`GET ${T('/votes')}`]: () => votes({ tallies: mine ? { [mine]: 1 } : {}, mine }),
      [`PUT ${T('/votes/experience')}`]: ({ body }) => { mine = body.option_id; return { ok: true }; },
    });
    const node = mount(await experiencesScreen(ME, params));
    [...node.querySelectorAll('button')].find((b) => b.textContent === 'Vote').click();
    await tick(30);
    assert.deepEqual(calls.find((c) => c.method === 'PUT').body, { option_id: 'goa-4' });
    assert.match(text(node), /Your vote/);
    assert.match(text(node), /1 vote/);
  });

  test('no local data for the destination: says so; voting unavailable on an old database is explained', async () => {
    mockApi({ [`GET ${T('/experiences')}`]: { destination: 'Atlantis', supported: false, experiences: [] } });
    assert.match(text(mount(await experiencesScreen(ME, params))), /Nothing to show for Atlantis yet/);
    mockApi({ [`GET ${T('/experiences')}`]: { destination: 'Goa', supported: true, experiences }, [`GET ${T('/votes')}`]: NEEDS_UPDATE });
    const node = mount(await experiencesScreen(ME, params));
    assert.match(text(node), /Voting needs a database update/);
    assert.ok([...node.querySelectorAll('button')].filter((b) => b.textContent === 'Vote').every((b) => b.disabled));
  });
});

describe('bottom bar: Expenses tab (as in the a18/a19/b09/b10 mockups)', () => {
  const members = [{ user_id: 'me-1', display_name: 'Saqeeb Chand', role: 'organiser' }];
  const empty = { members, total_minor: 0, my_share_minor: 0, i_owe_minor: 0, by_category: [], expenses: [] };

  test('Expenses and Settle up show the bar with the Expenses tab marked as the current page', async () => {
    mockApi({ [`GET ${T('/expenses')}`]: empty, [`GET ${T('/settle')}`]: { me: 'me-1', owed_to_me_minor: 0, i_owe_minor: 0, payments: [], settled_up: true } });
    for (const screenFn of [expensesScreen, settleScreen]) {
      const node = mount(await screenFn(ME, params));
      const tabs = [...node.querySelectorAll('nav[aria-label="Main"] a')].map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')]);
      assert.deepEqual(tabs, [['Home', '/'], ['Expenses', `/trips/${ID}/expenses`], ['Profile', '/profile']]);
      assert.equal(node.querySelector('nav a[aria-current="page"]').getAttribute('aria-label'), 'Expenses');
    }
  });
});

describe('bottom bar on every step inside a trip', () => {
  const steps = ['preferences', 'basics', 'where', 'picks', 'invite', 'plan', 'stays', 'stays/goa-stay-0', 'experiences', 'vote', 'welcome', 'waiting', 'expenses', 'settle'];
  const tabs = (node) => [...node.querySelectorAll('nav[aria-label="Main"] a')].map((a) => a.getAttribute('aria-label'));

  test('every trip step has Home, Expenses and Profile, and Expenses links to this trip', async () => {
    const { screen } = await import('../../public/js/lib/ui.js');
    const { h } = await import('../../public/js/lib/dom.js');
    for (const step of steps) {
      resetDom(`/trips/${ID}/${step}`);
      const node = mount(screen(h('h1', {}, 'A step')));
      assert.deepEqual(tabs(node), ['Home', 'Expenses', 'Profile'], step);
      assert.equal(node.querySelector('nav a[aria-label="Expenses"]').getAttribute('href'), `/trips/${ID}/expenses`, step);
      assert.equal(node.querySelectorAll('nav').length, 1, `${step}: exactly one bar`);
    }
  });

  test('the trip dashboard keeps its single bar, and screens outside a trip are unchanged', async () => {
    const { screen, bottomNav } = await import('../../public/js/lib/ui.js');
    const { h } = await import('../../public/js/lib/dom.js');
    resetDom(`/trips/${ID}`);
    assert.equal(mount(screen(h('h1', {}, 'Dash'), bottomNav('home', ID))).querySelectorAll('nav').length, 1, 'no second bar');
    for (const outside of ['/login', '/signup', `/join/AbCdEfGhIjKlMnOpQrStUvWxYz012345`, '/profile']) {
      resetDom(outside);
      assert.equal(mount(screen(h('h1', {}, 'Out'))).querySelectorAll('nav').length, 0, outside);
    }
  });

  test('real screens: Plan, Vote and Stays carry the bar with the Expenses tab', async () => {
    resetDom(`/trips/${ID}/plan`);
    mockApi({ [`GET ${T('/plan')}`]: { plan: null, is_organiser: false, destination: 'Goa', start_date: '2026-12-20', end_date: '2026-12-22' } });
    assert.deepEqual(tabs(mount(await planScreen(ME, params))), ['Home', 'Expenses', 'Profile']);
    resetDom(`/trips/${ID}/stays`);
    mockApi({ [`GET ${T('/stays')}`]: { destination: 'Atlantis', supported: false, stays: [], shortlist: { mine: [], counts: {} }, shortlist_ready: true } });
    assert.deepEqual(tabs(mount(await staysScreen(ME, params))), ['Home', 'Expenses', 'Profile']);
  });
});


describe('Expenses: "Your budget" card (how much of my budget is left on this trip)', () => {
  const members = [{ user_id: 'me-1', display_name: 'Saqeeb Chand', role: 'organiser' }];
  const expenses = { members, total_minor: 1_000_000, my_share_minor: 250_000, i_owe_minor: 0, by_category: [{ category: 'Stay', amount_minor: 1_000_000 }], expenses: [{ id: 'e1', description: 'Villa advance', amount_minor: 1_000_000, category: 'Stay', payer_id: 'me-1', payer_name: 'Saqeeb Chand', created_at: '2026-12-01T00:00:00Z', split_count: 4 }] };
  const budget = (over = {}) => ({ budget_minor: 800_000, spent_minor: 250_000, left_minor: 550_000, over_budget: false, paid_by_me_minor: 1_000_000, expense_count: 1, ...over });
  const open = async (b) => { resetDom(`/trips/${ID}/expenses`); mockApi({ [`GET ${T('/expenses')}`]: expenses, ...(b === undefined ? {} : { [`GET ${T('/my-budget')}`]: b }) }); return mount(await expensesScreen(ME, params)); };

  test('sits at the top of the Expenses tab: money left in big type, of my budget, private, with a progress bar', async () => {
    const node = await open(budget());
    const card = node.querySelector('.bcard');
    assert.ok(card, 'the budget card is on the Expenses screen');
    assert.ok(node.querySelector('.stats').compareDocumentPosition(card) & window.Node.DOCUMENT_POSITION_PRECEDING, 'above the crew totals');
    assert.match(text(card.querySelector('.blabel')), /Left in your budget/);
    assert.match(text(card.querySelector('.bamount')), /^₹5,500$/);
    assert.match(text(card), /of your ₹8,000 budget · private to you/);
    assert.equal(card.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'), '31');
    assert.match(text(card), /31% of your budget is spent \(your share of costs is ₹2,500\)/);
    assert.ok(!card.classList.contains('over') && !card.classList.contains('low'));
  });

  test('there is no separate "Where am I" tab: the bar stays Home, Expenses, Profile with visible labels', async () => {
    const node = await open(budget());
    assert.deepEqual([...node.querySelectorAll('nav .lbl')].map((x) => x.textContent), ['Home', 'Expenses', 'Profile']);
    assert.ok(!text(node).includes('Where am I'));
  });

  test('running low turns amber; over budget turns red and says by exactly how much', async () => {
    let node = await open(budget({ spent_minor: 700_000, left_minor: 100_000 }));
    assert.ok(node.querySelector('.bcard').classList.contains('low'));
    assert.match(text(node), /Running low/);
    node = await open(budget({ spent_minor: 803_333, left_minor: -3_333, over_budget: true }));
    assert.ok(node.querySelector('.bcard').classList.contains('over'));
    assert.match(text(node.querySelector('.blabel')), /Over your budget by/);
    assert.match(text(node.querySelector('.bamount')), /^₹33\.33$/);
    assert.match(text(node), /which is ₹33\.33 more than your budget/);
  });

  test('no budget saved: a prompt with a link to set one, and no invented amount', async () => {
    const node = await open(budget({ budget_minor: null, left_minor: null }));
    assert.match(text(node), /haven't set a budget yet/);
    assert.equal(node.querySelector(`a[href="/trips/${ID}/preferences"]`).textContent, 'Set my budget');
    assert.equal(node.querySelector('.bamount'), null);
  });

  test('nothing spent yet says the whole budget is available', async () => {
    const node = await open(budget({ spent_minor: 0, left_minor: 800_000, expense_count: 0 }));
    assert.match(text(node.querySelector('.bamount')), /^₹8,000$/);
    assert.match(text(node), /Nothing spent yet, so your whole budget is still available/);
  });

  test('if the budget cannot be loaded, Expenses still works (the card is simply left out)', async () => {
    const node = await open(undefined); // my-budget answers 404 in this mock
    assert.equal(node.querySelector('.bcard'), null);
    assert.match(text(node), /Trip total/);
    assert.match(text(node), /Villa advance/);
  });

  test('adding an expense refreshes the card (what is left changes)', async () => {
    let spent = 250_000;
    resetDom(`/trips/${ID}/expenses`);
    mockApi({
      [`GET ${T('/expenses')}`]: expenses,
      [`GET ${T('/my-budget')}`]: () => budget({ spent_minor: spent, left_minor: 800_000 - spent }),
      [`POST ${T('/expenses')}`]: () => { spent = 400_000; return { id: 'e2' }; },
    });
    const node = mount(await expensesScreen(ME, params));
    assert.match(text(node.querySelector('.bamount')), /^₹5,500$/);
    [...node.querySelectorAll('button.cta')].find((b) => /Add expense/.test(b.textContent)).click();
    node.querySelector('#exp-desc').value = 'Scooters';
    node.querySelector('#exp-amount').value = '1500';
    node.querySelector('form').dispatchEvent(new window.Event('submit', { cancelable: true, bubbles: true }));
    await tick(40);
    assert.match(text(node.querySelector('.bamount')), /^₹4,000$/, 'left is now 8,000 - 4,000');
  });
});
