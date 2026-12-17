-- Tunai (Petty Cash Claims) · migration 001
-- Never edit this file after it is applied. Add migration_002_*.sql instead.

create extension if not exists pgcrypto;

-- ───────────── helpers ─────────────
-- Names on forms: each word capitalised; bin/binti/a/l/a/p stay lowercase.
create or replace function public.format_person_name(p text) returns text
language sql immutable set search_path = public as $$
  select coalesce(string_agg(
    case when ord > 1 and lower(w) in ('bin','binti','bt','a/l','a/p','al','ap') then lower(w)
         else upper(left(w,1)) || lower(substr(w,2)) end, ' ' order by ord), '')
  from regexp_split_to_table(btrim(regexp_replace(coalesce(p,''), '\s+', ' ', 'g')), ' ') with ordinality as t(w, ord)
  where w <> '';
$$;

-- ───────────── people ─────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  role text not null default 'pending' check (role in ('pending','staff','finance','admin')),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none');
$$;

-- New sign-ups always start as 'pending'. An administrator approves them in Manage.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, public.format_person_name(coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1))), new.email, 'pending');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create policy profiles_self_or_manager_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('finance','admin'));
-- Only administrators change roles; nobody can change their own.
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.my_role() = 'admin' and id <> auth.uid()) with check (public.my_role() = 'admin' and id <> auth.uid());

-- ───────────── settings (single row) ─────────────
create table public.petty_cash_settings (
  id int primary key check (id = 1),
  float_amount numeric(12,2) not null default 5000 check (float_amount >= 0),
  low_balance numeric(12,2) not null default 1000 check (low_balance >= 0),
  updated_at timestamptz not null default now()
);
insert into public.petty_cash_settings (id) values (1);
alter table public.petty_cash_settings enable row level security;
create policy settings_read on public.petty_cash_settings for select to authenticated
  using (public.my_role() in ('staff','finance','admin'));
create policy settings_manager_update on public.petty_cash_settings for update to authenticated
  using (public.my_role() in ('finance','admin')) with check (public.my_role() in ('finance','admin'));

-- ───────────── the ledger ─────────────
-- One table for everything that moves cash: opening balance, top-ups (Debit) and claims (Credit).
-- Mirrors the sheet 'PCV Log' in PETTY CASH BOOK-Hisam.xlsx. Records are never deleted, only voided.
create table public.petty_cash_entries (
  id uuid primary key default gen_random_uuid(),
  entry_type text not null check (entry_type in ('claim','topup','opening')),
  entry_date date not null,
  pcv_ref text,
  payee text not null,                       -- claimant (claims) or description (top-ups)
  merchant text,
  receipt_no text,
  purpose text,
  approved_by text,
  amount numeric(12,2) not null check (amount > 0),
  status text not null default 'Posted' check (status in ('Posted','Voided')),
  sync_status text not null default 'pending' check (sync_status in ('pending','synced','failed')),
  sync_error text,
  document_path text,                        -- private storage object, bucket 'vouchers'
  document_link text,                        -- SharePoint link returned by the Power Automate flow
  excel_row_ref text,
  seha_notified_at timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  void_reason text,
  -- Rules from the Petty Cash Request Form PFMSB, enforced here as well as in the app:
  constraint claim_cap check (entry_type <> 'claim' or amount <= 250),
  constraint claim_needs_receipt check (entry_type <> 'claim' or document_path is not null),
  constraint claim_needs_pcv check (entry_type <> 'claim' or nullif(btrim(pcv_ref),'') is not null),
  constraint claim_needs_purpose check (entry_type <> 'claim' or nullif(btrim(purpose),'') is not null),
  constraint claimant_not_approver check (entry_type <> 'claim' or (nullif(btrim(approved_by),'') is not null and lower(btrim(approved_by)) <> lower(btrim(payee)))),
  constraint void_needs_reason check (status <> 'Voided' or (void_reason is not null and length(btrim(void_reason)) >= 5))
);
create unique index petty_cash_one_claim_per_pcv on public.petty_cash_entries (pcv_ref)
  where entry_type = 'claim' and status <> 'Voided';
create index petty_cash_entries_date_idx on public.petty_cash_entries (entry_date desc);
alter table public.petty_cash_entries enable row level security;

