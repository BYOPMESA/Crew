-- Destination ranking for the organiser, computed in the database so the crew's interests never leave it.
-- Preferences rows are private (RLS: own row only). This function returns ONLY place ids and ranks (equal fit shares a rank),
-- plus a yes/no for whether anyone saved interests, never the interests, who picked them, counts, must-visit text or budgets, and only to the trip's organiser.
-- Generated from server/data/destinations.js (a test checks the table matches the catalogue). Reduced exposure, not an
-- inference guarantee: the rank order still reflects the crew's interests.
create table public.destination_coverage (
  id text primary key,
  interests text[] not null
);
alter table public.destination_coverage enable row level security;
create policy destination_coverage_read on public.destination_coverage for select to authenticated using (true);
insert into public.destination_coverage (id, interests) values
  ('goa', '{"Beaches","History","Nightlife","Seafood","Shopping","Water sports"}'),
  ('gokarna', '{"Beaches","Cafes","History","Treks","Water sports"}'),
  ('manali', '{"Cafes","History","Shopping","Treks","Water sports"}'),
  ('rishikesh', '{"Cafes","History","Water sports"}'),
  ('hampi', '{"Cafes","History"}'),
  ('havelock', '{"Beaches","Seafood","Water sports"}'),
  ('pondicherry', '{"Beaches","Cafes","History","Seafood","Water sports"}'),
  ('udaipur', '{"History","Shopping"}'),
  ('jaipur', '{"History","Shopping"}'),
  ('munnar', '{"History","Treks"}');

create function public.crew_destination_ranking(p_trip uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_trip_organiser(p_trip) then
    raise exception 'only the organiser can see destination picks' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'saved', exists (select 1 from public.preferences p where p.trip_id = p_trip and cardinality(p.interests) > 0),
    'places', coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'rank', rnk) order by rnk, id)
    from (
      select c.id, rank() over (order by count(distinct i) desc) as rnk
      from public.destination_coverage c
      left join lateral (
        select distinct unnest(p.interests) as i from public.preferences p where p.trip_id = p_trip
      ) w on w.i = any (c.interests)
      group by c.id
      having count(distinct i) > 0
    ) t
  ), '[]'::jsonb));
end $$;

revoke execute on function public.crew_destination_ranking(uuid) from public, anon;
grant execute on function public.crew_destination_ranking(uuid) to authenticated;

-- Hardening: read-only reference data for signed-in users, nothing for anonymous visitors.
revoke all on public.destination_coverage from anon;
revoke insert, update, delete, truncate on public.destination_coverage from authenticated;
