// Post a claim → file it in SharePoint + add the row to the Petty Cash Book (Power Automate flow)
// → tell Seha in Notion, with the balance. Also handles top-ups and voids.
// Secrets (set by the user in the Supabase dashboard, never in chat or files):
//   FLOW_URL (HTTP trigger of the Power Automate flow), FLOW_KEY (shared key the flow checks),
//   NOTION_TOKEN, NOTION_SEHA_DATABASE_ID
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';

const MAX_PER_CLAIM = 250;
const money = (n: number) => 'RM ' + n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-').slice(0, 30);
type Entry = Record<string, any>;

async function balances(admin: SupabaseClient) {
  const [{ data: rows }, { data: cfg }] = await Promise.all([
    admin.from('petty_cash_entries').select('entry_type,amount').neq('status', 'Voided'),
    admin.from('petty_cash_settings').select('float_amount,low_balance').eq('id', 1).single(),
  ]);
  const inHand = Math.round((rows ?? []).reduce((s: number, r: Entry) => s + (r.entry_type === 'claim' ? -1 : 1) * Math.round(Number(r.amount) * 100), 0)) / 100;
  const float = Number(cfg?.float_amount ?? 0), low = Number(cfg?.low_balance ?? 0);
  return { cashInHand: inHand, float, lowThreshold: low, low: inHand < low, utilised: Math.max(float - inHand, 0),
    pctLeft: float > 0 ? Math.max(0, Math.min(100, Math.round((inHand / float) * 100))) : 0,
    claimCount: (rows ?? []).filter((r: Entry) => r.entry_type === 'claim').length };
}

// 1) Excel + SharePoint via Power Automate. Returns the document link.
async function syncExcel(admin: SupabaseClient, kind: 'claim' | 'topup' | 'void', e: Entry, who: string) {
  const url = Deno.env.get('FLOW_URL'), key = Deno.env.get('FLOW_KEY');
  if (!url) throw new Error('FLOW_URL is not set');
  const month = String(e.entry_date).slice(0, 7);
  const ext = (String(e.document_path ?? '').split('.').pop() || 'pdf').toLowerCase();
  const fileName = `${e.pcv_ref}_${e.entry_date}_${safe(e.payee)}.${ext}`;
  let fileUrl = '';
  if (kind === 'claim' && e.document_path) {
    const { data } = await admin.storage.from('vouchers').createSignedUrl(e.document_path, 3600);
    fileUrl = data?.signedUrl ?? '';
  }
  const body = { kind, entry_id: e.id, date: e.entry_date, pcv_ref: e.pcv_ref ?? '', payee: e.payee, merchant: e.merchant ?? '', receipt_no: e.receipt_no ?? '', purpose: e.purpose ?? '',
    amount: Number(e.amount), approved_by: e.approved_by ?? '', uploaded_by: who, month_folder: month, file_name: fileName, file_url: fileUrl, void_reason: e.void_reason ?? '',
    review_note: kind === 'claim' ? `Reviewed by uploader (${who}). Approved by ${e.approved_by}.` : kind === 'topup' ? 'Cash replenishment' : `Voided: ${e.void_reason}` };
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-flow-key': key ?? '' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`Power Automate answered ${r.status}`);
  const out = await r.json().catch(() => ({}));
  return { link: out.document_link ?? '', row: out.row_ref ?? '' };
}