-- Staff see their own claims. Finance and administrators see everything.
-- Nobody writes to this table directly: only the server functions below (service role) do.
create policy entries_read on public.petty_cash_entries for select to authenticated
  using (public.my_role() in ('finance','admin')
         or (public.my_role() = 'staff' and entry_type = 'claim' and created_by = auth.uid()));

-- Name style on forms
create or replace function public.entries_before_write() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Petty cash records cannot be deleted. Void the entry with a reason instead.'; end if;
  if tg_op = 'INSERT' then
    if new.entry_type = 'claim' then
      new.payee := public.format_person_name(new.payee);
      new.approved_by := public.format_person_name(new.approved_by);
    end if;
    return new;
  end if;
  -- UPDATE: a posted entry is locked. Only sync fields and voiding may change.
  if (new.entry_type, new.entry_date, new.pcv_ref, new.payee, new.merchant, new.receipt_no, new.purpose, new.approved_by, new.amount, new.document_path, new.created_by, new.created_at)
     is distinct from
     (old.entry_type, old.entry_date, old.pcv_ref, old.payee, old.merchant, old.receipt_no, old.purpose, old.approved_by, old.amount, old.document_path, old.created_by, old.created_at) then
    raise exception 'A posted entry cannot be edited. Void it and enter a new one.';
  end if;
  if old.status = 'Voided' and (new.status <> 'Voided' or new.void_reason is distinct from old.void_reason) then
    raise exception 'A voided entry cannot be changed.';
  end if;
  return new;
end $$;
create trigger entries_guard before insert or update or delete on public.petty_cash_entries
  for each row execute function public.entries_before_write();

-- ───────────── audit trail ─────────────
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  table_name text not null,
  row_id text,
  action text not null,
  old_row jsonb,
  new_row jsonb
);
alter table public.audit_log enable row level security;
create policy audit_admin_read on public.audit_log for select to authenticated using (public.my_role() = 'admin');

create or replace function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare actor uuid := coalesce(auth.uid(), nullif(current_setting('app.actor', true), '')::uuid);
        rid text := coalesce((to_jsonb(new)->>'id'), (to_jsonb(old)->>'id'));
begin
  insert into public.audit_log (actor, table_name, row_id, action, old_row, new_row)
  values (actor, tg_table_name, rid, tg_op, case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger audit_entries after insert or update on public.petty_cash_entries for each row execute function public.audit_row();
create trigger audit_settings after update on public.petty_cash_settings for each row execute function public.audit_row();
create trigger audit_profiles after update on public.profiles for each row execute function public.audit_row();

-- ───────────── balance (whole book, for everyone who may sign in) ─────────────
create or replace function public.petty_cash_totals()
returns table (debit numeric, credit numeric, claim_count bigint)
language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount) filter (where entry_type <> 'claim'), 0),
         coalesce(sum(amount) filter (where entry_type = 'claim'), 0),
         count(*) filter (where entry_type = 'claim')
  from public.petty_cash_entries
  where status <> 'Voided' and public.my_role() in ('staff','finance','admin');
$$;

-- ───────────── server-side actions (called by the edge functions with the service role) ─────────────
-- Each runs in one transaction, locks the settings row so two people cannot overspend the same cash,
-- and records who did it in the audit log.
create or replace function public.post_claim(
  p_actor uuid, p_date date, p_pcv text, p_claimant text, p_merchant text, p_receipt text,
  p_purpose text, p_amount numeric, p_approved_by text, p_path text)
returns public.petty_cash_entries language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_entries; in_hand numeric;
begin
  perform set_config('app.actor', p_actor::text, true);
  if (select role from public.profiles where id = p_actor) not in ('staff','finance','admin') then
    raise exception 'This account is not approved to submit claims.'; end if;
  perform 1 from public.petty_cash_settings where id = 1 for update;
  select coalesce(sum(case when entry_type = 'claim' then -amount else amount end), 0) into in_hand
    from public.petty_cash_entries where status <> 'Voided';
  if p_amount > in_hand then raise exception 'The amount is more than the petty cash left (RM %). Ask Finance for a top-up.', to_char(in_hand, 'FM999,990.00'); end if;
  insert into public.petty_cash_entries (entry_type, entry_date, pcv_ref, payee, merchant, receipt_no, purpose, approved_by, amount, document_path, created_by)
  values ('claim', p_date, btrim(p_pcv), p_claimant, nullif(btrim(p_merchant),''), nullif(btrim(p_receipt),''), btrim(p_purpose), p_approved_by, p_amount, p_path, p_actor)
  returning * into r;
  return r;
