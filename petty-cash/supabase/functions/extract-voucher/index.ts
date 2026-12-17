// Reads a petty cash voucher / receipt with Claude and returns the fields as strict JSON.
// The uploader reviews every field before anything is posted. Needs the secret ANTHROPIC_API_KEY.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { cors, json } from '../_shared/cors.ts';

const MODEL = Deno.env.get('EXTRACT_MODEL') ?? 'claude-sonnet-5-5';
const PROMPT = `You read a Malaysian petty cash voucher or shop receipt (Bahasa Malaysia or English).
Return ONLY a JSON object, no prose, with exactly these keys:
{"voucher_date":"YYYY-MM-DD or empty","pcv_ref":"the P.C.V. / voucher number printed on a PFMSB voucher, else empty (NOT the shop's invoice number)",
"merchant":"shop or supplier name","receipt_no":"the shop's receipt or invoice number","amount":number (grand total paid in RM, no currency symbol),
"purpose":"one short line describing what was bought, in the document's language if clear",
"confidence":{"date":0-1,"pcv_ref":0-1,"amount":0-1,"merchant":0-1}}
Rules: never guess. If a field is not clearly visible, use "" (or 0 for amount) and a confidence of 0. Dates are day/month/year in Malaysia: convert carefully to YYYY-MM-DD.
If the document has several receipts, read only the first and say so in purpose.`;

const b64 = (buf: ArrayBuffer) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const url = Deno.env.get('SUPABASE_URL')!;
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: 'Please sign in again.' }, 401);
    const { path } = await req.json();
    if (typeof path !== 'string' || !path.startsWith(`${user.id}/`)) return json({ error: 'That file is not yours.' }, 403);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: file, error } = await admin.storage.from('vouchers').download(path);
    if (error || !file) return json({ error: 'Could not open the uploaded file.' }, 400);
    const mime = file.type || (path.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    const data = b64(await file.arrayBuffer());
    const block = mime === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
      : { type: 'image', source: { type: 'base64', media_type: mime === 'image/heic' ? 'image/jpeg' : mime, data } };

    const key = Deno.env.get('ANTHROPIC_API_KEY');
    if (!key) return json({ error: 'Reading is not set up yet (missing ANTHROPIC_API_KEY). You can still type the details.' }, 503);
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 600, messages: [{ role: 'user', content: [block, { type: 'text', text: PROMPT }] }] }),
    });
    if (!r.ok) { console.error('anthropic', r.status, (await r.text()).slice(0, 300)); return json({ error: 'Could not read this file. Retype the details, or upload a clearer photo.' }, 502); }
    const out = await r.json();
    const text: string = out.content?.find((c: { type: string }) => c.type === 'text')?.text ?? '';
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return json({ error: 'Could not read this file. Retype the details, or upload a clearer photo.' }, 422);
    const p = JSON.parse(m[0]);
    const num = Number(String(p.amount ?? '').replace(/[^0-9.]/g, ''));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(p.voucher_date ?? '') ? p.voucher_date : '';
    console.log('extract ok', user.id, mime, 'amount', num);
    return json({ voucher_date: date, pcv_ref: String(p.pcv_ref ?? '').trim(), merchant: String(p.merchant ?? '').trim(), receipt_no: String(p.receipt_no ?? '').trim(),
      amount: Number.isFinite(num) ? num : 0, purpose: String(p.purpose ?? '').trim(), confidence: p.confidence ?? {} });
  } catch (e) { console.error('extract-voucher', e); return json({ error: 'Could not read this file. Retype the details, or upload a clearer photo.' }, 500); }
});
