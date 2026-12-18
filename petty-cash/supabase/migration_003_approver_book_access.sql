-- Approvers (Heads of Department) can read the whole petty cash book, read-only.
-- They already see the balance (petty_cash_totals) and the requests sent to them; this lets them see every entry too.
-- Writing is unchanged: nobody writes to the book from the browser, and void / top-up stay with Finance and administrators.
-- Run after migration_002_pcrf_signing.sql.

create or replace function public.i_can_approve() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select can_approve and role in ('staff','finance','admin') from public.profiles where id = auth.uid()), false);
$$;
revoke execute on function public.i_can_approve() from public, anon;
grant execute on function public.i_can_approve() to authenticated;

drop policy entries_read on public.petty_cash_entries;
create policy entries_read on public.petty_cash_entries for select to authenticated
  using (public.my_role() in ('finance','admin')
         or public.i_can_approve()
         or (public.my_role() = 'staff' and entry_type = 'claim' and created_by = auth.uid()));