exception when unique_violation then
  raise exception 'P.C.V. % is already recorded.', btrim(p_pcv);
end $$;

create or replace function public.add_topup(p_actor uuid, p_date date, p_ref text, p_amount numeric, p_note text)
returns public.petty_cash_entries language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_entries;
begin
  perform set_config('app.actor', p_actor::text, true);
  if (select role from public.profiles where id = p_actor) not in ('finance','admin') then
    raise exception 'Only Finance or an Administrator can record a top-up.'; end if;
  insert into public.petty_cash_entries (entry_type, entry_date, pcv_ref, payee, amount, created_by, sync_status)
  values ('topup', p_date, nullif(btrim(p_ref),''), coalesce(nullif(btrim(p_note),''), 'Petty Cash Replenishment'), p_amount, p_actor, 'pending')
  returning * into r;
  return r;
end $$;

create or replace function public.void_entry(p_actor uuid, p_id uuid, p_reason text)
returns public.petty_cash_entries language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_entries;
begin
  perform set_config('app.actor', p_actor::text, true);
  if (select role from public.profiles where id = p_actor) not in ('finance','admin') then
    raise exception 'Only Finance or an Administrator can void an entry.'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason (at least 5 characters).'; end if;
  update public.petty_cash_entries set status = 'Voided', voided_by = p_actor, voided_at = now(), void_reason = btrim(p_reason)
  where id = p_id and status <> 'Voided' returning * into r;
  if r.id is null then raise exception 'That entry is already voided or does not exist.'; end if;
  return r;
end $$;

-- Reject a sign-up: administrators only; fails safely if the person already owns records.
create or replace function public.reject_access_request(p_id uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if public.my_role() <> 'admin' then raise exception 'Only an Administrator can reject a request.'; end if;
  if (select role from public.profiles where id = p_id) <> 'pending' then raise exception 'Only pending requests can be rejected.'; end if;
  delete from auth.users where id = p_id;
end $$;

-- Lock the helpers down. Only the intended callers keep execute rights.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.audit_row() from public, anon, authenticated;
revoke execute on function public.entries_before_write() from public, anon, authenticated;
revoke execute on function public.post_claim(uuid,date,text,text,text,text,text,numeric,text,text) from public, anon, authenticated;
revoke execute on function public.add_topup(uuid,date,text,numeric,text) from public, anon, authenticated;
revoke execute on function public.void_entry(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.post_claim(uuid,date,text,text,text,text,text,numeric,text,text) to service_role;
grant execute on function public.add_topup(uuid,date,text,numeric,text) to service_role;
grant execute on function public.void_entry(uuid,uuid,text) to service_role;
revoke execute on function public.petty_cash_totals() from public, anon;
grant execute on function public.petty_cash_totals() to authenticated;
revoke execute on function public.reject_access_request(uuid) from public, anon;
grant execute on function public.reject_access_request(uuid) to authenticated;
revoke execute on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

-- Direct table writes are closed to the browser for the ledger.
revoke insert, update, delete on public.petty_cash_entries from anon, authenticated;
revoke insert, delete on public.profiles from anon, authenticated;
revoke all on public.audit_log from anon;
revoke insert, update, delete on public.audit_log from authenticated;

-- ───────────── private storage for vouchers ─────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vouchers', 'vouchers', false, 10485760, array['application/pdf','image/jpeg','image/png','image/heic','image/webp'])
on conflict (id) do nothing;
create policy vouchers_upload_own_folder on storage.objects for insert to authenticated
  with check (bucket_id = 'vouchers' and (storage.foldername(name))[1] = auth.uid()::text and public.my_role() in ('staff','finance','admin'));
create policy vouchers_read_own_or_manager on storage.objects for select to authenticated
  using (bucket_id = 'vouchers' and ((storage.foldername(name))[1] = auth.uid()::text or public.my_role() in ('finance','admin')));

-- ───────────── opening balance carried from the workbook ─────────────
-- PETTY CASH BOOK-Hisam.xlsx, sheet 'PCV Log': opening RM 284.50 (30-Nov-26), top-up RM 4,715.50 (10-Dec-26),
-- claim 92200026 RM 163.20 (14-Dec-26). Insert these after the first administrator exists:
--   see docs/GO-LIVE.md, step "Carry over the book".
