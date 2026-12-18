# Go-live checklist: Tunai petty cash

Do these in order. Nothing is sent anywhere until step 7. **Secrets are typed by you in each dashboard, never in chat or a file.**

| # | Step | Who | Done when |
|---|---|---|---|
| 1 | Supabase: pick or create the project, then run `migration_001_petty_cash.sql`, `migration_002_pcrf_signing.sql`, then `migration_003_approver_book_access.sql` (in that order) | You or Claude (connector) | `select count(*) from petty_cash_settings` returns 1 and `petty_cash_requests` exists |
| 2 | Auth ▸ URL Configuration: Site URL and Redirect URLs = the live web address | You | Sign-in link opens the live site |
| 3 | Secrets (Edge Functions ▸ Secrets): `ANTHROPIC_API_KEY`, `FLOW_URL`, `FLOW_KEY`, `NOTION_TOKEN`, `NOTION_SEHA_DATABASE_ID`. For emails (sent through **Resend**) also `RESEND_API_KEY`, `MAIL_FROM` (e.g. `Tunai <tunai@your-domain>`) and `APP_URL` (the live web address, no trailing slash) | You | The five are listed. Without the Resend three, nobody is emailed; approvers still see requests under **Approvals** |
| 3a | Resend: add your sending domain under Domains, add the DNS records Resend shows, wait for *Verified*, then create an API key (sending access) | You or IT | Domain shows Verified. Until then Resend only delivers to your own account address, so approvers would not get emails |
| 4 | Deploy `extract-voucher`, `pcrf` and `pcv` | Claude (connector) | All three show *Active* |
| 5 | Build the Power Automate flow (`docs/power-automate-flow.md`) | You or IT | Its one-minute test passes |
| 6 | Create Seha's Notion inbox (`docs/notion-seha-inbox.md`) and teach Seha | You + Claude | A test page appears |
| 7 | Deploy the website to Vercel with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` | Claude (connector) | Deployment READY |
| 8 | Make yourself the first administrator, then carry over the book (below) | You | Balance shows RM 4,836.80 |
| 9 | Approve your team in **Manage** (they sign up with *Request access*). For each person set designation and department. Tick **Approver** for the Heads of Department: **Hisam Sanip** and **Nor Anita**. Each person then draws their signature once in **Profile** (an approver must also have a designation, or requests cannot be sent to them) | You + team | A test request can be signed and approved |

## Who can do what
Finance does not use Tunai. They issue the PCV and release the cash outside the system, from the pack the requestor prints.

| | Staff | Approver (Heads of Department) | Administrator |
|---|---|---|---|
| Make a request, print the approval pack, upload the PCV, confirm cash received | Yes | Yes | Yes |
| Sign or reject requests sent to them | No | **Yes** (Approvals tab) | Only if ticked as Approver |
| Read the whole petty cash book | Own claims only | **Yes, read-only** | Yes |
| Void an entry or request, record a top-up, change settings | No | No | Yes |
| Manage people, roles and the Approver tick | No | No | Yes |

Roles are *pending*, *staff* and *admin*. Approver is a tick on top of staff or admin. Book access for approvers is migration 003: it lets people ticked as Approver read every entry. It adds no way to change the book.

## SharePoint: the Petty Cash folder
Every document goes to one place, `…/25_Petty Cash/<yyyy-mm>/<PCRF no>/`, for example `25_Petty Cash/2026-12/PCRF-00002/`:

| File | Made when | Contains |
|---|---|---|
| `PCRF-00002_1-approval-pack.pdf` | The approver signs | Signed PCRF + every receipt. The requestor prints this for Finance. |
| `PCRF-00002_2-final-pack_PCV-92200027.pdf` | The PCV is uploaded | Signed PCRF + the PCV + every receipt |

The month is the month of the request, so both files of one request always sit together. The Excel book (`PETTY CASH BOOK-Hisam.xlsx`) stays where it is today. If SharePoint is down when a request is approved, the approval stands, the pack can still be downloaded, and the request shows **Try again** until it is filed.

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

The carried-over claim has no request behind it (it was paid before Tunai). New claims only ever come from an approved request.

## How a request moves (what to expect on the first real one)
1. Requestor uploads receipts → Tunai fills the form → requestor clicks **Send** (Tunai signs with the signature saved once in Profile) → approver is emailed (and sees it under **Approvals**, with a count on the tab).
2. Approver clicks **Approve and sign** (same saved signature, no drawing), or rejects with a reason. A rejected form is kept; the requestor sends a new copy.
3. At approval Tunai makes the **approval pack** (signed PCRF + receipts, one PDF) and files it in SharePoint. The requestor downloads and prints it, and gives it to Finance to get the PCV. Finance is not in Tunai.
4. Requestor opens the approved request (Home ▸ *Needs your action*, or the link in the approval email) and uses the card **Upload the P.C.V. from Finance**. The amount must equal the approved total. Tunai then: takes the money out of the book, makes **one PDF**
   (signed PCRF + PCV + receipts), files it in the same SharePoint folder, adds the row to the Excel book and tells Seha the balance.
5. Cash is released. The requestor taps *I received RM x*. The request is **Closed** and Seha gets a second note.

## Known limits
* The reading step can misread a poor photo, so the person always checks every field.
* One receipt per file. A file with several receipts is read as the first one. A form holds up to 7 receipts.
* The PCV reading was tuned from one sample (PC No, top Date as dd-mm-yyyy, TOTAL PAYMENT, Pay to). It has not been run on a real file yet, so check the first few. It warns if *Pay to* is not the requestor. The person can always retype the fields.
* The PCV's own *Received by* box is replaced by the **I received RM x** tap in Tunai.
* Voiding a top-up that has no reference cannot find its Excel row. The flow emails an administrator to fix it by hand.
* Staff who forget their password: an administrator re-invites them from the Supabase dashboard. A branded reset page can be added later.
* iPhone photos are shrunk to JPEG in the browser. If one cannot be shrunk it is sent as it is and shows in the pack as a note page, with the file kept in Tunai.
* If the Excel/SharePoint step fails, the PCV stays posted (the cash is already counted). The request shows a **Try again** link for the requestor and administrators.
* Signatures are recorded with name, designation and time, and never change afterwards, even if the person later edits their profile.
* Nothing has been deployed yet. Steps 1 to 7 are still to do.
