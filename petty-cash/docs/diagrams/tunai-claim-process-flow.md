# Tunai – petty cash process flow (revised)

**The process:** the user uploads receipts. Tunai creates the **Petty Cash Request Form (PCRF)**, which is circulated for
signature and approval. After approval the user takes it to Finance to get the **Petty Cash Voucher (PCV)**. That part is
manual. The user then uploads the PCV, and Tunai updates the Petty Cash Book and tells Seha the balance. The cash is released
and the user acknowledges receiving it, which closes the request.

Finance is not a lane in the diagram. Its two steps (issue the PCV, release the cash) appear as blue **manual steps** done
by the user outside Tunai.

![Revised process flow](./tunai-claim-process-flow.png)

## Status of one request
![PCRF status](./tunai-pcrf-status.png)

`Awaiting approval` → `Approved` → `PCV received` → `Closed`. A rejected PCRF goes back to the requestor and returns to
`Awaiting approval`. **Sync pending** is a flag, not a status: it means the book was not updated and an administrator retries.

## New team member access (unchanged)
![Access request](./tunai-access-request.png)

## Design decisions
* **PlantUML activity diagram with swimlanes** (who does what, in order). Lanes: Team member, Tunai system, Approver,
  Excel book + Seha. Top to bottom, about 1,260 px wide. Use the `.svg` for a sharp full-width view.
* **Blue** = manual step outside Tunai, **green** = status reached, **red** = problem path, **amber** diamonds = decisions.
* Three loops: fix the form rules, approver rejects, and the PCV does not match the PCRF.
* The book is updated when the PCV is uploaded, **before** the cash is released. Seha sees the balance at that point.

## Assumptions to confirm
1. **Tunai circulates the PCRF** for signature (requestor first, then approver) and records the approval. Whether people
   sign by e-signature, as in the sample form, or print and sign is not decided.
2. **Matching:** the PCV amount must equal the PCRF total. A mismatch asks the user to upload the right PCV.
3. **Seha** gets one inbox page when the book is updated (amount and balance, low-balance flag) and the same page is
   marked *Closed* when the user acknowledges the cash.
4. If the book update fails, an **administrator** retries (Finance is outside the system).
5. The approver cannot be the requestor, and each receipt line is at most RM 250, as the form's notes say.

## Not yet changed
The Tunai app, database and flow documents in this repository follow the **previous** process (upload a voucher, then post
straight to the book). They need to be revised to match this flow. A PCRF has several receipt lines (the sample has two of
RM 120.00, total RM 240.00), so one request becomes several lines, not one claim.

## Files
`.puml` sources and `.svg` vector versions sit beside each image. The earlier "Finance actions" diagram was removed
because Finance is out of scope. It is still in the git history.
