# Tunai brand (Option C: Cobalt Modern)

Tagline: *Manage petty cash simply and transparently.* Short line: *Petty cash, made clear.* Subtitle: PETTY CASH MANAGEMENT SYSTEM.

| Token | Colour | Use |
|---|---|---|
| Cobalt | `#1E40AF` | Primary, actions, active tab |
| Azure | `#3B82F6` | Charts, highlights |
| Sky | `#DBEAFE` | Tints, selected, info boxes |
| Coral | `#F26B3A` | **The coin in the logo only** |
| Ink | `#0F172A` | Text |

Status chips: Approved green, Pending peach, Rejected red, Disbursed blue.

Type: **Sora** for brand, headings, logo and figures. **DM Sans** for the interface, buttons and body.
Icons: 2px rounded line.

Logo: a "T" with a coin beneath it, plus the lowercase wordmark "tunai". Files in `public/brand/` (app icon 192/512 PNG, SVG mark) and `public/favicon.svg`.
Component: `src/components/Logo.jsx` (`tone="light"` on cobalt). Tokens: `src/theme.css` (`--brand`, `--azure`, `--brand-soft`, `--font-brand`, `--font-ui`); a dark variant exists.

Notes: the count badge stays amber, since white on coral is only 3.0:1 contrast. The PCRF form and PDF keep the PFMSB logo (it is PFMSB's form).
