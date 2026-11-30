-- Crew voting (A17/B08). The existing public.votes table is the whole-plan yes/change vote tied to a plans row
-- and is immutable; it is left untouched. This is a separate, simpler vote on the local lists (plan, stays,
-- experiences): ONE vote per member per kind of thing, and a member may change it (it replaces, never adds).
--   * Members can read only their OWN choice (option_votes_select); everyone sees counts through vote_summary().
--   * Once the organiser locks a winner, nobody can vote or change a vote for that kind.
create table public.option_votes (
  trip_id    uuid not null,
  scope      text not null check (scope in ('plan', 'stay', 'experience')),
  option_id  text not null check (char_length(option_id) between 1 and 80),
  user_id    uuid not null,
  updated_at timestamptz not null default now(),
  primary key (trip_id, scope, user_id),
  foreign key (trip_id, user_id) references public.trip_members (trip_id, user_id) on delete cascade,
  check (scope <> 'plan' or option_id in ('yes', 'change'))
);
create index on public.option_votes (user_id);

create table public.vote_locks (
  trip_id   uuid not null references public.trips (id) on delete cascade,
  scope     text not null check (scope in ('plan', 'stay', 'experience')),
  option_id text not null check (char_length(option_id) between 1 and 80),
  locked_by uuid not null references public.profiles (id),
  locked_at timestamptz not null default now(),
  primary key (trip_id, scope)
);
create index on public.vote_locks (locked_by);

alter table public.option_votes enable row level security;
alter table public.vote_locks   enable row level security;

create policy option_votes_select on public.option_votes for select to authenticated
  using (user_id = (select auth.uid()));
create policy option_votes_insert on public.option_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_trip_member(trip_id)
              and not exists (select 1 from public.vote_locks l where l.trip_id = option_votes.trip_id and l.scope = option_votes.scope));
create policy option_votes_update on public.option_votes for update to authenticated
  using (user_id = (select auth.uid())
         and not exists (select 1 from public.vote_locks l where l.trip_id = option_votes.trip_id and l.scope = option_votes.scope))
  with check (user_id = (select auth.uid()));

create policy vote_locks_select on public.vote_locks for select to authenticated
  using (public.is_trip_member(trip_id));
create policy vote_locks_insert on public.vote_locks for insert to authenticated
  with check (public.is_trip_organiser(trip_id) and locked_by = (select auth.uid()));

revoke all on public.option_votes, public.vote_locks from anon;
grant select, insert, update on public.option_votes to authenticated;
grant select, insert         on public.vote_locks   to authenticated; -- a lock is final: no update or delete

-- Counts and who has voted (not what they chose) for a trip you belong to.
create function public.vote_summary(p_trip uuid, p_scope text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_trip_member(p_trip) then
    raise exception 'not a member of this trip' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'tallies', coalesce((select jsonb_object_agg(option_id, c) from (
                 select option_id, count(*) as c from public.option_votes
                  where trip_id = p_trip and scope = p_scope group by option_id) t), '{}'::jsonb),
    'voters',  coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'display_name', pr.display_name,
                    'voted', exists (select 1 from public.option_votes v
                                      where v.trip_id = p_trip and v.scope = p_scope and v.user_id = m.user_id)) order by m.joined_at)
                 from public.trip_members m join public.profiles pr on pr.id = m.user_id
                where m.trip_id = p_trip), '[]'::jsonb),
    'locked',  (select option_id from public.vote_locks where trip_id = p_trip and scope = p_scope));
end $$;

revoke execute on function public.vote_summary(uuid, text) from public, anon;
grant execute on function public.vote_summary(uuid, text) to authenticated;
