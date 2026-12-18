# Tunai: petty cash requests by PFMSB

Upload receipts. Tunai fills in the **Petty Cash Request Form (PCRF)**, the requestor and the approver sign it in the app (each draws a signature once in Profile; **Send** and **Approve** then sign automatically),
Tunai then makes an **approval pack** (signed PCRF + receipts, one PDF) for the requestor to print and give to Finance. Finance does not use Tunai:
they issue the **PCV** and the cash outside it. When the requestor uploads the PCV, Tunai updates the Petty Cash Book (Excel), files the final pack
and tells Seha the balance. Every document is filed in the SharePoint Petty Cash folder. The requestor confirms the cash to close the request.

```
receipts ─▶ extract-voucher (Claude reads) ─▶ requestor checks ─▶ signs ─▶ pcrf (create_pcrf) ─▶ approver emailed via Resend
approver signs / rejects (decide_pcrf)  ──▶  Approved ─▶ approval pack PDF (PCRF + receipts) ─▶ SharePoint + download to print
            ... requestor gives the printed pack to Finance and gets the PCV, manually ...
PCV upload ─▶ pcv (post_pcv: RM matches total, no overspend) ─▶ final pack PDF (PCRF + PCV + receipts)
            ├─▶ Power Automate: final pack ▸ SharePoint (same folder), row ▸ PCV Log in the Excel book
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