// 2) Seha's inbox: one page per event in the Notion database "Seha Inbox".
async function notifySeha(kind: string, e: Entry, who: string, b: Awaited<ReturnType<typeof balances>>, before: number | null, link: string) {
  const token = Deno.env.get('NOTION_TOKEN'), db = Deno.env.get('NOTION_SEHA_DATABASE_ID');
  if (!token || !db) throw new Error('NOTION_TOKEN / NOTION_SEHA_DATABASE_ID is not set');
  const title = kind === 'claim' ? `Petty cash claim ${e.pcv_ref}: ${money(Number(e.amount))} (${e.payee})`
    : kind === 'topup' ? `Petty cash top-up: ${money(Number(e.amount))}` : `Petty cash entry voided: ${e.pcv_ref || e.payee}`;
  const line = (t: string) => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: t } }] } });
  const lines = [
    kind === 'claim' ? `Claimant: ${e.payee} · Approved by: ${e.approved_by} · Entered by: ${who}` : `Done by: ${who}`,
    e.purpose ? `Purpose: ${e.purpose}` : '', kind === 'void' ? `Reason: ${e.void_reason}` : '',
    before !== null ? `Balance: ${money(before)} → ${money(b.cashInHand)} of ${money(b.float)} (${b.pctLeft}% left)` : `Balance now: ${money(b.cashInHand)} of ${money(b.float)} (${b.pctLeft}% left)`,
    b.low ? `⚠ Below the ${money(b.lowThreshold)} alert level. Ask Finance for a top-up.` : '',
  ].filter(Boolean);
  const props: Record<string, unknown> = {
    Task: { title: [{ text: { content: title } }] },
    Type: { select: { name: kind === 'claim' ? 'Claim' : kind === 'topup' ? 'Top-up' : 'Void' } },
    Status: { select: { name: 'New' } },
    'Amount (RM)': { number: Number(e.amount) },
    'Balance (RM)': { number: b.cashInHand },
    'Low balance': { checkbox: b.low },
    Claimant: { rich_text: [{ text: { content: String(e.payee ?? '') } }] },
    'PCV Ref': { rich_text: [{ text: { content: String(e.pcv_ref ?? '') } }] },
  };
  if (link) props.Document = { url: link };
  const r = await fetch('https://api.notion.com/v1/pages', {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'content-type': 'application/json' },
    body: JSON.stringify({ parent: { database_id: db }, properties: props, children: lines.map(line) }),
  });
  if (!r.ok) throw new Error(`Notion answered ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

async function runSync(admin: SupabaseClient, kind: 'claim' | 'topup' | 'void', e: Entry, who: string, before: number | null) {
  let excel: 'ok' | 'failed' = 'ok', seha: 'ok' | 'failed' = 'ok', link = e.document_link ?? '', err = '';
  if (e.sync_status !== 'synced' || kind === 'void') {
    try { const r = await syncExcel(admin, kind, e, who); link = r.link || link; }
    catch (x) { excel = 'failed'; err += `Excel: ${(x as Error).message}. `; console.error('sync excel', e.id, (x as Error).message); }
  }
  const b = await balances(admin);
  if (!e.seha_notified_at || kind === 'void') {
    try { await notifySeha(kind, e, who, b, before, link); }
    catch (x) { seha = 'failed'; err += `Seha: ${(x as Error).message}. `; console.error('sync seha', e.id, (x as Error).message); }
  }
  const patch: Entry = { sync_status: excel === 'ok' ? 'synced' : 'failed', sync_error: err || null };
  if (link) patch.document_link = link;
  if (seha === 'ok' && !e.seha_notified_at) patch.seha_notified_at = new Date().toISOString();
  await admin.from('petty_cash_entries').update(patch).eq('id', e.id);
  console.log('sync', kind, e.id, 'excel', excel, 'seha', seha);
  return { entry: { ...e, ...patch }, balance: b, balanceBefore: before ?? b.cashInHand, sync: { excel, seha } };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: { user } } = await createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: `Bearer ${jwt}` } } }).auth.getUser();
    if (!user) return json({ error: 'Please sign in again.' }, 401);
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: me } = await admin.from('profiles').select('full_name,role').eq('id', user.id).single();
    if (!me || !['staff', 'finance', 'admin'].includes(me.role)) return json({ error: 'This account is not approved yet.' }, 403);
    const isMgr = ['finance', 'admin'].includes(me.role);
    const p = await req.json();
    const fail = (m: string, c = 400) => json({ error: m }, c);

    if (p.action === 'submit') {
      const amount = Number(p.amount);
      if (!(amount > 0) || amount > MAX_PER_CLAIM) return fail(`A single claim cannot exceed ${money(MAX_PER_CLAIM)}.`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.voucher_date ?? '')) return fail('Enter the voucher date.');
      if (typeof p.path !== 'string' || !p.path.startsWith(`${user.id}/`)) return fail('Attach the voucher or receipt.', 403);
      for (const k of ['pcv_ref', 'claimant', 'purpose', 'approved_by']) if (!String(p[k] ?? '').trim()) return fail(`Missing ${k.replace('_', ' ')}.`);
      const before = (await balances(admin)).cashInHand;
      const { data: entry, error } = await admin.rpc('post_claim', { p_actor: user.id, p_date: p.voucher_date, p_pcv: p.pcv_ref, p_claimant: p.claimant, p_merchant: p.merchant ?? '',
        p_receipt: p.receipt_no ?? '', p_purpose: p.purpose, p_amount: amount, p_approved_by: p.approved_by, p_path: p.path });
      if (error) return fail(error.message.replace(/^new row for relation.*claimant_not_approver.*/s, 'The claimant cannot be the same person as the approver.')
        .replace(/^new row for relation.*claim_cap.*/s, `A single claim cannot exceed ${money(MAX_PER_CLAIM)}.`));
      return json(await runSync(admin, 'claim', entry, me.full_name, before));
    }
    if (p.action === 'topup') {
      if (!isMgr) return fail('Only Finance or an Administrator can record a top-up.', 403);
      const before = (await balances(admin)).cashInHand;
      const { data: entry, error } = await admin.rpc('add_topup', { p_actor: user.id, p_date: p.entry_date, p_ref: p.pcv_ref ?? '', p_amount: Number(p.amount), p_note: p.note ?? '' });
      if (error) return fail(error.message);
      return json(await runSync(admin, 'topup', entry, me.full_name, before));
    }
    if (p.action === 'void') {
      if (!isMgr) return fail('Only Finance or an Administrator can void an entry.', 403);
      const before = (await balances(admin)).cashInHand;
      const { data: entry, error } = await admin.rpc('void_entry', { p_actor: user.id, p_id: p.id, p_reason: p.reason ?? '' });
      if (error) return fail(error.message);
      return json(await runSync(admin, 'void', entry, me.full_name, before));
    }
    if (p.action === 'retry') {
      const { data: e } = await admin.from('petty_cash_entries').select('*').eq('id', p.id).single();
      if (!e || (!isMgr && e.created_by !== user.id)) return fail('Not found.', 404);
      return json(await runSync(admin, e.entry_type === 'claim' ? 'claim' : 'topup', e, me.full_name, null));
    }
    return fail('Unknown action.');
  } catch (e) { console.error('submit-claim', e); return json({ error: 'Something went wrong. Please try again.' }, 500); }
});
