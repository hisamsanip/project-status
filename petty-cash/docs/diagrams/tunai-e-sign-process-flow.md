# Tunai: e-sign process flow (PCRF)

**What it shows:** how the Petty Cash Request Form is signed inside Tunai, from the requestor's signature to the approver's
decision. It stops where the approval pack is printed and handed to Finance for the PCV (that part is in
[the full process flow](./tunai-claim-process-flow.md)).

![E-sign process flow](./tunai-e-sign-process-flow.png)

## How signing works
1. **One-time setup (Profile):** each person enters designation and department and draws a signature once. It is saved on their profile and reused for every request.
2. **Requestor signs by clicking Send:** Tunai applies the saved signature on the server (the page cannot supply one). Tunai checks the rules first
   (profile complete, approver is flagged as an Approver and is not the requestor, each receipt up to RM 250 with the receipt attached).
3. **Tunai locks the signature as a snapshot:** name, designation, signature image and date/time in UTC+08:00. The approver is emailed
   with a link and also sees the request under *Needs your action*. If the email fails, the request is still sent.
4. **Approver decides.** *Reject* needs a reason of at least 5 characters. The form is stamped REJECTED and kept, the requestor is
   emailed, and sends a new PCRF (a linked copy). *Approve* needs the approver's signature.
5. **Tunai checks the approver** (only the chosen approver, request still awaiting approval, profile complete), locks the approver
   snapshot, sets the status to **Approved** and emails the requestor. The signed PCRF can be downloaded as a PDF.

## Design decisions
* **PlantUML activity diagram with swimlanes**, chosen because the point is who does what and in which order. Lanes: Requestor,
  Tunai system, Approver. Same colour code as the other Tunai diagrams.
* **Blue** = manual step outside Tunai, **green** = signature or status recorded, **red** = problem path, **amber** diamonds = decisions.
* The "Fix the highlighted items" loop is the pre-send check. The reject branch ends in a new request, never in editing the old one.
* The image is about 1,700 px wide because of the three lanes. Use the `.svg` for a sharp full-width view.

## Assumptions
* Signatures are drawn images (not certificate-based digital signatures), recorded with the signer's name, designation and time.
  This matches the sample form and is not a legally certified e-signature.
* Signatures and the request form cannot be edited after they are given. Editing a profile later never changes a signed form.
* Every signing and decision is written to the audit log (database), and signer snapshots are insert-only.

## Files
`tunai-e-sign-process-flow.puml` (source), `.png`, `.svg`.
