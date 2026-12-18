-- Tunai · migration 002 · Petty Cash Request Form (PCRF) with in-app signing
-- Flow: requestor uploads receipts -> PCRF made and signed by requestor -> approver signs or rejects ->
-- (Finance issues the PCV outside Tunai) -> requestor uploads the PCV -> book updated -> cash acknowledged -> Closed.
-- Never edit this file after it is applied. Add migration_003_*.sql instead.

-- ───────────── people: designation, department, approver flag, saved signature ─────────────
alter table public.profiles
  add column designation text,
  add column department text,
  add column can_approve boolean not null default false,
  add column signature_png text check (signature_png is null or (signature_png like 'data:image/png;base64,%' and length(signature_png) < 300000));

-- Administrators manage everyone else's profile (role, approver flag, designation). Nobody changes their own role.
drop policy profiles_admin_update on public.profiles;
create policy profiles_admin_update on public.profiles for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');
create or replace function public.profiles_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and new.id = auth.uid() and (new.role is distinct from old.role) then
    raise exception 'You cannot change your own role.'; end if;
  if new.role is distinct from old.role and old.role = 'admin' and new.role <> 'admin'
     and not exists (select 1 from public.profiles where role = 'admin' and id <> old.id) then
    raise exception 'There must be at least one administrator.'; end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles for each row execute function public.profiles_guard();

