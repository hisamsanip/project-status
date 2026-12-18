// The Petty Cash Request Form: preview, create + sign, approve / reject, download as PDF, and the approval pack (signed PCRF + receipts) to print for Finance.
// Business rules live in the database (create_pcrf, decide_pcrf); this function signs the person in, calls them, builds the PDF and sends email.
import { cors, json } from '../_shared/cors.ts';
import { authenticate, canSee, loadRequest } from '../_shared/auth.ts';
import { buildPcrf } from '../_shared/pcrf-pdf.ts';
import { sendEmail, money } from '../_shared/book.ts';
import { toB64 } from '../_shared/b64.ts';
import { prepareApprovalPack, buildApprovalPack } from '../_shared/packs.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const a = await authenticate(req);
    if ('error' in a) return json({ error: a.error }, a.status);
    const { admin, user, me } = a;
    const p = await req.json();
    const fail = (m: string, c = 400) => json({ error: m }, c);

    if (p.action === 'preview') {
      const { data: ap } = await admin.from('profiles').select('full_name,designation').eq('id', p.approver_id).single();
      if (!ap) return fail('Choose who will approve.');
      const lines = (Array.isArray(p.lines) ? p.lines : []).slice(0, 7);
      const total = lines.reduce((s: number, l: any) => s + Math.round(Number(l.amount || 0) * 100), 0) / 100;
      const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
      const request = { pcrf_no: '(not numbered yet)', request_date: today, requestor_name: me.full_name, requestor_department: me.department ?? '', approver_name: ap.full_name, total, status: 'Awaiting approval' };
      // The preview shows the saved signature that Send will apply. The browser never sends a signature.
      const sigs = me.signature_png ? [{ role: 'requestor', signer_name: me.full_name, designation: me.designation ?? '', signature_png: me.signature_png, signed_at: new Date().toISOString() }] : [];
      return json({ pdf: toB64(await buildPcrf(request, lines, sigs, { preview: true })) });
    }

    if (p.action === 'create') {
      if (!me.signature_png) return fail('Create your signature in Profile first.');
      const { data: r, error } = await admin.rpc('create_pcrf', { p_actor: user.id, p_approver: p.approver_id, p_lines: p.lines, p_signature: me.signature_png, p_supersedes: p.supersedes_id ?? null });
      if (error) return fail(error.message);
      let email = 'skipped';
      try {
        const { data: ap } = await admin.from('profiles').select('email').eq('id', r.approver_id).single();
        email = await sendEmail(ap?.email, `Please sign ${r.pcrf_no}: ${money(r.total)} petty cash request from ${r.requestor_name}`,
          [`${r.requestor_name} (${r.requestor_department}) asks you to approve ${r.pcrf_no} for ${money(r.total)}.`, 'Open the request, check the receipts, then sign or reject it.'], `/#/request/${r.id}`);
      } catch (e) { email = 'failed'; console.error('email approver', (e as Error).message); }
      console.log('pcrf created', r.pcrf_no, 'email', email);
      return json({ request: r, email });
    }

    if (p.action === 'decide') {
      if (p.decision === 'approve' && !me.signature_png) return fail('Create your signature in Profile first.');
      const { data: r, error } = await admin.rpc('decide_pcrf', { p_actor: user.id, p_id: p.id, p_decision: p.decision, p_signature: p.decision === 'approve' ? me.signature_png : null, p_reason: p.reason ?? null });
      if (error) return fail(error.message);
      let email = 'skipped', pack: 'ok' | 'failed' | 'none' = 'none';
      // Approved: make the pack the requestor prints for Finance, and file it in SharePoint. A failure here never undoes the approval.
      if (r.status === 'Approved') pack = await prepareApprovalPack(admin, r.id, me.full_name);
      try {
        const { data: rq } = await admin.from('profiles').select('email').eq('id', r.requestor_id).single();
        email = await sendEmail(rq?.email,
          r.status === 'Approved' ? `${r.pcrf_no} approved` : `${r.pcrf_no} rejected`,
          r.status === 'Approved'
            ? [`${r.approver_name} approved ${r.pcrf_no} (${money(r.total)}).`, 'Open the request, download the approval pack (signed form and receipts), print it and give it to Finance to get the P.C.V. Then upload the P.C.V. in Tunai.']
            : [`${r.approver_name} rejected ${r.pcrf_no}.`, `Reason: ${r.reject_reason}`, 'Fix it and send a new request. The rejected form is kept for the record.'], `/#/request/${r.id}`);
      } catch (e) { email = 'failed'; console.error('email requestor', (e as Error).message); }
      console.log('pcrf decided', r.pcrf_no, r.status, 'email', email, 'pack', pack);
      return json({ request: r, email, pack });
    }

    if (p.action === 'pdf') {
      const d = await loadRequest(admin, p.id);
      if (!d || !canSee(d.request, me)) return fail('Not found.', 404);
      return json({ pdf: toB64(await buildPcrf(d.request, d.lines, d.sigs)), file_name: `${d.request.pcrf_no}.pdf` });
    }
    // The approval pack: signed PCRF + receipts, one PDF to print. Available once the request is approved.
    if (p.action === 'pack' || p.action === 'refile_pack') {
      const { data: r } = await admin.from('petty_cash_requests').select('*').eq('id', p.id).single();
      if (!r || !canSee(r, me)) return fail('Not found.', 404);
      if (!['Approved', 'PCV received', 'Closed'].includes(r.status)) return fail('The approval pack is made once the request is approved.');
      if (p.action === 'refile_pack') return json({ pack: await prepareApprovalPack(admin, r.id, me.full_name) });
      let bytes: Uint8Array;
      const dl = r.approval_pack_path ? await admin.storage.from('vouchers').download(r.approval_pack_path) : null;
      if (dl?.data) bytes = new Uint8Array(await dl.data.arrayBuffer());
      else bytes = (await buildApprovalPack(admin, r.id)).bytes;
      return json({ pdf: toB64(bytes), file_name: `${r.pcrf_no}_approval-pack.pdf` });
    }
    return fail('Unknown action.');
  } catch (e) { console.error('pcrf', e); return json({ error: 'Something went wrong. Please try again.' }, 500); }
});
