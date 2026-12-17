# Power Automate flow: "Tunai – Post to Petty Cash Book"

Tunai sends each claim, top-up and void to this flow. The flow files the voucher in SharePoint and writes to the
`PCV Log` table (`tblPCV`) in **PETTY CASH BOOK-Hisam.xlsx**. The sheet `PCB Book (Auto)` then shows it with a running
balance. This replaces the "drop a file in Inbox + AI Builder" trigger in the workbook's *Flow Build Steps* sheet:
Tunai already read the voucher and the uploader already checked it, so AI Builder is not needed.

**Licence:** the trigger *When an HTTP request is received* is a premium connector. Ask IT to confirm you have it.
**Build it as:** an *Instant cloud flow*, owned by a person or service account that can edit the workbook.

## Trigger
**When an HTTP request is received** → *Who can trigger*: Anyone. Request body JSON schema:

```json
{ "type": "object", "properties": {
  "kind": {"type":"string"}, "entry_id": {"type":"string"}, "date": {"type":"string"}, "pcv_ref": {"type":"string"},
  "payee": {"type":"string"}, "merchant": {"type":"string"}, "receipt_no": {"type":"string"}, "purpose": {"type":"string"},
  "amount": {"type":"number"}, "approved_by": {"type":"string"}, "uploaded_by": {"type":"string"},
  "month_folder": {"type":"string"}, "file_name": {"type":"string"}, "file_url": {"type":"string"},
  "void_reason": {"type":"string"}, "review_note": {"type":"string"} } }
```
Copy the generated **HTTP POST URL** into the Supabase secret `FLOW_URL`. Settings ▸ **Concurrency control = On, degree 1**
(two writes to the workbook at once will fail).

## Step 0: check the key
1. **Condition**: `triggerOutputs()?['headers']?['x-flow-key']` **is equal to** your secret key (a long random string).
   Store it in a flow parameter or environment variable, and put the same value in the Supabase secret `FLOW_KEY`.
2. **If no** → *Response* 401, then *Terminate* (Cancelled). **If yes** → continue below.

## Step 1: Switch on `kind`

### Case `claim`
| # | Action | Settings |
|---|---|---|
| 1 | **HTTP** (GET) | URI: `file_url` from the trigger. This is a one-hour private link to the voucher. |
| 2 | **SharePoint – Create new folder** | Site `https://prma.sharepoint.com/sites/FMD`, library *Internal Dept Shared Documents*, path `01-Administration/25_Petty Cash/Processed/` + `month_folder`. It may fail if the folder exists; that is fine. |
| 3 | **SharePoint – Create file** | Same folder. *Configure run after*: tick *is successful* **and** *has failed* for step 2. File name: `file_name`. File content: **Body** of step 1. |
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
| Status | `Approved` (typed). The uploader has reviewed it and named an approver. |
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
3. If `pcv_ref` is empty (a top-up without a reference), the row cannot be found. Add a condition that sends Finance an email
   to fix the row by hand.

### Default
*Response* 400.

## What Tunai does with the answer
* HTTP 200: the entry is marked **synced** and `document_link` is stored.
* Any other answer: the claim stays **posted** (cash is already counted), the entry shows **Sync pending** and Seha is still told.
  Finance can retry from the app once the flow is fixed.

## One-minute test
In Tunai (live), upload any test voucher named `99999999_test.pdf` for RM 1.00, approver = someone else. Expected within a minute:
a row in `PCV Log` with Status **Approved**; the file in `Processed/<yyyy-mm>/`; the same row in `PCB Book (Auto)`; a new page in
Seha's Notion inbox. Then in Tunai: Claims ▸ Void it (reason "test"). The row turns **Rejected**. Clean up the test file.