-- Everyone edits their own designation, department and saved signature here (never role or approver flag).
create or replace function public.update_my_profile(p_designation text, p_department text, p_signature text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() not in ('staff','admin') then raise exception 'This account is not approved yet.'; end if;
  update public.profiles set
    designation = nullif(btrim(p_designation), ''),
    department = nullif(btrim(p_department), ''),
    signature_png = coalesce(p_signature, signature_png)
  where id = auth.uid();
end $$;

-- People who may be chosen as approver. Staff cannot read other profiles, so this is the only way to see the list.
create or replace function public.list_approvers()
returns table (id uuid, full_name text, designation text, department text)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name, p.designation, p.department
  from public.profiles p
  where p.can_approve and p.role in ('staff','admin') and public.my_role() in ('staff','admin')
  order by p.full_name;
$$;

-- ───────────── requests ─────────────
create sequence public.pcrf_seq;
create table public.petty_cash_requests (
  id uuid primary key default gen_random_uuid(),
  pcrf_no text not null unique default ('PCRF-' || lpad(nextval('public.pcrf_seq')::text, 5, '0')),
  request_date date not null default (now() at time zone 'Asia/Kuala_Lumpur')::date,
  requestor_id uuid not null references public.profiles(id),
  requestor_name text not null,
  requestor_designation text not null,
  requestor_department text not null,
  approver_id uuid not null references public.profiles(id),
  approver_name text not null,
  status text not null default 'Awaiting approval'
    check (status in ('Awaiting approval','Rejected','Approved','PCV received','Closed','Voided')),
  total numeric(12,2) not null check (total > 0),
  decided_at timestamptz,
  reject_reason text,
  pcv_ref text,
  pcv_date date,
  pcv_amount numeric(12,2),
  pcv_path text,
  pcv_posted_at timestamptz,
  ledger_entry_id uuid,
  cash_ack_at timestamptz,
  pack_path text,                          -- final pack: signed PCRF + PCV + receipts, made when the PCV is posted
  approval_pack_path text,                 -- approval pack: signed PCRF + receipts, made at approval for the requestor to print
  approval_pack_link text,                 -- where it was filed in SharePoint (Petty Cash folder)
  approval_pack_status text check (approval_pack_status in ('ok','failed')),
  supersedes_id uuid references public.petty_cash_requests(id),
  created_at timestamptz not null default now(),
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  void_reason text,
  seha_closed_notified_at timestamptz,
  constraint request_not_self_approved check (requestor_id <> approver_id),
  constraint reject_needs_reason check (status <> 'Rejected' or length(btrim(coalesce(reject_reason,''))) >= 5),
  constraint void_needs_reason check (status <> 'Voided' or length(btrim(coalesce(void_reason,''))) >= 5),
  constraint pcv_matches_total check (pcv_amount is null or pcv_amount = total)
);
create unique index request_one_resubmission on public.petty_cash_requests (supersedes_id) where supersedes_id is not null;
create unique index request_one_pcv_ref on public.petty_cash_requests (pcv_ref) where pcv_ref is not null and status <> 'Voided';
create index request_requestor_idx on public.petty_cash_requests (requestor_id, created_at desc);
create index request_approver_idx on public.petty_cash_requests (approver_id, status);
alter table public.petty_cash_requests enable row level security;
create policy requests_read on public.petty_cash_requests for select to authenticated
  using (requestor_id = auth.uid() or approver_id = auth.uid() or public.my_role() = 'admin');

create table public.petty_cash_request_lines (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.petty_cash_requests(id),
  line_no int not null check (line_no between 1 and 7),
  receipt_date date not null,
  receipt_no text not null check (length(btrim(receipt_no)) > 0),
  purpose text not null check (length(btrim(purpose)) > 0),
  amount numeric(12,2) not null check (amount > 0 and amount <= 250),    -- RM250 per transaction
  receipt_path text not null,
  unique (request_id, line_no)
);
alter table public.petty_cash_request_lines enable row level security;
create policy lines_read on public.petty_cash_request_lines for select to authenticated
  using (exists (select 1 from public.petty_cash_requests r where r.id = request_id));   -- request RLS applies

-- Signatures are snapshots: name, designation and image as they were when signed. Insert-only.
create table public.pcrf_signatures (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.petty_cash_requests(id),
  role text not null check (role in ('requestor','approver')),
  signer_id uuid not null references public.profiles(id),
  signer_name text not null,
  designation text not null,
  signature_png text not null check (signature_png like 'data:image/png;base64,%' and length(signature_png) < 300000),
  signed_at timestamptz not null default now(),
  unique (request_id, role)
);
alter table public.pcrf_signatures enable row level security;
create policy signatures_read on public.pcrf_signatures for select to authenticated
  using (exists (select 1 from public.petty_cash_requests r where r.id = request_id));

-- Lines and signatures can never change or be removed.
create or replace function public.immutable_row() returns trigger
language plpgsql set search_path = public as $$
begin raise exception 'This record is permanent and cannot be changed or deleted.'; end $$;
create trigger lines_immutable before update or delete on public.petty_cash_request_lines for each row execute function public.immutable_row();
create trigger signatures_immutable before update or delete on public.pcrf_signatures for each row execute function public.immutable_row();

-- Requests: no delete; the core fields are locked; status can only move forward along the flow.
create or replace function public.requests_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Requests cannot be deleted. Void the request with a reason instead.'; end if;
  if (new.pcrf_no, new.request_date, new.requestor_id, new.requestor_name, new.requestor_designation, new.requestor_department,
      new.approver_id, new.approver_name, new.total, new.supersedes_id, new.created_at)
     is distinct from
     (old.pcrf_no, old.request_date, old.requestor_id, old.requestor_name, old.requestor_designation, old.requestor_department,
      old.approver_id, old.approver_name, old.total, old.supersedes_id, old.created_at) then
    raise exception 'The request form cannot be edited. Reject or void it and make a new one.';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'Awaiting approval' and new.status in ('Approved','Rejected','Voided'))
    or (old.status = 'Approved'          and new.status in ('PCV received','Voided'))
    or (old.status = 'PCV received'      and new.status in ('Closed','Voided'))
    or (old.status = 'Closed'            and new.status = 'Voided')) then
    raise exception 'A % request cannot become %.', old.status, new.status;
  end if;
  if old.status = 'Voided' and (new.void_reason is distinct from old.void_reason or new.voided_at is distinct from old.voided_at) then
    raise exception 'A voided request cannot be changed.'; end if;
  return new;
end $$;
create trigger requests_guard before update or delete on public.petty_cash_requests for each row execute function public.requests_guard();
create trigger audit_requests after insert or update on public.petty_cash_requests for each row execute function public.audit_row();

revoke insert, update, delete on public.petty_cash_requests, public.petty_cash_request_lines, public.pcrf_signatures from anon, authenticated;
revoke update on public.profiles from anon;

