-- The generated day-by-day plan (A10/A11/B07) is stored on the trip as jsonb. Members read it through the existing
-- trips_select policy (members only); only the organiser can write it through the existing trips_update policy.
-- No new policy or grant is needed: the table-level grants already cover new columns.
alter table public.trips add column plan jsonb;
