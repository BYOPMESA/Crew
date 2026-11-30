-- Destination picks (A08) rank destinations from the crew's saved interests and vibe. Preferences are private
-- per person (RLS: you see only your own row), so the ranking cannot read them directly. This function returns
-- ONLY aggregate counts for a trip you are a member of: how many people picked each interest / vibe. It never
-- returns whose answers they are. Like crew_budget, it shows nothing while the only submission is someone else's.
create function public.crew_preferences(p_trip uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare n int; mine boolean;
begin
  if not public.is_trip_member(p_trip) then
    raise exception 'not a member of this trip' using errcode = '42501';
  end if;
  select count(*), coalesce(bool_or(user_id = (select auth.uid())), false)
    into n, mine from public.preferences where trip_id = p_trip;
  if n = 0 or (n = 1 and not mine) then
    return jsonb_build_object('submitted', n, 'interests', '{}'::jsonb, 'vibes', '{}'::jsonb);
  end if;
  return jsonb_build_object(
    'submitted', n,
    'interests', coalesce((select jsonb_object_agg(i, c) from (
                  select u.i, count(*) as c from public.preferences p, unnest(p.interests) as u(i)
                   where p.trip_id = p_trip group by u.i) s), '{}'::jsonb),
    'vibes',     coalesce((select jsonb_object_agg(vibe, c) from (
                  select p.vibe, count(*) as c from public.preferences p
                   where p.trip_id = p_trip and p.vibe is not null group by p.vibe) v), '{}'::jsonb));
end $$;

revoke execute on function public.crew_preferences(uuid) from public, anon;
grant execute on function public.crew_preferences(uuid) to authenticated;