-- ───────────── ledger: claims now come only from an approved request ─────────────
alter table public.petty_cash_entries add column request_id uuid references public.petty_cash_requests(id);
alter table public.petty_cash_requests add constraint request_ledger_fk foreign key (ledger_entry_id) references public.petty_cash_entries(id);
alter table public.petty_cash_entries drop constraint claim_cap;          -- the RM250 limit now applies to each receipt line
create unique index entries_one_per_request on public.petty_cash_entries (request_id) where request_id is not null and status <> 'Voided';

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
  if (new.entry_type, new.entry_date, new.pcv_ref, new.payee, new.merchant, new.receipt_no, new.purpose, new.approved_by, new.amount, new.document_path, new.request_id, new.created_by, new.created_at)
     is distinct from
     (old.entry_type, old.entry_date, old.pcv_ref, old.payee, old.merchant, old.receipt_no, old.purpose, old.approved_by, old.amount, old.document_path, old.request_id, old.created_by, old.created_at) then
    raise exception 'A posted entry cannot be edited. Void it and enter a new one.';
  end if;
  if old.status = 'Voided' and (new.status <> 'Voided' or new.void_reason is distinct from old.void_reason) then
    raise exception 'A voided entry cannot be changed.';
  end if;
  return new;
end $$;

drop function public.post_claim(uuid,date,text,text,text,text,text,numeric,text,text);

-- A claim that belongs to a request is voided together with the request (void_request), never alone.
create or replace function public.void_entry(p_actor uuid, p_id uuid, p_reason text)
returns public.petty_cash_entries language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_entries;
begin
  perform set_config('app.actor', p_actor::text, true);
  if (select role from public.profiles where id = p_actor) <> 'admin' then
    raise exception 'Only an Administrator can void an entry.'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason (at least 5 characters).'; end if;
  if exists (select 1 from public.petty_cash_entries where id = p_id and request_id is not null) then
    raise exception 'This entry belongs to a request. Void the request instead.'; end if;
  update public.petty_cash_entries set status = 'Voided', voided_by = p_actor, voided_at = now(), void_reason = btrim(p_reason)
  where id = p_id and status <> 'Voided' returning * into r;
  if r.id is null then raise exception 'That entry is already voided or does not exist.'; end if;
  return r;
end $$;

-- ───────────── server-side actions (service role only; each is one transaction) ─────────────
create or replace function public._need_person(p_id uuid, p_what text) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare p public.profiles;
begin
  select * into p from public.profiles where id = p_id;
  if p.id is null or p.role not in ('staff','admin') then raise exception 'This account is not approved to use Tunai.'; end if;
  if nullif(btrim(coalesce(p.designation,'')),'') is null or nullif(btrim(coalesce(p.department,'')),'') is null then
    raise exception '% must add their designation and department in Profile first.', p_what; end if;
  return p;
end $$;

create or replace function public.create_pcrf(p_actor uuid, p_approver uuid, p_lines jsonb, p_signature text, p_supersedes uuid default null)
returns public.petty_cash_requests language plpgsql security definer set search_path = public as $$
declare me public.profiles; ap public.profiles; r public.petty_cash_requests; l jsonb; n int := 0; tot numeric := 0;
begin
  perform set_config('app.actor', p_actor::text, true);
  me := public._need_person(p_actor, 'You');
  if p_approver = p_actor then raise exception 'You cannot approve your own request. Choose someone else.'; end if;
  select * into ap from public.profiles where id = p_approver;
  if ap.id is null or not ap.can_approve or ap.role not in ('staff','admin') then raise exception 'That person is not an approver.'; end if;
  if nullif(btrim(coalesce(ap.designation,'')),'') is null then raise exception 'The approver has not added their designation yet.'; end if;
  if p_signature is null or p_signature not like 'data:image/png;base64,%' then raise exception 'Sign the form before sending it.'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 7 then raise exception 'A request needs 1 to 7 receipts.'; end if;
  if p_supersedes is not null then
    if not exists (select 1 from public.petty_cash_requests where id = p_supersedes and requestor_id = p_actor and status = 'Rejected') then
      raise exception 'Only your own rejected request can be resent.'; end if;
    if exists (select 1 from public.petty_cash_requests where supersedes_id = p_supersedes) then
      raise exception 'This request was already resent.'; end if;
  end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    tot := tot + (l->>'amount')::numeric;
    if split_part(l->>'receipt_path', '/', 1) <> p_actor::text then raise exception 'Receipt file does not belong to you.'; end if;
  end loop;
  insert into public.petty_cash_requests (requestor_id, requestor_name, requestor_designation, requestor_department, approver_id, approver_name, total, supersedes_id)
  values (p_actor, public.format_person_name(me.full_name), btrim(me.designation), btrim(me.department), p_approver, public.format_person_name(ap.full_name), tot, p_supersedes)
  returning * into r;
  for l in select * from jsonb_array_elements(p_lines) loop
    n := n + 1;
    insert into public.petty_cash_request_lines (request_id, line_no, receipt_date, receipt_no, purpose, amount, receipt_path)
    values (r.id, n, (l->>'receipt_date')::date, btrim(l->>'receipt_no'), btrim(l->>'purpose'), (l->>'amount')::numeric, l->>'receipt_path');
  end loop;
  insert into public.pcrf_signatures (request_id, role, signer_id, signer_name, designation, signature_png)
  values (r.id, 'requestor', p_actor, r.requestor_name, r.requestor_designation, p_signature);
  return r;
