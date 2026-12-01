// Lets the REAL Express app run against the REAL Postgres engine (PGlite) with the real migrations:
// HTTP request -> routes -> supabase-js-shaped client -> SQL functions + RLS, as the right role with the right JWT claims.
// Only Supabase Auth (token -> user) and the PostgREST transport are simulated. admin() throws on purpose, so any
// code path that needs the service-role key fails loudly here instead of working by accident.
import { actAs } from './pg.js';

const wrapJson = (inner) => `select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) as j from (${inner}) r`;
const asError = (e) => ({ data: null, error: { message: e.message, code: e.code } });
const SCALAR_FUNCTIONS = new Set(['crew_preferences', 'vote_summary', 'add_expense', 'crew_destination_ranking']);
const isJson =(v) => v !== null && typeof v === 'object';
// JS objects/arrays become jsonb parameters; everything else is passed through as is.
const bind = (v) => (isJson(v) ? JSON.stringify(v) : v);
const cast = (v, n) => (isJson(v) ? `$${n}::jsonb` : `$${n}`);

function client(db, userId, calls) {
  const act = actAs(db, userId);

  const rpc = async (fn, args = {}) => {
    const keys = Object.keys(args);
    calls?.push({ kind: 'rpc', fn, as: userId ? 'user' : 'anon' });
    const named = keys.map((k, i) => `${k} => ${cast(args[k], i + 1)}`).join(', ');
    try {
      const { rows } = await act.run(wrapJson(`select * from public.${fn}(${named})`), keys.map((k) => bind(args[k])));
      const j = rows[0].j;
      // supabase-js hands back a scalar/jsonb result directly (not wrapped in rows). Only functions known to return
      // a single value are unwrapped, so the table-returning functions keep their array-of-rows shape.
      return { data: SCALAR_FUNCTIONS.has(fn) ? j[0][fn] : j, error: null };
    } catch (e) {
      return asError(e);
    }
  };

  // Just enough of the query builder for the routes under test: select / insert / update / upsert / delete with
  // eq, neq, in, order, limit, single, maybeSingle, and select() after a write for the returned rows.
  const from = (table) => {
    const q = { cols: '*', where: [], params: [], order: '', mode: 'many', op: 'select', payload: null, onConflict: null, returning: null };
    const addWhere = (sql) => q.where.push(sql);
    const b = {
      select(cols = '*') { if (q.op === 'select') q.cols = cols; else q.returning = cols; return b; },
      insert(p) { q.op = 'insert'; q.payload = Array.isArray(p) ? p : [p]; return b; },
      update(p) { q.op = 'update'; q.payload = p; return b; },
      upsert(p, { onConflict } = {}) { q.op = 'upsert'; q.payload = Array.isArray(p) ? p : [p]; q.onConflict = onConflict; return b; },
      delete() { q.op = 'delete'; return b; },
      eq(k, v) { q.params.push(bind(v)); addWhere(`${k} = $${q.params.length}`); return b; },
      neq(k, v) { q.params.push(bind(v)); addWhere(`${k} <> $${q.params.length}`); return b; },
      in(k, list) {
        const marks = list.map((v) => { q.params.push(bind(v)); return `$${q.params.length}`; });
        addWhere(marks.length ? `${k} in (${marks.join(', ')})` : 'false');
        return b;
      },
      order(k, { ascending = true } = {}) { q.order = ` order by ${k} ${ascending ? 'asc' : 'desc'}`; return b; },
      limit() { return b; },
      single() { q.mode = 'single'; return b; },
      maybeSingle() { q.mode = 'maybe'; return b; },
      then(resolve, reject) {
        return (async () => {
          calls?.push({ kind: 'from', table, as: userId ? 'user' : 'anon', op: q.op });
          try {
            const where = q.where.length ? ` where ${q.where.join(' and ')}` : '';
            let inner;
            let params = q.params;
            if (q.op === 'select') {
              inner = `select ${q.cols} from public.${table}${where}${q.order}`;
            } else if (q.op === 'delete') {
              inner = `delete from public.${table}${where} returning ${q.returning ?? '*'}`;
            } else if (q.op === 'update') {
              const keys = Object.keys(q.payload);
              params = [...keys.map((k) => bind(q.payload[k])), ...q.params];
              const sets = keys.map((k, i) => `${k} = ${cast(q.payload[k], i + 1)}`).join(', ');
              const shifted = where.replace(/\$(\d+)/g, (_, n) => `$${Number(n) + keys.length}`);
              inner = `update public.${table} set ${sets}${shifted} returning ${q.returning ?? '*'}`;
            } else {
              const keys = [...new Set(q.payload.flatMap((r) => Object.keys(r)))];
              params = [];
              const rows = q.payload.map((r) => `(${keys.map((k) => { params.push(bind(r[k])); return cast(r[k], params.length); }).join(', ')})`);
              const conflict = q.op === 'upsert'
                ? ` on conflict (${q.onConflict}) do update set ${keys.filter((k) => !q.onConflict.split(',').includes(k)).map((k) => `${k} = excluded.${k}`).join(', ')}`
                : '';
              inner = `insert into public.${table} (${keys.join(', ')}) values ${rows.join(', ')}${conflict} returning ${q.returning ?? '*'}`;
            }
            // Writes run as a CTE so RLS applies to the statement itself; reads wrap the select.
            const sql = q.op === 'select' ? wrapJson(inner) : `with w as (${inner}) select coalesce(jsonb_agg(to_jsonb(w)), '[]'::jsonb) as j from w`;
            const { rows } = await act.run(sql, params);
            const data = rows[0].j;
            if (q.op !== 'select' && !q.returning) return { data: null, error: null };
            if (q.mode === 'single') return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
            if (q.mode === 'maybe') return { data: data[0] ?? null, error: null };
            return { data, error: null };
          } catch (e) {
            return asError(e);
          }
        })().then(resolve, reject);
      },
    };
    return b;
  };

  return { rpc, from };
}

/**
 * @param db     a PGlite database (see freshDb)
 * @param tokens Map of session token -> { id, email } (stands in for Supabase Auth)
 */
export function pgliteGateway(db, tokens) {
  const calls = [];
  const userOf = (jwt) => tokens.get(jwt)?.id ?? null;
  return {
    calls,
    anon: () => ({
      ...client(db, null, calls),
      auth: {
        getUser: async (jwt) => (tokens.has(jwt) ? { data: { user: tokens.get(jwt) }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } }),
        refreshSession: async () => ({ data: { session: null }, error: { message: 'no session' } }),
      },
    }),
    forUser: (jwt) => client(db, userOf(jwt), calls),
    admin: () => {
      calls.push({ kind: 'admin' });
      throw new Error('the service-role client must not be needed for invitations');
    },
  };
}
