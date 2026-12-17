# Tunai – petty cash process flow

Three diagrams cover the whole system. Sources (`.puml`) and vector versions (`.svg`) sit beside each image.

## 1. Claim: voucher to Excel book and Seha
Who does what for one claim, in order, from upload to the balance reaching Seha.
Lanes: *Team member*, *Tunai (app + Supabase)*, *Power Automate / SharePoint*, *Seha*.

![Claim process flow](./tunai-claim-process-flow.png)

## 2. Finance actions: top-up or void
![Finance actions](./tunai-finance-actions.png)

## 3. New team member access
![Access request](./tunai-access-request.png)

## Why this diagram type
A PlantUML **activity diagram with swimlanes** fits because the story is "who does what, in order", with decisions and one
failure path. A sequence diagram hides the decisions, and a C4 diagram hides the order. Mermaid has no real swimlanes.

## Design decisions
* Top-to-bottom flow, one step per box.
* **Green** = success, **amber** = decision or warning, **red** = failure, refusal or rejected row.
* The check-and-fix loop is a real loop: the uploader cannot submit until every rule passes.
* The failure path is shown: if the Excel flow is down the claim **stays posted**, the entry shows *Sync pending*, Seha is
  still told, and Finance retries later.
* The app and Supabase share one lane. They are one step from the user's point of view, and a separate lane made the page
  about 1,500 px wide. The function names (`extract-voucher`, `submit-claim`, `post_claim`) are in the boxes.

## Assumptions
* The *Seha* lane means Seha reads the Notion inbox and reports to En Hisam. Tunai never messages En Hisam directly.
* One Power Automate flow does both the SharePoint filing and the Excel row.
* These were drawn with PlantUML through Kroki, because an "Archify" tool is not available in this environment.
  The `.puml` files can be redrawn in any PlantUML tool.
