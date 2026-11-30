-- A member's shortlist of stay ideas (A15). stay_id is the id of an entry in the app's local stay list.
-- Same pattern as the other member-owned tables: you can only write your own rows, and only as a trip member.
create table public.stays_shortlist (
  trip_id    uuid not null,
  user_id    uuid not null,
  stay_id    text not null check (char_length(stay_id) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id, stay_id),
  foreign key (trip_id, user_id) references public.trip_members (trip_id, user_id) on delete cascade
);
create index on public.stays_shortlist (user_id);

alter table public.stays_shortlist enable row level security;

create policy shortlist_select on public.stays_shortlist for select to authenticated
  using (public.is_trip_member(trip_id));
create policy shortlist_insert on public.stays_shortlist for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_trip_member(trip_id));
create policy shortlist_delete on public.stays_shortlist for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.stays_shortlist from anon;
grant select, insert, delete on public.stays_shortlist to authenticated;
