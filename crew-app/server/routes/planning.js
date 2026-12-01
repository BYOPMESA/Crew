import { Router } from 'express';
import { z } from 'zod';
import { activitiesFor, experiencesFor, placeKey } from '../data/activities.js';
import { staysFor } from '../data/stays.js';
import { parse, sendDbError, wrap } from '../lib/http.js';
import { rupeesToMinor, splitEqual } from '../lib/money.js';
import { buildPlan, PlanError, selectOption } from '../lib/plan.js';
import { balancesFrom, minimalPayments } from '../lib/settle.js';
import { requireAuth } from '../middleware/auth.js';
import { uuidParam } from '../schemas.js';

const SCOPES = ['plan', 'stay', 'experience'];
const CATEGORIES = ['Stay', 'Food', 'Travel', 'Activities', 'Other'];

// A project that has not had the newer migrations applied yet answers with "function/table/column does not exist".
// That is reported plainly (503) instead of crashing, and nothing else in the app is affected.
const MISSING = new Set(['PGRST202', '42883', '42P01', 'PGRST205', '42703', 'PGRST204']);
const isMissing = (error) => MISSING.has(error?.code);
const needsUpdate = (res) =>
  res.status(503).json({ error: 'needs_database_update', message: 'This feature needs a database update that has not been applied yet.' });
const fail = (res, error) => (isMissing(error) ? needsUpdate(res) : sendDbError(res, error));

const optionSchema = z.object({ option_id: z.string().trim().min(1).max(80) }).strict();
const selectionSchema = z.object({ day: z.number().int().min(1).max(7), block: z.enum(['morning', 'afternoon', 'evening']), option_id: z.string().max(80).nullable() }).strict();
const shortlistSchema = z.object({ stay_ids: z.array(z.string().max(80)).max(40) }).strict();
const expenseSchema = z
  .object({
    description: z.string().trim().min(1, 'Describe what it was for').max(120),
    amount_rupees: z.number().positive('Enter an amount above zero').max(10_000_000),
    category: z.enum(CATEGORIES),
    payer_id: uuidParam.optional(),
    participant_ids: z.array(uuidParam).min(1).max(20).optional(),
  })
  .strict();
const settlementSchema = z.object({ from_user: uuidParam, to_user: uuidParam, amount_minor: z.number().int().positive().max(100_000_000_000) }).strict();

