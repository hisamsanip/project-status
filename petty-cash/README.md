# Tunai: petty cash claims by PFMSB

Upload a petty cash voucher. Tunai reads it, the uploader checks it, then it is filed in SharePoint, added to the
Petty Cash Book (Excel) and Seha is told, with the balance.

```
Team member ─▶ upload page ─▶ extract-voucher (Claude reads it) ─▶ uploader checks fields
                                              │
                                      submit-claim (Supabase)
            ┌───────────────┬─────────────────┴───────────────┐
   post_claim (database:    Power Automate flow:             Notion "Seha Inbox":
   RM250 cap, no self-      voucher ▸ SharePoint,            page with amount and
   approval, no overspend)  row ▸ PCV Log in the Excel book  balance, low-balance flag
```

* `src/` React + Vite app. `src/lib` holds the money and validation rules shared by the app and the tests.
* `src/demo/` test mode: the same app with an in-memory backend. `npm run build:demo` makes one file, `demo.html`.
* `supabase/migration_001_petty_cash.sql`, then `supabase/functions/*`.
* `docs/` Power Automate flow, Seha's Notion inbox, go-live checklist.

```
npm install
npm run test:unit      # balance + validation rules (uses the real Dec 2026 workbook figures)
npm run dev            # needs .env (see .env.example)
npm run build:demo     # test mode, nothing is sent anywhere
```
