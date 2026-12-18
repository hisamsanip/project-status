// Everything that leaves Tunai: the Excel book + SharePoint folder (Power Automate), Seha's Notion inbox, and email.
// Each step is separate so one failing never blocks the others or undoes what is already recorded.
import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const money = (n: number) => 'RM ' + Number(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const safe = (s: string) => String(s ?? '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-').slice(0, 30);
type Row = Record<string, any>;

export async function balances(admin: SupabaseClient) {
  const [{ data: rows }, { data: cfg }] = await Promise.all([
    admin.from('petty_cash_entries').select('entry_type,amount').neq('status', 'Voided'),
    admin.from('petty_cash_settings').select('float_amount,low_balance').eq('id', 1).single(),
  ]);
  const inHand = Math.round((rows ?? []).reduce((s: number, r: Row) => s + (r.entry_type === 'claim' ? -1 : 1) * Math.round(Number(r.amount) * 100), 0)) / 100;
  const float = Number(cfg?.float_amount ?? 0), low = Number(cfg?.low_balance ?? 0);
  return { cashInHand: inHand, float, lowThreshold: low, low: inHand < low, utilised: Math.max(float - inHand, 0),
    pctLeft: float > 0 ? Math.max(0, Math.min(100, Math.round((inHand / float) * 100))) : 0,
    claimCount: (rows ?? []).filter((r: Row) => r.entry_type === 'claim').length };
}
export type Balance = Awaited<ReturnType<typeof balances>>;

// 1) Excel book + SharePoint via Power Automate. For a claim the file is the whole payment pack (PCRF + PCV + receipts).
export async function syncExcel(admin: SupabaseClient, kind: 'claim' | 'topup' | 'void', e: Row, who: string, extra: { pcrf_no?: string; pack_path?: string | null; month_folder?: string } = {}) {
  const url = Deno.env.get('FLOW_URL'), key = Deno.env.get('FLOW_KEY');
  if (!url) throw new Error('FLOW_URL is not set');
  let fileUrl = '';
  if (kind === 'claim' && extra.pack_path) {
    const { data } = await admin.storage.from('vouchers').createSignedUrl(extra.pack_path, 3600);
    fileUrl = data?.signedUrl ?? '';
  }
  const body = { kind, entry_id: e.id, pcrf_no: extra.pcrf_no ?? '', date: e.entry_date, pcv_ref: e.pcv_ref ?? '', payee: e.payee, merchant: e.merchant ?? '',
    receipt_no: e.receipt_no ?? '', purpose: e.purpose ?? '', amount: Number(e.amount), approved_by: e.approved_by ?? '', uploaded_by: who,
    month_folder: extra.month_folder ?? String(e.entry_date).slice(0, 7), request_folder: extra.pcrf_no ?? '',
    file_name: extra.pcrf_no ? `${extra.pcrf_no}_2-final-pack_PCV-${safe(e.pcv_ref ?? '')}.pdf` : `${e.pcv_ref ?? 'entry'}_${e.entry_date}_${safe(e.payee)}.pdf`,
    file_url: fileUrl, void_reason: e.void_reason ?? '',
    review_note: kind === 'claim' ? `${extra.pcrf_no}: requested by ${e.payee}, approved by ${e.approved_by}, PCV uploaded by ${who}.` : kind === 'topup' ? 'Cash replenishment' : `Voided: ${e.void_reason}` };
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-flow-key': key ?? '' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Power Automate answered ${r.status}`);
  const out = await r.json().catch(() => ({}));
  return { link: out.document_link ?? '', row: out.row_ref ?? '' };
}

// 1b) File one document in the SharePoint "Petty Cash" folder, with no Excel row (used for the approval pack).
// The folder is <Petty Cash>/<yyyy-mm>/<PCRF no>/, the same one the final pack goes to.
export async function fileToSharePoint(admin: SupabaseClient, f: { pcrf_no: string; month_folder: string; file_name: string; path: string; note: string; uploaded_by: string }) {
  const url = Deno.env.get('FLOW_URL'), key = Deno.env.get('FLOW_KEY');
  if (!url) throw new Error('FLOW_URL is not set');
  const { data } = await admin.storage.from('vouchers').createSignedUrl(f.path, 3600);
  if (!data?.signedUrl) throw new Error('Could not open the file to send it');
  const body = { kind: 'file', pcrf_no: f.pcrf_no, month_folder: f.month_folder, request_folder: f.pcrf_no, file_name: f.file_name, file_url: data.signedUrl, uploaded_by: f.uploaded_by, review_note: f.note };
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-flow-key': key ?? '' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Power Automate answered ${r.status}`);
  const out = await r.json().catch(() => ({}));
  return { link: out.document_link ?? '' };
}

// 2) Seha's inbox: one Notion page per event in the database "Seha Inbox".
export async function notifySeha(n: { kind: 'Claim' | 'Top-up' | 'Void' | 'Closed'; title: string; lines: string[]; amount: number; payee: string; ref: string; link?: string; balance: Balance; before?: number | null }) {
  const token = Deno.env.get('NOTION_TOKEN'), db = Deno.env.get('NOTION_SEHA_DATABASE_ID');
  if (!token || !db) throw new Error('NOTION_TOKEN / NOTION_SEHA_DATABASE_ID is not set');
  const b = n.balance;
  const para = (t: string) => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: t } }] } });
  const lines = [...n.lines,
    n.before != null ? `Balance: ${money(n.before)} → ${money(b.cashInHand)} of ${money(b.float)} (${b.pctLeft}% left)` : `Balance now: ${money(b.cashInHand)} of ${money(b.float)} (${b.pctLeft}% left)`,
    b.low ? `⚠ Below the ${money(b.lowThreshold)} alert level. Ask Finance for a top-up.` : ''].filter(Boolean);
  const props: Record<string, unknown> = {
    Task: { title: [{ text: { content: n.title } }] }, Type: { select: { name: n.kind } }, Status: { select: { name: 'New' } },
    'Amount (RM)': { number: Number(n.amount) }, 'Balance (RM)': { number: b.cashInHand }, 'Low balance': { checkbox: b.low },
    Claimant: { rich_text: [{ text: { content: n.payee } }] }, 'PCV Ref': { rich_text: [{ text: { content: n.ref } }] },
  };
  if (n.link) props.Document = { url: n.link };
  const r = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'content-type': 'application/json' },
    body: JSON.stringify({ parent: { database_id: db }, properties: props, children: lines.map(para) }),
  });
  if (!r.ok) throw new Error(`Notion answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

// 3) Email to a person (approver asked to sign, requestor told the result). Optional: without RESEND_API_KEY it is skipped,
// because the approver also sees the request in the app. Secrets: RESEND_API_KEY, MAIL_FROM, APP_URL.
export async function sendEmail(to: string | null | undefined, subject: string, lines: string[], path = '') {
  const key = Deno.env.get('RESEND_API_KEY'), from = Deno.env.get('MAIL_FROM');
  if (!to) return 'skipped';
  if (!key || !from) { console.log('email skipped (RESEND_API_KEY / MAIL_FROM not set):', subject); return 'skipped'; }
  const app = Deno.env.get('APP_URL') ?? '';
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#222">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}${app ? `<p><a href="${app}${path}">Open Tunai</a></p>` : ''}</div>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject, html }) });
  if (!r.ok) throw new Error(`Email service answered ${r.status}`);
  return 'sent';
}
