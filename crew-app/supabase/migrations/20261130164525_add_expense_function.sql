-- Expenses (A18) reuse the existing public.expenses / expense_splits / settlements tables and their RLS (members
-- only). Members cannot insert into expense_splits directly (select-only grant), so an expense and its split are
-- written together by this function, atomically, after it checks the numbers add up. The split itself is computed
-- by the server in integer paise (server/lib/money.js); this function only verifies and stores it.
create function public.add_expense(p_trip uuid, p_payer uuid, p_description text, p_amount bigint,
                                   p_category text, p_splits jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_total bigint; v_bad int;
begin
  if not public.is_trip_member(p_trip) then
    raise exception 'not a member of this trip' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'amount must be positive' using errcode = '22023';
  end if;
  if jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'a split is required' using errcode = '22023';
  end if;
  select coalesce(sum((s->>'share_minor')::bigint), 0) into v_total from jsonb_array_elements(p_splits) s;
  if v_total <> p_amount then
    raise exception 'the shares must add up to the amount' using errcode = '22023';
  end if;
  select count(*) into v_bad from jsonb_array_elements(p_splits) s
   where (s->>'share_minor')::bigint < 0
      or not exists (select 1 from public.trip_members m where m.trip_id = p_trip and m.user_id = (s->>'user_id')::uuid);
  if v_bad > 0 then
    raise exception 'every share must be for a member of this trip' using errcode = '22023';
  end if;
  insert into public.expenses (trip_id, payer_id, description, amount_minor, category, created_by)
  values (p_trip, p_payer, p_description, p_amount, p_category, (select auth.uid()))
  returning id into v_id; -- the (trip, payer) foreign key rejects a payer who is not a member
  insert into public.expense_splits (expense_id, user_id, share_minor)
  select v_id, (s->>'user_id')::uuid, (s->>'share_minor')::bigint from jsonb_array_elements(p_splits) s;
  return v_id;
end $$;

revoke execute on function public.add_expense(uuid, uuid, text, bigint, text, jsonb) from public, anon;
grant execute on function public.add_expense(uuid, uuid, text, bigint, text, jsonb) to authenticated;
