# Go-live checklist: Tunai petty cash

Do these in order. Nothing is sent anywhere until step 7. **Secrets are typed by you in each dashboard, never in chat or a file.**

| # | Step | Who | Done when |
|---|---|---|---|
| 1 | Supabase: pick or create the project, then run `supabase/migration_001_petty_cash.sql` | You or Claude (connector) | `select count(*) from petty_cash_settings` returns 1 |
| 2 | Auth ▸ URL Configuration: Site URL and Redirect URLs = the live web address | You | Sign-in link opens the live site |
| 3 | Secrets (Edge Functions ▸ Secrets): `ANTHROPIC_API_KEY`, `FLOW_URL`, `FLOW_KEY`, `NOTION_TOKEN`, `NOTION_SEHA_DATABASE_ID` | You | All five listed |
| 4 | Deploy `extract-voucher` and `submit-claim` | Claude (connector) | Both show *Active* |
| 5 | Build the Power Automate flow (`docs/power-automate-flow.md`) | You or IT | Its one-minute test passes |
| 6 | Create Seha's Notion inbox (`docs/notion-seha-inbox.md`) and teach Seha | You + Claude | A test page appears |
| 7 | Deploy the website to Vercel with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` | Claude (connector) | Deployment READY |
| 8 | Make yourself the first administrator, then carry over the book (below) | You | Balance shows RM 4,836.80 |
| 9 | Approve your team in **Manage** (they sign up with *Request access*) | You | They can open *New claim* |

## Step 8: first administrator and carry-over
Sign up in the live app first, then run in the Supabase SQL editor (replace the email):
```sql
update public.profiles set role = 'admin' where email = 'YOUR-EMAIL-HERE';
-- Carry over PETTY CASH BOOK-Hisam.xlsx, sheet 'PCV Log'. Run once. These rows are already in the workbook,
-- so they are marked synced and are NOT sent to Excel again.
with a as (select id from public.profiles where role = 'admin' order by created_at limit 1)
insert into public.petty_cash_entries (entry_type, entry_date, pcv_ref, payee, purpose, approved_by, amount, document_path, created_by, sync_status)
select * from (
  select 'opening', date '2026-11-30', null, 'Petty Cash Balance As of November 2026', null, null, 284.50::numeric, null, (select id from a), 'synced' union all
  select 'topup',   date '2026-12-10', 'MYIT2612078146742', 'Petty Cash Disbursement - Hisam Sanip', null, null, 4715.50::numeric, null, (select id from a), 'synced' union all
  select 'claim',   date '2026-12-14', '92200026', 'Hastika binti Sulaiman', 'Carried over from the old book', 'Hisam Sanip', 163.20::numeric, 'legacy:no-scan', (select id from a), 'synced'
) t;
```
Expected balance afterwards: **RM 4,836.80** of RM 5,000.00, the same as the workbook.

## Known limits
* The reading step can misread a poor photo, so the uploader always checks every field.
* One voucher per file. A file with several receipts is read as the first one.
* Voiding a top-up that has no reference cannot find its Excel row. The flow emails Finance to fix it by hand.
* Staff who forget their password: an administrator re-invites them from the Supabase dashboard. A branded reset page can be added later.
* HEIC photos from iPhones are sent as JPEG to the reader. If one fails, set the iPhone camera to *Most Compatible*.
