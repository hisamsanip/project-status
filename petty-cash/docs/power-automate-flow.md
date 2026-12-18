# Power Automate flow: "Tunai – Post to Petty Cash Book"

Tunai sends four kinds of message to this flow. **file**: the approval pack, sent when the approver signs (filed only, no Excel row). **claim**: sent when the requestor uploads the PCV Finance issued. **topup** and **void**: recorded by an administrator. The flow files the packs in SharePoint and writes to the
`PCV Log` table (`tblPCV`) in **PETTY CASH BOOK-Hisam.xlsx**. The sheet `PCB Book (Auto)` then shows it with a running
balance. This replaces the "drop a file in Inbox + AI Builder" trigger in the workbook's *Flow Build Steps* sheet:
Tunai already read the documents, the requestor checked them and the approver signed, so AI Builder is not needed.

**Licence:** the trigger *When an HTTP request is received* is a premium connector. Ask IT to confirm you have it.
**Build it as:** an *Instant cloud flow*, owned by a person or service account that can edit the workbook.

## Trigger
**When an HTTP request is received** → *Who can trigger*: Anyone. Request body JSON schema:

```json
{ "type": "object", "properties": {
  "kind": {"type":"string"}, "entry_id": {"type":"string"}, "pcrf_no": {"type":"string"}, "date": {"type":"string"}, "pcv_ref": {"type":"string"},
  "payee": {"type":"string"}, "merchant": {"type":"string"}, "receipt_no": {"type":"string"}, "purpose": {"type":"string"},
  "amount": {"type":"number"}, "approved_by": {"type":"string"}, "uploaded_by": {"type":"string"},
  "month_folder": {"type":"string"}, "request_folder": {"type":"string"}, "file_name": {"type":"string"}, "file_url": {"type":"string"},
  "void_reason": {"type":"string"}, "review_note": {"type":"string"} } }
```
Copy the generated **HTTP POST URL** into the Supabase secret `FLOW_URL`. Settings ▸ **Concurrency control = On, degree 1**
(two writes to the workbook at once will fail).

## Step 0: check the key
1. **Condition**: `triggerOutputs()?['headers']?['x-flow-key']` **is equal to** your secret key (a long random string).
   Store it in a flow parameter or environment variable, and put the same value in the Supabase secret `FLOW_KEY`.
2. **If no** → *Response* 401, then *Terminate* (Cancelled). **If yes** → continue below.

## Step 1: Switch on `kind`

### Case `file` (approval pack, no Excel row)
Sent when the approver signs. Same folder as the claim below, so the whole request sits in one place.

| # | Action | Settings |
|---|---|---|
| 1 | **HTTP** (GET) | URI: `file_url`. A one-hour private link to the **approval pack**: signed PCRF + every receipt, one PDF. |
| 2 | **SharePoint – Create new folder** | Path `01-Administration/25_Petty Cash/` + `month_folder` (e.g. `2026-12`). May fail if it exists; fine. |
| 3 | **SharePoint – Create new folder** | Path `01-Administration/25_Petty Cash/` + `month_folder` + `/` + `request_folder` (e.g. `2026-12/PCRF-00002`). *Run after*: step 2 succeeded **or** failed. |
| 4 | **SharePoint – Create file** | That folder. *Run after*: step 3 succeeded **or** failed. File name: `file_name` (`PCRF-00002_1-approval-pack.pdf`). Content: **Body** of step 1. |
| 5 | **Response** 200 | `{"document_link": <Link to item from step 4>}` |

### Case `claim`
`review_note` carries the PCRF number, requestor, approver and who uploaded the PCV. `pcrf_no` is also sent on its own.

