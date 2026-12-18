// The Petty Cash Request Form: preview, create + sign, approve / reject, and download as PDF.
// Business rules live in the database (create_pcrf, decide_pcrf); this function signs the person in, calls them, builds the PDF and sends email.
import { cors, json } from '../_shared/cors.ts';
import { authenticate, canSee, loadRequest } from '../_shared/auth.ts';
import { buildPcrf } from '../_shared/pcrf-pdf.ts';
import { sendEmail, money } from '../_shared/book.ts';
import { toB64 } from '../_shared/b64.ts';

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
      const sigs = typeof p.signature === 'string' && p.signature.startsWith('data:image/png;base64,')
        ? [{ role: 'requestor', signer_name: me.full_name, designation: me.designation ?? '', signature_png: p.signature, signed_at: new Date().toISOString() }] : [];
      return json({ pdf: toB64(await buildPcrf(request, lines, sigs, { preview: true })) });
    }

    if (p.action === 'create') {
      const { data: r, error } = await admin.rpc('create_pcrf', { p_actor: user.id, p_approver: p.approver_id, p_lines: p.lines, p_signature: p.signature, p_supersedes: p.supersedes_id ?? null });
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
      const { data: r, error } = await admin.rpc('decide_pcrf', { p_actor: user.id, p_id: p.id, p_decision: p.decision, p_signature: p.signature ?? null, p_reason: p.reason ?? null });
      if (error) return fail(error.message);
      let email = 'skipped';
      try {
        const { data: rq } = await admin.from('profiles').select('email').eq('id', r.requestor_id).single();
        email = await sendEmail(rq?.email,
          r.status === 'Approved' ? `${r.pcrf_no} approved` : `${r.pcrf_no} rejected`,
          r.status === 'Approved'
            ? [`${r.approver_name} approved ${r.pcrf_no} (${money(r.total)}).`, 'Take the signed form to Finance to get the P.C.V., then upload the P.C.V. in Tunai.']
            : [`${r.approver_name} rejected ${r.pcrf_no}.`, `Reason: ${r.reject_reason}`, 'Fix it and send a new request. The rejected form is kept for the record.'], `/#/request/${r.id}`);
      } catch (e) { email = 'failed'; console.error('email requestor', (e as Error).message); }
      console.log('pcrf decided', r.pcrf_no, r.status, 'email', email);
      return json({ request: r, email });
    }

    if (p.action === 'pdf') {
      const d = await loadRequest(admin, p.id);
      if (!d || !canSee(d.request, me)) return fail('Not found.', 404);
      return json({ pdf: toB64(await buildPcrf(d.request, d.lines, d.sigs)), file_name: `${d.request.pcrf_no}.pdf` });
    }
    return fail('Unknown action.');
  } catch (e) { console.error('pcrf', e); return json({ error: 'Something went wrong. Please try again.' }, 500); }
});
