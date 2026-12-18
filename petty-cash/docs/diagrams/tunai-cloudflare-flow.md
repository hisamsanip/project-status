# Tunai on Cloudflare (proposed): petty cash request flow

**What it shows:** the full request journey if Tunai ran on Cloudflare instead of Vercel and Supabase, from sign-in to Closed.
It is a **proposal only**. Nothing is built or deployed on Cloudflare.

![Tunai on Cloudflare flow](./tunai-cloudflare-flow.png)

## Where each piece would run
| Today | On Cloudflare |
|---|---|
| Vercel (web app) | Cloudflare Pages |
| Supabase Edge Functions | Workers (API Worker and PDF Worker) |
| Supabase Postgres | D1 (SQLite) |
| Supabase Storage | R2 |
| Supabase Auth | Cloudflare Access (email one-time code), mapped to pending / staff / admin |
| Claude, Resend, Power Automate, Notion | unchanged |

## Design decisions
* Swimlane activity diagram (Requestor / Tunai on Cloudflare / Approver), top to bottom, because this is a process with hand-offs.
* Amber = manual step outside Tunai (print the pack, get the PCV from Finance). Green = recorded or locked. Red = problem path.
* Signing is shown as in the current design: drawn once in Profile, applied by the server on **Send** and **Approve**.

## Assumptions and risks
* D1 has no row-level security, so who-can-see-what moves into the API Worker, and the locked-record rules would use SQLite triggers.
* PDF building may exceed the free Workers CPU limit, so the paid Workers plan is likely needed (price not verified).
* Deployment needs wrangler with the owner's Cloudflare account. Not available from this session.

Files: `tunai-cloudflare-flow.puml` (source), `.png`, `.svg`.