end $$;

create or replace function public.decide_pcrf(p_actor uuid, p_id uuid, p_decision text, p_signature text, p_reason text)
returns public.petty_cash_requests language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_requests; ap public.profiles;
begin
  perform set_config('app.actor', p_actor::text, true);
  select * into r from public.petty_cash_requests where id = p_id for update;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.approver_id <> p_actor then raise exception 'Only the chosen approver can decide this request.'; end if;
  if r.status <> 'Awaiting approval' then raise exception 'This request is already %.', lower(r.status); end if;
  if p_decision = 'approve' then
    ap := public._need_person(p_actor, 'You');
    if p_signature is null or p_signature not like 'data:image/png;base64,%' then raise exception 'Sign the form to approve it.'; end if;
    insert into public.pcrf_signatures (request_id, role, signer_id, signer_name, designation, signature_png)
    values (r.id, 'approver', p_actor, public.format_person_name(ap.full_name), btrim(ap.designation), p_signature);
    update public.petty_cash_requests set status = 'Approved', decided_at = now() where id = r.id returning * into r;
  elsif p_decision = 'reject' then
    if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason (at least 5 characters).'; end if;
    update public.petty_cash_requests set status = 'Rejected', decided_at = now(), reject_reason = btrim(p_reason) where id = r.id returning * into r;
  else raise exception 'Decision must be approve or reject.'; end if;
  return r;
end $$;

-- The requestor uploads the PCV Finance issued. Posting it takes the money out of the book.
create or replace function public.post_pcv(p_actor uuid, p_id uuid, p_pcv_ref text, p_pcv_date date, p_pcv_amount numeric, p_pcv_path text)
returns public.petty_cash_requests language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_requests; e public.petty_cash_entries; in_hand numeric;
begin
  perform set_config('app.actor', p_actor::text, true);
  select * into r from public.petty_cash_requests where id = p_id for update;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.requestor_id <> p_actor then raise exception 'Only the requestor can upload the PCV.'; end if;
  if r.status <> 'Approved' then raise exception 'The PCV can only be added to an approved request (this one is %).', lower(r.status); end if;
  if nullif(btrim(coalesce(p_pcv_ref,'')),'') is null then raise exception 'Enter the P.C.V. number.'; end if;
  if p_pcv_date is null or p_pcv_date > (now() at time zone 'Asia/Kuala_Lumpur')::date then raise exception 'Check the voucher date.'; end if;
  if p_pcv_amount is distinct from r.total then raise exception 'The voucher amount (RM %) must match the approved total (RM %).', to_char(coalesce(p_pcv_amount,0),'FM999,990.00'), to_char(r.total,'FM999,990.00'); end if;
  if p_pcv_path is null or split_part(p_pcv_path, '/', 1) <> p_actor::text then raise exception 'Attach the voucher.'; end if;
  perform 1 from public.petty_cash_settings where id = 1 for update;
  select coalesce(sum(case when entry_type = 'claim' then -amount else amount end), 0) into in_hand from public.petty_cash_entries where status <> 'Voided';
  if r.total > in_hand then raise exception 'The petty cash left (RM %) is less than this request. Ask Finance for a top-up.', to_char(in_hand,'FM999,990.00'); end if;
  insert into public.petty_cash_entries (entry_type, entry_date, pcv_ref, payee, receipt_no, purpose, approved_by, amount, document_path, request_id, created_by)
  select 'claim', p_pcv_date, btrim(p_pcv_ref), r.requestor_name,
         string_agg(l.receipt_no, ', ' order by l.line_no), string_agg(l.purpose, '; ' order by l.line_no),
         r.approver_name, r.total, p_pcv_path, r.id, p_actor
  from public.petty_cash_request_lines l where l.request_id = r.id
  returning * into e;
  update public.petty_cash_requests set status = 'PCV received', pcv_ref = btrim(p_pcv_ref), pcv_date = p_pcv_date, pcv_amount = p_pcv_amount,
         pcv_path = p_pcv_path, pcv_posted_at = now(), ledger_entry_id = e.id where id = r.id returning * into r;
  return r;
