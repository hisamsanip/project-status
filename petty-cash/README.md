# Tunai: petty cash requests by PFMSB

Upload receipts. Tunai fills in the **Petty Cash Request Form (PCRF)**, the requestor and the approver sign it in the app,
Finance issues the **PCV** (outside Tunai), and when the requestor uploads the PCV Tunai updates the Petty Cash Book (Excel),
files one PDF pack in SharePoint and tells Seha the balance. The requestor confirms the cash to close the request.

```
receipts ─▶ extract-voucher (Claude reads) ─▶ requestor checks ─▶ signs ─▶ pcrf (create_pcrf) ─▶ approver emailed via Resend
approver signs / rejects (decide_pcrf)  ──▶  Approved
            ... requestor gets the PCV from Finance, manually ...
PCV upload ─▶ pcv (post_pcv: RM matches total, no overspend) ─▶ pack PDF (PCRF + PCV + receipts)
            ├─▶ Power Automate: pack ▸ SharePoint, row ▸ PCV Log in the Excel book
            └─▶ Notion "Seha Inbox": amount, balance, low-balance flag
requestor: "I received the cash" ─▶ Closed ─▶ Seha told again
```

* `src/` React + Vite app. `src/lib` has the shared rules (money, RM250 per receipt, approver is not the requestor, statuses) with tests.
* `src/demo/` test mode: the same app with an in-memory backend. `npm run build:demo` makes one file, `demo.html`.
* `supabase/migration_001_petty_cash.sql`, then `migration_002_pcrf_signing.sql`, then `supabase/functions/*` (`extract-voucher`, `pcrf`, `pcv`).
* `docs/` go-live checklist, Power Automate flow, Seha's Notion inbox, and `docs/diagrams/` (process flow and status diagrams).

```
npm install
npm run test:unit      # money, request and PCV rules (uses the real Dec 2026 workbook figures)
npm run dev            # needs .env (see .env.example)
npm run build:demo     # test mode: sign in as staff@demo, then admin@demo to approve. Nothing is sent anywhere
```
