import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, FileText, Trash2, Loader2, CheckCircle2, ScanLine } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { ACCEPTED_TYPES, MAX_FILE_MB, MAX_LINES, MAX_PER_CLAIM } from '../lib/constants.js';
import { rm, todayISO } from '../lib/format.js';
import { validateRequest, totalOfLines } from '../lib/pcrf.js';
import { normaliseImage } from '../lib/image.js';
import { Card, Field, Button, Notice, Badge } from '../components/ui.jsx';
import PcrfSheet from '../components/PcrfSheet.jsx';
import SignatureSetup from '../components/SignatureSetup.jsx';
import * as api from '../lib/backend.js';

let key = 0;
const blank = (over = {}) => ({ key: ++key, file: null, receipt_date: '', receipt_no: '', purpose: '', amount: '', reading: false, readErr: '', conf: {}, ...over });

// Upload receipts -> we read them -> pick the approver -> sign -> the PCRF is sent for approval.
// `from` = a rejected request being fixed and sent again as a new copy.
export default function NewRequest({ user, reloadUser, onSent, go, from }) {
  const [rows, setRows] = useState([]);
  const [approvers, setApprovers] = useState([]);
  const [approverId, setApproverId] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [sent, setSent] = useState(null);
  const input = useRef();
  const today = api.getToday();
  const profileOk = user.designation && user.department;
  const sig = user.signature_png; // drawn once, kept on the profile; the server signs with it when you click Send

  useEffect(() => { api.listApprovers().then((a) => setApprovers(a.filter((x) => x.id !== user.id))).catch((x) => setErr(x.message)); }, [user.id]);
  useEffect(() => {
    if (!from) return;
    setRows(from.lines.map((l) => blank({ file: { path: l.receipt_path, name: l.receipt_path.split('/').pop(), previewUrl: null }, receipt_date: l.receipt_date, receipt_no: l.receipt_no, purpose: l.purpose, amount: Number(l.amount).toFixed(2) })));
  }, [from]);

  const patch = (k, over) => setRows((rs) => rs.map((r) => (r.key === k ? { ...r, ...over } : r)));
  async function addFiles(list) {
    const files = [...list]; setMsg('');
    const room = MAX_LINES - rows.length;
    if (files.length > room) setMsg(`A form has room for ${MAX_LINES} receipts. ${room > 0 ? `Added the first ${room}.` : 'Remove one to add another.'}`);
    for (const f0 of files.slice(0, Math.max(room, 0))) {
      if (!ACCEPTED_TYPES.includes(f0.type) && !/\.(pdf|jpe?g|png|heic|webp)$/i.test(f0.name)) { setMsg(`${f0.name}: use a PDF, JPG, PNG or HEIC file.`); continue; }
      if (f0.size > MAX_FILE_MB * 1024 * 1024) { setMsg(`${f0.name} is bigger than ${MAX_FILE_MB} MB.`); continue; }
      const row = blank({ reading: true }); setRows((rs) => [...rs, row]);
      (async () => {
        try {
          const f = await normaliseImage(f0);
          const up = await api.uploadFile(f); patch(row.key, { file: up });
          try {
            const r = await api.extractReceipt(up.path, f0.name);
            patch(row.key, { reading: false, receipt_date: r.receipt_date || '', receipt_no: r.receipt_no || '', purpose: r.purpose || '', amount: r.amount ? Number(r.amount).toFixed(2) : '', conf: r.confidence || {} });
          } catch (x) { patch(row.key, { reading: false, readErr: x.message }); }
        } catch (x) { setRows((rs) => rs.filter((r) => r.key !== row.key)); setMsg(`${f0.name}: ${x.message}`); }
      })();
    }
  }
  const lines = rows.map((r) => ({ receipt_date: r.receipt_date, receipt_no: r.receipt_no, purpose: r.purpose, amount: r.amount, receipt_path: r.file?.path }));
  const v = validateRequest({ lines, requestorId: user.id, approverId, hasSignature: !!sig }, { today });
  const ap = approvers.find((a) => a.id === approverId);
  const total = totalOfLines(lines);
  const request = { request_date: today, requestor_name: user.full_name, requestor_department: user.department || '', approver_name: ap?.full_name || '', total, status: 'Awaiting approval' };
  const sheetSigs = sig ? [{ role: 'requestor', signer_name: user.full_name, designation: user.designation || '', signature_png: sig, signed_at: new Date().toISOString() }] : [];
  const e = (i, k) => (tried ? v.lineErrors[i]?.[k] : undefined);
  const low = (r, k) => r.conf[k] !== undefined && r.conf[k] < 0.8;

  async function submit() {
    setTried(true); setErr('');
    if (!v.ok || rows.some((r) => r.reading)) return;
    setBusy(true);
    try {
      const res = await api.createRequest({ lines, approver_id: approverId, supersedes_id: from?.request.id });
      setSent(res.request); onSent();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }

  if (sent) return (
    <Card style={{ display: 'grid', gap: 12, maxWidth: 560, margin: '0 auto' }} data-testid="sent">
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: C.ok }}><CheckCircle2 aria-hidden /><h1 style={{ fontSize: 22, color: C.ink }}>Sent for approval</h1></div>
      <p style={{ margin: 0 }}><b>{sent.pcrf_no}</b> for <b className="tabular">{rm(sent.total)}</b> is signed with your saved signature and waiting for <b>{sent.approver_name}</b>. {sent.approver_name.split(' ')[0]} has been emailed.</p>
      <p style={{ margin: 0, color: C.ink2 }}>When it is approved you will be told. Then download and print the approval pack, take it to Finance for the P.C.V., and upload the P.C.V. here.</p>
      <div className="row-wrap"><Button onClick={() => go('request', sent.id)}>View request</Button><Button kind="ghost" onClick={() => go('home')}>Home</Button></div>
    </Card>);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div><h1 style={{ fontSize: 26 }}>{from ? `Fix and send again (${from.request.pcrf_no})` : 'New petty cash request'}</h1>
        <p style={{ margin: '4px 0 0', color: C.ink2 }}>Upload your receipts. Tunai fills in the Petty Cash Request Form. When you click Send, it is signed with your saved signature and goes to your approver.</p></div>
      {from && <Notice tone="warn">{from.request.approver_name} rejected {from.request.pcrf_no}: “{from.request.reject_reason}”. Check each receipt, change what is needed, then send it again. The rejected form stays on record.</Notice>}
      {!profileOk && <Notice tone="warn">Add your designation and department in <button onClick={() => go('profile')} style={{ background: 'none', border: 0, padding: 0, color: C.brand, textDecoration: 'underline', fontWeight: 600 }}>Profile</button> first. They are printed on the form next to your signature.</Notice>}

      <Card style={{ display: 'grid', gap: 14 }}>
        <h2 style={{ fontSize: 18 }}>1. Receipts <span style={{ color: C.ink2, fontWeight: 400, fontSize: 14 }}>({rows.length} of {MAX_LINES})</span></h2>
        <div role="button" tabIndex={0} aria-label="Add receipts" onClick={() => input.current.click()} onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && input.current.click()}
          onDragOver={(ev) => ev.preventDefault()} onDrop={(ev) => { ev.preventDefault(); addFiles(ev.dataTransfer.files); }}
          style={{ border: `2px dashed ${C.line}`, borderRadius: 14, padding: '22px 12px', textAlign: 'center', cursor: 'pointer', background: C.brandSoft }}>
          <UploadCloud size={28} color={C.brand} aria-hidden /><div style={{ fontWeight: 600, marginTop: 6 }}>Tap to add receipts, or drop them here</div>
          <div style={{ color: C.ink2, fontSize: 13 }}>Photo or PDF, up to {MAX_FILE_MB} MB each. Each receipt up to {rm(MAX_PER_CLAIM)}.</div>
        </div>
        <input ref={input} data-testid="receipt-input" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,image/*,application/pdf" style={{ display: 'none' }} onChange={(ev) => { addFiles(ev.target.files); ev.target.value = ''; }} />
        {msg && <Notice tone="warn">{msg}</Notice>}
        {tried && v.errors.lines && <Notice tone="bad">{v.errors.lines}</Notice>}
        {rows.map((r, i) => (
          <div key={r.key} data-testid="receipt-row" style={{ border: `1px solid ${C.line}`, borderRadius: 14, padding: 12, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', minWidth: 0 }}>
                <Badge>{i + 1}</Badge><FileText size={16} aria-hidden /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.file?.name || 'Uploading…'}</span>
                {r.reading && <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', color: C.ink2, fontSize: 13 }}><Loader2 size={14} className="spin" aria-hidden /> Reading…</span>}
              </div>
              <button aria-label={`Remove receipt ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} style={{ minWidth: 44, minHeight: 44, border: 0, background: 'none', color: C.danger }}><Trash2 size={18} /></button>
            </div>
            {r.readErr && <Notice tone="warn">{r.readErr}</Notice>}
            {!r.reading && !r.readErr && Object.keys(r.conf).length > 0 && <div style={{ color: C.ink2, fontSize: 13, display: 'flex', gap: 6, alignItems: 'center' }}><ScanLine size={14} aria-hidden /> Read from the receipt. Check each field.</div>}
            <div className="grid2">
              <Field label="Date of receipt" id={`d${r.key}`} error={e(i, 'receipt_date')} hint={low(r, 'date') ? `Check this one: the scan was only ${Math.round(r.conf.date * 100)}% sure.` : undefined}><input id={`d${r.key}`} type="date" value={r.receipt_date} max={today} onChange={(ev) => patch(r.key, { receipt_date: ev.target.value })} /></Field>
              <Field label="Receipt No" id={`n${r.key}`} error={e(i, 'receipt_no')} hint={low(r, 'receipt_no') ? 'Check this one: the scan was not sure.' : undefined}><input id={`n${r.key}`} value={r.receipt_no} onChange={(ev) => patch(r.key, { receipt_no: ev.target.value })} /></Field>
              <Field label="Purpose" id={`p${r.key}`} error={e(i, 'purpose')}><input id={`p${r.key}`} value={r.purpose} onChange={(ev) => patch(r.key, { purpose: ev.target.value })} /></Field>
              <Field label="Amount (RM)" id={`a${r.key}`} error={e(i, 'amount')}><input id={`a${r.key}`} inputMode="decimal" value={r.amount} onChange={(ev) => patch(r.key, { amount: ev.target.value.replace(/[^0-9.]/g, '') })} /></Field>
            </div>
            {e(i, 'file') && <span role="alert" style={{ color: C.danger, fontSize: 13 }}>{e(i, 'file')}</span>}
          </div>))}
        {v.warnings.length > 0 && rows.length > 0 && <Notice tone="warn">{v.warnings[0]}</Notice>}
      </Card>

      <Card style={{ display: 'grid', gap: 12 }}>
        <h2 style={{ fontSize: 18 }}>2. Who approves?</h2>
        <Field label="Approver" id="ap" error={tried ? v.errors.approver : undefined} hint="Your Head of Department. It cannot be you.">
          <select id="ap" value={approverId} onChange={(ev) => setApproverId(ev.target.value)}>
            <option value="">Choose…</option>{approvers.map((a) => <option key={a.id} value={a.id}>{a.full_name}{a.designation ? ` · ${a.designation}` : ''}</option>)}
          </select>
        </Field>
        {approvers.length === 0 && <Notice tone="warn">No approvers are set up yet. An administrator can mark people as approvers in Manage.</Notice>}
      </Card>

      <Card style={{ display: 'grid', gap: 12 }}>
        <h2 style={{ fontSize: 18 }}>3. Check the form and send</h2>
        <PcrfSheet request={request} lines={lines.filter((l) => l.amount || l.receipt_no || l.purpose)} sigs={sheetSigs} preview />
        {profileOk && !sig && <SignatureSetup user={user} reloadUser={reloadUser} />}
        {sig && <p style={{ margin: 0, color: C.ink2 }} data-testid="sign-on-send">Clicking <b>Send</b> signs this form with your saved signature. <button onClick={() => go('profile')} style={{ background: 'none', border: 0, padding: 0, color: C.brand, textDecoration: 'underline', fontWeight: 600 }}>Change it in Profile</button></p>}
        {tried && v.errors.signature && <span role="alert" style={{ color: C.danger, fontSize: 13 }}>Create your signature first, then send.</span>}
        {err && <Notice tone="bad">{err}</Notice>}
        <div><Button onClick={submit} busy={busy} disabled={!profileOk || !sig || rows.some((r) => r.reading)}>Send for approval · {rm(total)}</Button></div>
      </Card>
    </div>
  );
}