exception when unique_violation then
  raise exception 'P.C.V. % is already recorded.', btrim(p_pcv_ref);
end $$;

create or replace function public.acknowledge_cash(p_actor uuid, p_id uuid)
returns public.petty_cash_requests language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_requests;
begin
  perform set_config('app.actor', p_actor::text, true);
  select * into r from public.petty_cash_requests where id = p_id for update;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.requestor_id <> p_actor then raise exception 'Only the requestor can confirm receiving the cash.'; end if;
  if r.status <> 'PCV received' then raise exception 'There is no cash to confirm on a % request.', lower(r.status); end if;
  update public.petty_cash_requests set status = 'Closed', cash_ack_at = now() where id = r.id returning * into r;
  return r;
end $$;

-- An Administrator can void a request that was entered wrongly; any claim in the book is voided with it.
create or replace function public.void_request(p_actor uuid, p_id uuid, p_reason text)
returns public.petty_cash_requests language plpgsql security definer set search_path = public as $$
declare r public.petty_cash_requests;
begin
  perform set_config('app.actor', p_actor::text, true);
  if (select role from public.profiles where id = p_actor) <> 'admin' then
    raise exception 'Only an Administrator can void a request.'; end if;
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'Give a reason (at least 5 characters).'; end if;
  select * into r from public.petty_cash_requests where id = p_id for update;
  if r.id is null then raise exception 'Request not found.'; end if;
  if r.status in ('Voided','Rejected') then raise exception 'A % request does not need voiding.', lower(r.status); end if;
  if r.ledger_entry_id is not null then
    update public.petty_cash_entries set status = 'Voided', voided_by = p_actor, voided_at = now(), void_reason = btrim(p_reason)
    where id = r.ledger_entry_id and status <> 'Voided';
  end if;
  update public.petty_cash_requests set status = 'Voided', voided_by = p_actor, voided_at = now(), void_reason = btrim(p_reason)
  where id = r.id returning * into r;
  return r;
end $$;

-- Only the intended callers keep execute rights.
revoke execute on function public.profiles_guard() from public, anon, authenticated;
revoke execute on function public.immutable_row() from public, anon, authenticated;
revoke execute on function public.requests_guard() from public, anon, authenticated;
revoke execute on function public._need_person(uuid,text) from public, anon, authenticated;
revoke execute on function public.create_pcrf(uuid,uuid,jsonb,text,uuid) from public, anon, authenticated;
revoke execute on function public.decide_pcrf(uuid,uuid,text,text,text) from public, anon, authenticated;
revoke execute on function public.post_pcv(uuid,uuid,text,date,numeric,text) from public, anon, authenticated;
revoke execute on function public.acknowledge_cash(uuid,uuid) from public, anon, authenticated;
revoke execute on function public.void_request(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public._need_person(uuid,text) to service_role;
grant execute on function public.create_pcrf(uuid,uuid,jsonb,text,uuid) to service_role;
grant execute on function public.decide_pcrf(uuid,uuid,text,text,text) to service_role;
grant execute on function public.post_pcv(uuid,uuid,text,date,numeric,text) to service_role;
grant execute on function public.acknowledge_cash(uuid,uuid) to service_role;
grant execute on function public.void_request(uuid,uuid,text) to service_role;
revoke execute on function public.update_my_profile(text,text,text) from public, anon;
grant execute on function public.update_my_profile(text,text,text) to authenticated;
revoke execute on function public.list_approvers() from public, anon;
grant execute on function public.list_approvers() to authenticated;

-- ───────────── storage: approver can open the receipts of requests sent to them ─────────────
create policy vouchers_read_as_approver on storage.objects for select to authenticated
  using (bucket_id = 'vouchers' and exists (
    select 1 from public.petty_cash_request_lines l join public.petty_cash_requests r on r.id = l.request_id
    where l.receipt_path = name and r.approver_id = auth.uid()));