| # | Action | Settings |
|---|---|---|
| 1 | **HTTP** (GET) | URI: `file_url` from the trigger. This is a one-hour private link to the **final pack**: one PDF with the signed PCRF, the PCV and every receipt. |
| 2 | **SharePoint – Create new folder** | Site `https://prma.sharepoint.com/sites/FMD`, library *Internal Dept Shared Documents*, path `01-Administration/25_Petty Cash/` + `month_folder`. It may fail if the folder exists; that is fine. |
| 2b | **SharePoint – Create new folder** | Path `01-Administration/25_Petty Cash/` + `month_folder` + `/` + `request_folder`. *Run after*: step 2 successful **or** failed. |
| 3 | **SharePoint – Create file** | The request folder. *Configure run after*: tick *is successful* **and** *has failed* for step 2b. File name: `file_name` (looks like `PCRF-00002_2-final-pack_PCV-92200027.pdf`). File content: **Body** of step 1. |
| 4 | **Excel Online (Business) – Add a row into a table** | File `PETTY CASH BOOK-Hisam.xlsx`, table `tblPCV`. Mapping below. |
| 5 | **Response** 200 | `{"document_link": <Link to item from step 3>, "row_ref": <Entry No from step 4, if shown>}` |

Check the library name and folder with the folder picker; the path above is the folder holding the workbook today.

**Column mapping for step 4** (same as the workbook's guide; leave *Entry No, Month, Book Key* empty):

| tblPCV column | Value |
|---|---|
| Date | `div(sub(ticks(triggerBody()?['date']),ticks('1899-12-30')),864000000000)` |
| PCV Ref | `triggerBody()?['pcv_ref']` |
| Payee | `triggerBody()?['payee']` |
| Debit | *(empty)* |
| Credit | `triggerBody()?['amount']` |
| Status | `Approved` (typed). The PCRF was signed by the requestor and approved by a named approver. |
| Document Link | Link to item from step 3 |
| Uploaded By | `triggerBody()?['uploaded_by']` |
| Uploaded On | `div(sub(ticks(convertFromUtc(utcNow(),'Singapore Standard Time')),ticks('1899-12-30')),864000000000)` |
| Review Note | `triggerBody()?['review_note']` |

### Case `topup`
Only step 4, with **Debit** = `amount`, **Credit** empty, **Payee** = `payee`, **PCV Ref** = `pcv_ref`, **Status** = `Approved`,
**Document Link** empty. Then *Response* 200 `{}`.

### Case `void`
1. **Excel – Update a row**: table `tblPCV`, *Key Column* `PCV Ref`, *Key Value* `pcv_ref`; set **Status** = `Rejected`,
   **Review Note** = `review_note`. Rejected rows are left out of `PCB Book (Auto)`, so the balance there stays correct.
2. *Response* 200 `{}`.
3. If `pcv_ref` is empty (a top-up without a reference), the row cannot be found. Add a condition that sends you an email
   to fix the row by hand.

### Default
*Response* 400.

## What Tunai does with the answer
* HTTP 200: the entry is marked **synced** and `document_link` is stored.
* Any other answer: the claim stays **posted** (cash is already counted), the request shows **Try again** and Seha is still told.
  The requestor or an administrator can retry from the request page once the flow is fixed. A failed `file` is marked on the request too, with its own **Try again** link; approval is never held back.

## One-minute test
In Tunai (live), make a test request for RM 1.00 with one receipt, approver = someone else. Sign and approve it. At that moment the folder `25_Petty Cash/<yyyy-mm>/PCRF-0000x/` appears with `…_1-approval-pack.pdf` (open it: signed PCRF and the receipt). Upload any file named
`99999999_test.pdf` as the PCV (type RM 1.00 if it is not read). Expected within a minute: a row in `PCV Log` with Status **Approved**;
`…_2-final-pack_PCV-99999999.pdf` in the same folder (open it: signed PCRF, PCV, receipt); the same row in `PCB Book (Auto)`; a new page in Seha's
Notion inbox. Tap *I received RM 1.00*: a second Notion page (type Closed). Then as an administrator open the request and
choose **Void this request** (reason "test"): the row turns **Rejected**. Clean up the test file.
