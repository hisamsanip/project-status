# Seha's inbox (Notion)

Tunai creates one Notion page per petty cash event in a database called **Seha Inbox**. Seha reads it, tells En Hisam and
marks it done. Tunai never reads from Notion, and it only needs permission to **add pages** to this one database.

## Create the database
Create a database **Seha Inbox** (a full page, private to En Hisam) with exactly these properties. Tunai matches them by name.

| Property | Type | Values |
|---|---|---|
| Task | Title | Filled by Tunai, e.g. `Petty cash claim 92200027: RM 86.40 (Nur Afiqah binti Ibrahim)` |
| Type | Select | `Claim`, `Top-up`, `Void` |
| Status | Select | `New`, `Done` |
| Amount (RM) | Number | |
| Balance (RM) | Number | Cash in hand **after** the event |
| Low balance | Checkbox | Ticked when cash in hand is below the alert level |
| Claimant | Text | |
| PCV Ref | Text | |
| Document | URL | SharePoint link to the filed voucher |

Select options are not created automatically. Add `Claim`, `Top-up`, `Void`, `New`, `Done` once, by hand.

## Connect Tunai
1. notion.so/profile/integrations → **New integration** (internal), name it *Tunai*. Capabilities: **Insert content** only.
2. Copy its secret into the Supabase secret `NOTION_TOKEN`. Never paste it into chat or a file.
3. Open **Seha Inbox** ▸ ••• ▸ **Connections** ▸ add *Tunai*.
4. The database id is the 32-character code in its URL, before `?v=`. Put it in `NOTION_SEHA_DATABASE_ID`.

## What each page contains
* Claim: claimant, approver, who entered it, purpose, and `Balance: RM 4,836.80 → RM 4,750.40 of RM 5,000.00 (95% left)`.
* Low balance: an extra line `⚠ Below the RM 1,000.00 alert level. Ask Finance for a top-up.` and the **Low balance** box ticked.
* Top-up and Void: who did it, the reason for a void, and the new balance.

## How Seha should use it (add to Seha's instructions)
> At the start of each working day, and whenever En Hisam asks about petty cash, open **Seha Inbox** and read every page with
> Status = New. Summarise them to En Hisam in Bahasa Malaysia: number of claims, total amount, the latest balance, and any page
> with **Low balance** ticked (recommend a top-up). Set Status = Done after reporting. Do not approve or change any amount.
> Log the task in the PFM Staff Agent Log as usual.

Seha is the one who tells En Hisam. Tunai only drops the facts in the inbox.