export function planningRoutes({ gateway, config }) {
  const router = Router({ mergeParams: true });
  const auth = requireAuth(gateway, config);

  // Validate :id for everything under /api/trips/:id, then only require a session for the paths handled here
  // (everything else falls through to the other trip routes untouched).
  router.use((req, res, next) => (uuidParam.safeParse(req.params.id).success ? next() : res.status(404).json({ error: 'not_found' })));
  router.use(['/plan', '/stays', '/votes', '/experiences', '/expenses', '/settle', '/settlements', '/my-budget'], auth);

  async function loadTrip(req, res) {
    const { data, error } = await req.db
      .from('trips')
      .select('id, name, destination, start_date, end_date, expected_size, organiser_id')
      .eq('id', req.params.id)
      .single();
    if (error) {
      sendDbError(res, error); // RLS hides other people's trips: 404
      return null;
    }
    return { ...data, is_organiser: data.organiser_id === req.user.id };
  }

  /** Crew aggregates (never one person's answers). Falls back to the caller's own answers if the function is not deployed. */
  async function crewPreferences(req) {
    const { data, error } = await req.db.rpc('crew_preferences', { p_trip: req.params.id });
    if (!error && data) return { interests: data.interests ?? {}, vibes: data.vibes ?? {}, submitted: data.submitted ?? 0, personal_only: false };
    if (error && !isMissing(error)) return { error };
    const { data: mine, error: e2 } = await req.db.from('preferences').select('interests, vibe').eq('trip_id', req.params.id).eq('user_id', req.user.id).maybeSingle();
    if (e2) return { error: e2 };
    return {
      interests: Object.fromEntries((mine?.interests ?? []).map((i) => [i, 1])),
      vibes: mine?.vibe ? { [mine.vibe]: 1 } : {},
      submitted: mine ? 1 : 0,
      personal_only: true,
    };
  }

  async function members(req) {
    const { data, error } = await req.db.rpc('trip_progress', { p_trip: req.params.id });
    return error ? { error } : { list: data.map((m) => ({ user_id: m.user_id, display_name: m.display_name, role: m.role })) };
  }

  // (Destination picks, A08, live in routes/trips.js: GET /:id/destinations.)

  // ---------------------------------------------------------------- plan (A10 / A11 / B07)
  router.get(
    '/plan',
    wrap(async (req, res) => {
      const { data, error } = await req.db.from('trips').select('plan, destination, start_date, end_date, organiser_id').eq('id', req.params.id).single();
      if (error) return fail(res, error);
      res.json({ plan: data.plan ?? null, is_organiser: data.organiser_id === req.user.id, destination: data.destination, start_date: data.start_date, end_date: data.end_date });
    }),
  );

  router.post(
    '/plan',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res);
      if (!trip) return;
      if (!trip.is_organiser) return res.status(403).json({ error: 'organiser_only', message: 'Only the organiser can build the plan.' });
      const prefs = await crewPreferences(req);
      if (prefs.error) return sendDbError(res, prefs.error);
      let plan;
      try {
        plan = buildPlan({ destination: trip.destination, startDate: trip.start_date, endDate: trip.end_date, vibes: prefs.vibes, interests: prefs.interests, submitted: prefs.submitted });
      } catch (err) {
        if (err instanceof PlanError) return res.status(err.status).json({ error: err.code, message: err.message });
        throw err;
      }
      const { data, error } = await req.db.from('trips').update({ plan }).eq('id', req.params.id).select('plan');
      if (error) return fail(res, error);
      if (!data?.length) return res.status(404).json({ error: 'not_found' });
      res.status(201).json({ plan: data[0].plan });
    }),
  );

  router.put(
    '/plan/selection',
    wrap(async (req, res) => {
      const body = parse(selectionSchema, req.body, res);
      if (!body) return;
      const trip = await loadTrip(req, res);
      if (!trip) return;
      if (!trip.is_organiser) return res.status(403).json({ error: 'organiser_only', message: 'Only the organiser can change the plan.' });
      const current = await req.db.from('trips').select('plan').eq('id', req.params.id).single();
      if (current.error) return fail(res, current.error);
      if (!current.data.plan) return res.status(404).json({ error: 'no_plan', message: 'There is no plan yet.' });
      let plan;
      try {
        plan = selectOption(current.data.plan, body.day, body.block, body.option_id);
      } catch (err) {
        if (err instanceof PlanError) return res.status(err.status).json({ error: err.code, message: err.message });
        throw err;
      }
      const { data, error } = await req.db.from('trips').update({ plan }).eq('id', req.params.id).select('plan');
      if (error) return fail(res, error);
      if (!data?.length) return res.status(404).json({ error: 'not_found' });
      res.json({ plan: data[0].plan });
    }),
  );

  // ---------------------------------------------------------------- stays (A15 / A16)
  const staysOf = (trip) => {
    return staysFor(placeKey(trip.destination));
  };
  async function shortlistRows(req) {
    const { data, error } = await req.db.from('stays_shortlist').select('stay_id, user_id').eq('trip_id', req.params.id);
    if (error && !isMissing(error)) return { error };
    return { rows: error ? [] : data, ready: !error };
  }
  const shortlistView = (rows, meId) => ({
    mine: rows.filter((r) => r.user_id === meId).map((r) => r.stay_id),
    counts: rows.reduce((acc, r) => ({ ...acc, [r.stay_id]: (acc[r.stay_id] ?? 0) + 1 }), {}),
  });

  router.get(
    '/stays',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res);
      if (!trip) return;
      const s = await shortlistRows(req);
      if (s.error) return sendDbError(res, s.error);
      const stays = staysOf(trip);
      res.json({ destination: trip.destination, supported: stays.length > 0, stays, shortlist: shortlistView(s.rows, req.user.id), shortlist_ready: s.ready });
    }),
  );

  router.put(
    '/stays/shortlist',
    wrap(async (req, res) => {
      const body = parse(shortlistSchema, req.body, res);
      if (!body) return;
      const trip = await loadTrip(req, res);
      if (!trip) return;
      const valid = new Set(staysOf(trip).map((s) => s.id));
      const ids = [...new Set(body.stay_ids)];
      if (ids.some((id) => !valid.has(id))) return res.status(400).json({ error: 'invalid_stay', message: 'One of those stays is not in the list.' });
      const del = await req.db.from('stays_shortlist').delete().eq('trip_id', req.params.id).eq('user_id', req.user.id);
      if (del.error) return fail(res, del.error);
      if (ids.length) {
        const ins = await req.db.from('stays_shortlist').insert(ids.map((stay_id) => ({ trip_id: req.params.id, user_id: req.user.id, stay_id })));
        if (ins.error) return fail(res, ins.error);
      }
      res.json({ mine: ids });
    }),
  );

  router.get(
    '/stays/:stayId',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res);
      if (!trip) return;
      const stay = staysOf(trip).find((s) => s.id === req.params.stayId);
      if (!stay) return res.status(404).json({ error: 'not_found' });
      const s = await shortlistRows(req);
      if (s.error) return sendDbError(res, s.error);
      const view = shortlistView(s.rows, req.user.id);
      res.json({ destination: trip.destination, stay, shortlisted: view.mine.includes(stay.id), shortlisted_by: view.counts[stay.id] ?? 0, shortlist_ready: s.ready });
    }),
  );

  router.post(
    '/stays/:stayId/shortlist',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res);
      if (!trip) return;
      if (!staysOf(trip).some((s) => s.id === req.params.stayId)) return res.status(404).json({ error: 'not_found' });
      const { error } = await req.db.from('stays_shortlist').insert({ trip_id: req.params.id, user_id: req.user.id, stay_id: req.params.stayId });
      if (error && error.code !== '23505') return fail(res, error);
      res.status(201).json({ shortlisted: true });
    }),
  );

  router.delete(
    '/stays/:stayId/shortlist',
    wrap(async (req, res) => {
      const { error } = await req.db.from('stays_shortlist').delete().eq('trip_id', req.params.id).eq('user_id', req.user.id).eq('stay_id', req.params.stayId);
      if (error) return fail(res, error);
      res.json({ shortlisted: false });
    }),
  );

  // ---------------------------------------------------------------- experiences (A14)
  router.get(
    '/experiences',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res);
      if (!trip) return;
      const experiences = experiencesFor(placeKey(trip.destination));
      res.json({ destination: trip.destination, supported: experiences.length > 0, experiences });
    }),
  );

  // ---------------------------------------------------------------- votes (A17 / B08)
  async function optionsFor(req, trip, scope) {
    if (scope === 'plan') return ['yes', 'change'];
    const key = placeKey(trip.destination);
    return scope === 'stay' ? staysFor(key).map((s) => s.id) : activitiesFor(key).map((a) => a.id);
  }

  router.get(
    '/votes',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res);
      if (!trip) return;
      const summaries = {};
      for (const scope of SCOPES) {
        const { data, error } = await req.db.rpc('vote_summary', { p_trip: req.params.id, p_scope: scope });
        if (error) return fail(res, error);
        summaries[scope] = data;
      }
      const mineRes = await req.db.from('option_votes').select('scope, option_id').eq('trip_id', req.params.id).eq('user_id', req.user.id);
      if (mineRes.error) return fail(res, mineRes.error);
      const mine = Object.fromEntries(mineRes.data.map((v) => [v.scope, v.option_id]));
      const planRes = await req.db.from('trips').select('plan').eq('id', req.params.id).single();
      const hasPlan = !planRes.error && Boolean(planRes.data?.plan);
      const s = await shortlistRows(req);
      const stays = staysOf(trip);
      const shortlisted = new Set((s.rows ?? []).map((r) => r.stay_id));
      res.json({
        is_organiser: trip.is_organiser,
        destination: trip.destination,
        plan: { available: hasPlan, ...summaries.plan, mine: mine.plan ?? null },
        stay: { options: stays.filter((x) => shortlisted.has(x.id)), ...summaries.stay, mine: mine.stay ?? null },
        experience: { options: experiencesFor(placeKey(trip.destination)), ...summaries.experience, mine: mine.experience ?? null },
      });
    }),
  );

  router.put(
    '/votes/:scope',
    wrap(async (req, res) => {
      if (!SCOPES.includes(req.params.scope)) return res.status(404).json({ error: 'not_found' });
      const body = parse(optionSchema, req.body, res);
      if (!body) return;
      const trip = await loadTrip(req, res);
      if (!trip) return;
      if (!(await optionsFor(req, trip, req.params.scope)).includes(body.option_id)) return res.status(400).json({ error: 'invalid_option', message: 'That is not something you can vote for here.' });
      const { error } = await req.db
        .from('option_votes')
        .upsert({ trip_id: req.params.id, scope: req.params.scope, option_id: body.option_id, user_id: req.user.id, updated_at: new Date().toISOString() }, { onConflict: 'trip_id,scope,user_id' });
      if (error?.code === '42501') return res.status(403).json({ error: 'voting_closed', message: 'Voting on this is closed.' });
      if (error) return fail(res, error);
      res.json({ ok: true, option_id: body.option_id });
    }),
  );

  router.post(
    '/votes/:scope/lock',
    wrap(async (req, res) => {
      if (!SCOPES.includes(req.params.scope)) return res.status(404).json({ error: 'not_found' });
      const body = parse(optionSchema, req.body, res);
      if (!body) return;
      const trip = await loadTrip(req, res);
      if (!trip) return;
      if (!trip.is_organiser) return res.status(403).json({ error: 'organiser_only', message: 'Only the organiser can lock the winner.' });
      if (!(await optionsFor(req, trip, req.params.scope)).includes(body.option_id)) return res.status(400).json({ error: 'invalid_option' });
      const { error } = await req.db.from('vote_locks').insert({ trip_id: req.params.id, scope: req.params.scope, option_id: body.option_id, locked_by: req.user.id });
      if (error?.code === '23505') return res.status(409).json({ error: 'already_locked', message: 'A winner is already locked.' });
      if (error) return fail(res, error);
      res.status(201).json({ locked: body.option_id });
    }),
  );

  // ---------------------------------------------------------------- expenses and settle up (A18 / A19)
  async function ledger(req, res) {
    const m = await members(req);
    if (m.error) return void sendDbError(res, m.error);
    const exp = await req.db.from('expenses').select('id, description, amount_minor, category, payer_id, created_at').eq('trip_id', req.params.id).order('created_at', { ascending: false });
    if (exp.error) return void sendDbError(res, exp.error);
    let splits = [];
    if (exp.data.length) {
      const sp = await req.db.from('expense_splits').select('expense_id, user_id, share_minor').in('expense_id', exp.data.map((e) => e.id));
      if (sp.error) return void sendDbError(res, sp.error);
      splits = sp.data;
    }
    const st = await req.db.from('settlements').select('id, from_user, to_user, amount_minor, status').eq('trip_id', req.params.id);
    if (st.error) return void sendDbError(res, st.error);
    return { members: m.list, expenses: exp.data, splits, settlements: st.data };
  }
  const nameOf = (list, id) => list.find((x) => x.user_id === id)?.display_name ?? 'Someone';

  router.get(
    '/expenses',
    wrap(async (req, res) => {
      const l = await ledger(req, res);
      if (!l) return;
      const me = req.user.id;
      const total = l.expenses.reduce((a, e) => a + Number(e.amount_minor), 0);
      const myShare = l.splits.filter((s) => s.user_id === me).reduce((a, s) => a + Number(s.share_minor), 0);
      const byCategory = CATEGORIES.map((category) => ({ category, amount_minor: l.expenses.filter((e) => e.category === category).reduce((a, e) => a + Number(e.amount_minor), 0) })).filter((c) => c.amount_minor > 0);
      const net = balancesFrom({ members: l.members.map((x) => x.user_id), expenses: l.expenses, splits: l.splits, settlements: l.settlements });
      res.json({
        members: l.members,
        total_minor: total,
        my_share_minor: myShare,
        i_owe_minor: Math.max(0, -(net[me] ?? 0)),
        by_category: byCategory,
        expenses: l.expenses.map((e) => ({
          id: e.id, description: e.description, amount_minor: Number(e.amount_minor), category: e.category, payer_id: e.payer_id,
          payer_name: nameOf(l.members, e.payer_id), created_at: e.created_at, split_count: l.splits.filter((s) => s.expense_id === e.id).length,
        })),
      });
    }),
  );

  router.post(
    '/expenses',
    wrap(async (req, res) => {
      const body = parse(expenseSchema, req.body, res);
      if (!body) return;
      const m = await members(req);
      if (m.error) return sendDbError(res, m.error);
      const ids = new Set(m.list.map((x) => x.user_id));
      const payer = body.payer_id ?? req.user.id;
      const participants = [...new Set(body.participant_ids ?? m.list.map((x) => x.user_id))];
      if (!ids.has(payer) || participants.some((p) => !ids.has(p))) return res.status(400).json({ error: 'invalid_members', message: 'Everyone on an expense must be in this trip.' });
      const amount = rupeesToMinor(body.amount_rupees);
      const splits = splitEqual(amount, participants);
      const { data, error } = await req.db.rpc('add_expense', { p_trip: req.params.id, p_payer: payer, p_description: body.description, p_amount: amount, p_category: body.category, p_splits: splits });
      if (error) return fail(res, error);
      res.status(201).json({ id: data, amount_minor: amount, splits });
    }),
  );

  // "Where am I": how much of MY OWN budget is left on this trip. Only ever about the signed-in person: their private budget
  // (RLS lets a member read only their own row) minus their share of what the crew has spent. All integer paise.
  router.get(
    '/my-budget',
    wrap(async (req, res) => {
      const trip = await loadTrip(req, res); // 404 for anyone who is not on this trip
      if (!trip) return;
      const me = req.user.id;
      const [b, ex] = await Promise.all([
        req.db.from('member_budgets').select('amount_minor').eq('trip_id', req.params.id).eq('user_id', me).maybeSingle(),
        req.db.from('expenses').select('id, description, category, amount_minor, payer_id, created_at').eq('trip_id', req.params.id).order('created_at', { ascending: false }),
      ]);
      if (b.error) return sendDbError(res, b.error);
      if (ex.error) return sendDbError(res, ex.error);
      let mine = [];
      if (ex.data.length) {
        const sp = await req.db.from('expense_splits').select('expense_id, share_minor').eq('user_id', me).in('expense_id', ex.data.map((e) => e.id));
        if (sp.error) return sendDbError(res, sp.error);
        mine = sp.data;
      }
      const share = new Map(mine.map((s) => [s.expense_id, Number(s.share_minor)]));
      const rows = ex.data
        .filter((e) => share.has(e.id))
        .map((e) => ({ id: e.id, description: e.description, category: e.category, my_share_minor: share.get(e.id), paid_by_me: e.payer_id === me, created_at: e.created_at }));
      const spent = rows.reduce((a, r) => a + r.my_share_minor, 0);
      const budget = b.data ? Number(b.data.amount_minor) : null;
      const byCategory = CATEGORIES.map((category) => ({ category, amount_minor: rows.filter((r) => r.category === category).reduce((a, r) => a + r.my_share_minor, 0) })).filter((c) => c.amount_minor > 0);
      res.json({
        trip_name: trip.name,
        destination: trip.destination,
        budget_minor: budget,
        spent_minor: spent,
        left_minor: budget == null ? null : budget - spent,
        over_budget: budget != null && spent > budget,
        paid_by_me_minor: ex.data.filter((e) => e.payer_id === me).reduce((a, e) => a + Number(e.amount_minor), 0),
        expense_count: rows.length,
        by_category: byCategory,
        expenses: rows.slice(0, 6),
      });
    }),
  );

  router.get(
    '/settle',
    wrap(async (req, res) => {
      const l = await ledger(req, res);
      if (!l) return;
      const me = req.user.id;
      const net = balancesFrom({ members: l.members.map((x) => x.user_id), expenses: l.expenses, splits: l.splits, settlements: l.settlements });
      const payments = minimalPayments(net).map((p) => ({ ...p, from_name: nameOf(l.members, p.from), to_name: nameOf(l.members, p.to) }));
      res.json({
        me,
        owed_to_me_minor: payments.filter((p) => p.to === me).reduce((a, p) => a + p.amount_minor, 0),
        i_owe_minor: payments.filter((p) => p.from === me).reduce((a, p) => a + p.amount_minor, 0),
        payments,
        settled_up: payments.length === 0,
      });
    }),
  );

  router.post(
    '/settlements',
    wrap(async (req, res) => {
      const body = parse(settlementSchema, req.body, res);
      if (!body) return;
      if (body.from_user === body.to_user || ![body.from_user, body.to_user].includes(req.user.id)) {
        return res.status(400).json({ error: 'invalid_settlement', message: 'You can only record a payment you made or received.' });
      }
      const m = await members(req);
      if (m.error) return sendDbError(res, m.error);
      const ids = new Set(m.list.map((x) => x.user_id));
      if (!ids.has(body.from_user) || !ids.has(body.to_user)) return res.status(400).json({ error: 'invalid_members' });
      const { error } = await req.db.from('settlements').insert({ trip_id: req.params.id, from_user: body.from_user, to_user: body.to_user, amount_minor: body.amount_minor, created_by: req.user.id });
      if (error) return fail(res, error);
      res.status(201).json({ ok: true });
    }),
  );

  return router;
}
