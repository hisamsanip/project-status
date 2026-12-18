// After Finance issues the PCV (outside Tunai): post it to the book, make the payment pack, file it in SharePoint,
// tell Seha with the balance, and close the request when the requestor confirms the cash. Also top-ups and voids.
// Secrets (set by the user in the Supabase dashboard, never in chat or files):
//   FLOW_URL, FLOW_KEY (Power Automate), NOTION_TOKEN, NOTION_SEHA_DATABASE_ID. Optional: RESEND_API_KEY, MAIL_FROM, APP_URL.
import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';
import { authenticate, loadRequest, Me } from '../_shared/auth.ts';
import { buildPcrf, buildPack } from '../_shared/pcrf-pdf.ts';
import { balances, syncExcel, notifySeha, money } from '../_shared/book.ts';

type Row = Record<string, any>;
const typeOf = (path: string) => ({ pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', heic: 'image/heic' } as Record<string, string>)[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

// PCRF + PCV + every receipt in one file, stored privately and sent to SharePoint.
async function makePack(admin: SupabaseClient, requestId: string) {
  const d = await loadRequest(admin, requestId);
  if (!d) throw new Error('Request not found');
  const files: { label: string; path: string }[] = [{ label: `PCV ${d.request.pcv_ref}`, path: d.request.pcv_path }, ...d.lines.map((l: Row) => ({ label: `Receipt ${l.line_no} - ${l.receipt_no}`, path: l.receipt_path }))];
  const attachments = [];
  for (const f of files) {
    const { data, error } = await admin.storage.from('vouchers').download(f.path);
    if (error || !data) throw new Error(`Could not open ${f.label}`);
    attachments.push({ label: f.label, bytes: new Uint8Array(await data.arrayBuffer()), type: data.type || typeOf(f.path), name: f.path.split('/').pop()! });
  }
  const bytes = await buildPack(await buildPcrf(d.request, d.lines, d.sigs), attachments);
  const path = `packs/${requestId}.pdf`;
  const { error } = await admin.storage.from('vouchers').upload(path, bytes, { contentType: 'application/pdf', upsert: true });
  if (error) throw new Error('Could not store the payment pack');
  await admin.from('petty_cash_requests').update({ pack_path: path }).eq('id', requestId);
  return { path, request: { ...d.request, pack_path: path } };
}

// Excel + Seha for one ledger entry. Failures are recorded on the entry and can be retried; the claim itself stays posted.
async function runSync(admin: SupabaseClient, kind: 'claim' | 'topup' | 'void', e: Row, who: string, before: number | null, req?: Row) {
  let excel: 'ok' | 'failed' = 'ok', seha: 'ok' | 'failed' = 'ok', link = e.document_link ?? '', err = '';
  let pack = req?.pack_path ?? null;
  if (e.sync_status !== 'synced' || kind === 'void') {
    try {
      if (kind === 'claim' && req && !pack) pack = (await makePack(admin, req.id)).path;
      const r = await syncExcel(admin, kind, e, who, { pcrf_no: req?.pcrf_no, pack_path: pack });
      link = r.link || link;
    } catch (x) { excel = 'failed'; err += `Excel: ${(x as Error).message}. `; console.error('sync excel', e.id, (x as Error).message); }
  }
  const b = await balances(admin);
  if (!e.seha_notified_at || kind === 'void') {
    try {
      const k = kind === 'claim' ? 'Claim' : kind === 'topup' ? 'Top-up' : 'Void';
      await notifySeha({ kind: k, balance: b, before, amount: Number(e.amount), payee: String(e.payee), ref: String(e.pcv_ref ?? ''), link,
        title: kind === 'claim' ? `Petty cash ${req?.pcrf_no ?? ''} PCV ${e.pcv_ref}: ${money(Number(e.amount))} (${e.payee})`
          : kind === 'topup' ? `Petty cash top-up: ${money(Number(e.amount))}` : `Petty cash entry voided: ${e.pcv_ref || e.payee}`,
        lines: [kind === 'claim' ? `Requestor: ${e.payee} · Approved by: ${e.approved_by} · PCV uploaded by: ${who}` : `Done by: ${who}`,
          e.purpose ? `Purpose: ${e.purpose}` : '', kind === 'claim' ? 'Cash is released by Finance. Waiting for the requestor to confirm receipt.' : '', kind === 'void' ? `Reason: ${e.void_reason}` : ''] });
    } catch (x) { seha = 'failed'; err += `Seha: ${(x as Error).message}. `; console.error('sync seha', e.id, (x as Error).message); }
  }
  const patch: Row = { sync_status: excel === 'ok' ? 'synced' : 'failed', sync_error: err || null };
  if (link) patch.document_link = link;
  if (seha === 'ok' && !e.seha_notified_at) patch.seha_notified_at = new Date().toISOString();
  await admin.from('petty_cash_entries').update(patch).eq('id', e.id);
  console.log('sync', kind, e.id, 'excel', excel, 'seha', seha);
  return { entry: { ...e, ...patch }, balance: b, balanceBefore: before ?? b.cashInHand, sync: { excel, seha } };
}

async function closeNotice(admin: SupabaseClient, r: Row) {
  try {
    await notifySeha({ kind: 'Closed', balance: await balances(admin), amount: Number(r.total), payee: r.requestor_name, ref: String(r.pcv_ref ?? ''),
      title: `Petty cash ${r.pcrf_no} closed: ${r.requestor_name} received ${money(Number(r.total))}`,
      lines: [`${r.requestor_name} confirmed receiving the cash. PCV ${r.pcv_ref}. Nothing more to do.`] });
    await admin.from('petty_cash_requests').update({ seha_closed_notified_at: new Date().toISOString() }).eq('id', r.id);
    return 'ok';
  } catch (x) { console.error('closed notice', r.id, (x as Error).message); return 'failed'; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const a = await authenticate(req);
    if ('error' in a) return json({ error: a.error }, a.status);
    const { admin, user, me } = a as { admin: SupabaseClient; user: { id: string }; me: Me };
    const isMgr = ['finance', 'admin'].includes(me.role);
    const p = await req.json();
    const fail = (m: string, c = 400) => json({ error: m }, c);

    if (p.action === 'post') {
      const before = (await balances(admin)).cashInHand;
      const { data: r, error } = await admin.rpc('post_pcv', { p_actor: user.id, p_id: p.id, p_pcv_ref: p.pcv_ref, p_pcv_date: p.pcv_date, p_pcv_amount: Number(p.pcv_amount), p_pcv_path: p.path });
      if (error) return fail(error.message);
      const { data: e } = await admin.from('petty_cash_entries').select('*').eq('id', r.ledger_entry_id).single();
      return json({ request: r, ...(await runSync(admin, 'claim', e, me.full_name, before, r)) });
    }
    if (p.action === 'ack') {
      const { data: r, error } = await admin.rpc('acknowledge_cash', { p_actor: user.id, p_id: p.id });
      if (error) return fail(error.message);
      return json({ request: r, seha: await closeNotice(admin, r) });
    }
    if (p.action === 'topup') {
      if (!isMgr) return fail('Only Finance or an Administrator can record a top-up.', 403);
      const before = (await balances(admin)).cashInHand;
      const { data: e, error } = await admin.rpc('add_topup', { p_actor: user.id, p_date: p.entry_date, p_ref: p.pcv_ref ?? '', p_amount: Number(p.amount), p_note: p.note ?? '' });
      if (error) return fail(error.message);
      return json(await runSync(admin, 'topup', e, me.full_name, before));
    }
    if (p.action === 'void_entry') {
      if (!isMgr) return fail('Only Finance or an Administrator can void an entry.', 403);
      const before = (await balances(admin)).cashInHand;
      const { data: e, error } = await admin.rpc('void_entry', { p_actor: user.id, p_id: p.id, p_reason: p.reason ?? '' });
      if (error) return fail(error.message);
      return json(await runSync(admin, 'void', e, me.full_name, before));
    }
    if (p.action === 'void_request') {
      if (!isMgr) return fail('Only Finance or an Administrator can void a request.', 403);
      const before = (await balances(admin)).cashInHand;
      const { data: r, error } = await admin.rpc('void_request', { p_actor: user.id, p_id: p.id, p_reason: p.reason ?? '' });
      if (error) return fail(error.message);
      if (!r.ledger_entry_id) return json({ request: r });
      const { data: e } = await admin.from('petty_cash_entries').select('*').eq('id', r.ledger_entry_id).single();
      return json({ request: r, ...(await runSync(admin, 'void', e, me.full_name, before, r)) });
    }
    if (p.action === 'retry') {
      const { data: r } = await admin.from('petty_cash_requests').select('*').eq('id', p.id).single();
      if (!r || (!isMgr && r.requestor_id !== user.id)) return fail('Not found.', 404);
      if (!r.ledger_entry_id) return fail('Nothing to send yet.');
      const { data: e } = await admin.from('petty_cash_entries').select('*').eq('id', r.ledger_entry_id).single();
      const out = await runSync(admin, 'claim', e, me.full_name, null, r);
      const seha = r.status === 'Closed' && !r.seha_closed_notified_at ? await closeNotice(admin, r) : undefined;
      return json({ ...out, closedNotice: seha });
    }
    return fail('Unknown action.');
  } catch (e) { console.error('pcv', e); return json({ error: 'Something went wrong. Please try again.' }, 500); }
});
