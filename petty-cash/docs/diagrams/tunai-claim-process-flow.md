# Tunai – petty cash process flow (revised)

**The process:** the user uploads receipts. Tunai creates the **Petty Cash Request Form (PCRF)**, which is circulated for
signature and approval. After approval Tunai makes an **approval pack** (signed PCRF + receipts, one PDF) and files it in the SharePoint Petty Cash folder. The user prints it and takes it to Finance to get the **Petty Cash Voucher (PCV)**. That part is
manual. The user then uploads the PCV, and Tunai updates the Petty Cash Book and tells Seha the balance. The cash is released
and the user acknowledges receiving it, which closes the request.

Finance is not a lane in the diagram. Its two steps (issue the PCV, release the cash) appear as blue **manual steps** done
by the user outside Tunai.

![Revised process flow](./tunai-claim-process-flow.png)

## Status of one request
![PCRF status](./tunai-pcrf-status.png)

`Awaiting approval` → `Approved` → `PCV received` → `Closed`. A **rejected** PCRF is final and kept for the record; the
requestor sends a new PCRF made from a copy of it (linked to the old one). An administrator can **void** a request at
any step before it is rejected, with a reason; a posted PCV is then voided in the book too. **Sync pending** is a flag, not a
status: it means the Excel/SharePoint step failed and can be retried.

## New team member access (unchanged)
![Access request](./tunai-access-request.png)

## Design decisions
* **PlantUML activity diagram with swimlanes** (who does what, in order). Lanes: Team member, Tunai system, Approver,
  Excel book + Seha. Top to bottom, about 1,260 px wide. Use the `.svg` for a sharp full-width view.
* **Blue** = manual step outside Tunai, **green** = status reached, **red** = problem path, **amber** diamonds = decisions.
* Three loops: fix the form rules, approver rejects, and the PCV does not match the PCRF.
* The book is updated when the PCV is uploaded, **before** the cash is released. Seha sees the balance at that point.

## Decisions (built in Tunai)
1. **Tunai handles the signing.** Each person saves a signature, designation and department once. The requestor signs when sending;
   the approver is emailed and signs or rejects in the app. Signatures are stored as snapshots and the PDF is made on the server.
2. **Matching:** the PCV amount must equal the PCRF total, otherwise the PCV is refused and the user uploads the right one.
3. **Seha** gets one inbox page when the PCV is posted (amount, balance, low-balance flag) and a second one when the request is Closed.
4. If the Excel/SharePoint step fails, the PCV stays posted and the requestor or an administrator retries.
5. The approver cannot be the requestor, and each receipt is at most RM 250, as the form's notes say. A form holds 7 receipts.
6. The book goes down when the PCV is posted, before the cash is released.

## Still to confirm
* A sample of the Finance PCV, to tune its reading.
* The PFMSB logo file for the PDF header (text is used for now).
* Whether Heads of Department who approve are all set up as **Approver** in Manage.

## Files
`.puml` sources and `.svg` vector versions sit beside each image. The earlier "Finance actions" diagram was removed
because Finance is out of scope. It is still in the git history.
