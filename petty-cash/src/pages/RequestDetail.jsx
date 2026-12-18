import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Printer, FolderCheck, FileText, UploadCloud, Loader2, CheckCircle2, Ban, RefreshCw, Circle } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { STATUS, nextAction, validatePcv } from '../lib/pcrf.js';
import { ACCEPTED_TYPES, MAX_FILE_MB } from '../lib/constants.js';
import { normaliseImage } from '../lib/image.js';
import { Card, Field, Button, Notice, StatusBadge } from '../components/ui.jsx';
import PcrfSheet from '../components/PcrfSheet.jsx';
import SignatureSetup from '../components/SignatureSetup.jsx';
import * as api from '../lib/backend.js';

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' }) : '');

export default function RequestDetail({ id, user, summary, reload, reloadUser, go, flash }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const load = () => api.getRequest(id).then(setD).catch((x) => setErr(x.message));
  useEffect(() => { load(); }, [id]); // eslint-disable-line
  if (err && !d) return <Notice tone="bad">{err}</Notice>;
  if (!d) return <div style={{ textAlign: 'center', padding: 40 }}><Loader2 className="spin" /></div>;
  const { request: r, lines, sigs, entry } = d;
  const act = nextAction(r, user.id);
  const isMgr = user.role === 'admin';
  const done = async (fn, ok) => { setErr(''); setBusy('x'); try { const out = await fn(); await Promise.all([load(), reload()]); if (ok) flash(ok(out)); } catch (x) { setErr(x.message); } finally { setBusy(''); } };

  const packable = [STATUS.APPROVED, STATUS.PCV, STATUS.CLOSED].includes(r.status);
  const packCard = packable && (
    <Card style={{ display: 'grid', gap: 10 }} data-testid="pack-card">
      <h2 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}><Printer size={18} aria-hidden />Approval pack to print</h2>
      <p style={{ margin: 0, color: C.ink2 }}>One PDF with the signed PCRF and all {lines.length} receipt{lines.length === 1 ? '' : 's'}. {r.status === STATUS.APPROVED && r.requestor_id === user.id ? 'Print it and give it to Finance to get the P.C.V.' : 'It was made when the request was approved.'}</p>
      <div className="row-wrap" style={{ alignItems: 'center' }}>
        <Button data-testid="pack-btn" onClick={() => done(() => api.downloadApprovalPack(r.id), (out) => (out?.demo ? `Test mode: the live system downloads one PDF of ${out.pages} pages, the signed PCRF and the receipts.` : 'Pack downloaded. Print it and give it to Finance.'))} busy={!!busy}><Download size={16} aria-hidden />Download pack (PDF)</Button>
        {r.approval_pack_status === 'ok' && <span style={{ color: C.ok, display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 14 }}><FolderCheck size={16} aria-hidden />Filed in the SharePoint Petty Cash folder{r.approval_pack_link && !api.isDemo && <> · <a href={r.approval_pack_link} target="_blank" rel="noopener noreferrer">Open</a></>}</span>}
      </div>
      {r.approval_pack_status !== 'ok' && <Notice tone="warn">The pack could not be filed in SharePoint yet. You can still download and print it. <button onClick={() => done(() => api.refileApprovalPack(r.id), () => 'Filed in SharePoint.')} style={{ background: 'none', border: 0, padding: 0, color: C.brand, textDecoration: 'underline', fontWeight: 600 }}>Try again</button></Notice>}
    </Card>);

  const steps = [
    { label: 'Sent for approval', at: sigs.find((s) => s.role === 'requestor')?.signed_at, who: r.requestor_name },
    r.status === STATUS.REJECTED ? { label: 'Rejected', at: r.decided_at, who: r.approver_name, note: r.reject_reason, bad: true } : { label: 'Approved and signed', at: r.status === STATUS.AWAITING ? null : r.decided_at, who: r.approver_name },
    { label: 'PCV from Finance posted to the book', at: r.pcv_posted_at, who: r.pcv_ref ? `P.C.V. ${r.pcv_ref}` : '' },
    { label: 'Cash received, closed', at: r.cash_ack_at, who: r.requestor_name },
  ].filter((s) => !(r.status === STATUS.REJECTED && ['PCV from Finance posted to the book', 'Cash received, closed'].includes(s.label)));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div><button onClick={() => go('requests')} style={{ background: 'none', border: 0, padding: 0, color: C.ink2, display: 'inline-flex', gap: 6, alignItems: 'center', minHeight: 36 }}><ArrowLeft size={16} aria-hidden />Requests</button></div>
      <div className="row-wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <div><h1 style={{ fontSize: 26 }}>{r.pcrf_no} <span className="tabular" style={{ color: C.ink2, fontWeight: 400 }}>· {rm(r.total)}</span></h1>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}><StatusBadge status={r.status} /><span style={{ color: C.ink2 }}>{act.who === 'you' ? <b style={{ color: C.ink }}>Your turn: {act.label}</b> : act.label}</span></div></div>
        {!api.isDemo && <Button kind="ghost" onClick={() => done(() => api.downloadPcrf(r.id))}><Download size={16} aria-hidden />Download PCRF (PDF)</Button>}
      </div>
      {err && <Notice tone="bad">{err}</Notice>}
      {entry?.sync_status === 'failed' && (
        <Notice tone="warn">The PCV is recorded and the balance is updated, but the Excel book or filing did not finish. {isMgr || r.requestor_id === user.id ? <button onClick={() => done(() => api.retrySync(r.id), () => 'Sent again.')} style={{ background: 'none', border: 0, padding: 0, color: C.brand, textDecoration: 'underline', fontWeight: 600 }}>Try again</button> : 'An administrator can try again.'}</Notice>)}

      {act.key === 'decide' && <Decide r={r} user={user} done={done} reloadUser={reloadUser} go={go} />}
      {act.key === 'pcv' && packCard}
      {act.key === 'pcv' && <PcvForm r={r} user={user} summary={summary} done={done} />}
      {act.key === 'ack' && (
        <Card style={{ display: 'grid', gap: 10 }} data-testid="ack-card">
          <h2 style={{ fontSize: 18 }}>Confirm you received the cash</h2>
          <p style={{ margin: 0, color: C.ink2 }}>Finance should have given you <b className="tabular" style={{ color: C.ink }}>{rm(r.total)}</b> against P.C.V. {r.pcv_ref}. Confirming closes this request.</p>
          <div><Button onClick={() => done(() => api.acknowledgeCash(r.id), () => 'Thank you. This request is closed.')} busy={!!busy}><CheckCircle2 size={16} aria-hidden />I received {rm(r.total)}</Button></div>
        </Card>)}
      {act.key === 'resubmit' && (
        <Card style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ fontSize: 18 }}>This request was rejected</h2>
          <p style={{ margin: 0 }}>{r.approver_name}: “{r.reject_reason}”</p>
          <div><Button onClick={() => go('new', d)}>Fix it and send a new request</Button></div>
        </Card>)}
      {act.key !== 'pcv' && packCard}
      {r.status === STATUS.AWAITING && act.key === 'wait' && <Notice>Waiting for {r.approver_name} to sign. They have been emailed and see it in their list.</Notice>}
      {r.status === STATUS.APPROVED && act.key === 'wait' && <Notice>Approved. {r.requestor_name} will print the pack, take it to Finance and upload the P.C.V.</Notice>}
      {r.status === STATUS.PCV && act.key === 'wait' && <Notice>The PCV is posted. Waiting for {r.requestor_name} to confirm receiving the cash.</Notice>}

      <div className="grid2" style={{ alignItems: 'start' }}>
        <div style={{ gridColumn: '1 / -1' }}><PcrfSheet request={r} lines={lines} sigs={sigs} /></div>
        <Card><h2 style={{ fontSize: 18, marginBottom: 8 }}>Progress</h2>
          <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {steps.map((s) => (
              <li key={s.label} style={{ display: 'flex', gap: 10, opacity: s.at ? 1 : 0.55 }}>
                {s.at ? <CheckCircle2 size={18} color={s.bad ? C.danger : C.ok} aria-hidden /> : <Circle size={18} aria-hidden />}
                <div><div style={{ fontWeight: 600 }}>{s.label}</div><div style={{ color: C.ink2, fontSize: 13 }}>{s.at ? `${s.who} · ${when(s.at)}` : 'Not yet'}</div>{s.note && <div style={{ fontSize: 13 }}>“{s.note}”</div>}</div>
              </li>))}
          </ol>
          {r.status === STATUS.VOIDED && <Notice tone="bad" style={{ marginTop: 10 }}>Voided: {r.void_reason}</Notice>}
        </Card>
        <Card><h2 style={{ fontSize: 18, marginBottom: 8 }}>Receipts</h2>
          {lines.map((l) => (
            <div key={l.id} style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: `1px solid ${C.line}` }}>
              <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{l.line_no}. {l.receipt_no} · <span className="tabular">{rm(l.amount)}</span></div><div style={{ color: C.ink2, fontSize: 13 }}>{fmtDate(l.receipt_date)} · {l.purpose}</div></div>
              <OpenFile path={l.receipt_path} />
            </div>))}
          {r.pcv_path && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderTop: `1px solid ${C.line}` }}><div style={{ fontWeight: 600 }}>P.C.V. {r.pcv_ref}</div><OpenFile path={r.pcv_path} /></div>}
        </Card>
      </div>

      {isMgr && ![STATUS.VOIDED, STATUS.REJECTED].includes(r.status) && <VoidBox r={r} done={done} />}
    </div>
  );
}

function OpenFile({ path }) {
  const [busy, setBusy] = useState(false);
  if (api.isDemo) return null;
  return <Button kind="ghost" style={{ minHeight: 40 }} busy={busy} onClick={async () => { setBusy(true); try { window.open(await api.fileUrl(path), '_blank', 'noopener'); } finally { setBusy(false); } }}><FileText size={16} aria-hidden />Open</Button>;
}

function Decide({ r, user, done, reloadUser, go }) {
  const [mode, setMode] = useState('approve');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const profileOk = user.designation && user.department;
  const sig = user.signature_png; // drawn once on the profile; approving signs with it
  return (
    <Card style={{ display: 'grid', gap: 12 }} data-testid="decide-card">
      <h2 style={{ fontSize: 18 }}>Your decision</h2>
      <p style={{ margin: 0, color: C.ink2 }}>Check the receipts below. Remember: a request cannot exceed RM250.00 per receipt, and the receipt must be attached.</p>
      <div role="radiogroup" aria-label="Decision" className="row-wrap">
        <Button kind={mode === 'approve' ? 'primary' : 'ghost'} role="radio" aria-checked={mode === 'approve'} onClick={() => setMode('approve')}>Approve</Button>
        <Button kind={mode === 'reject' ? 'danger' : 'ghost'} role="radio" aria-checked={mode === 'reject'} onClick={() => setMode('reject')}>Reject</Button>
      </div>
      {mode === 'approve' ? (
        <>
          {!profileOk && <Notice tone="warn">Add your designation and department in <button onClick={() => go('profile')} style={{ background: 'none', border: 0, padding: 0, color: C.brand, textDecoration: 'underline', fontWeight: 600 }}>Profile</button> first. They are printed next to your signature.</Notice>}
          {profileOk && !sig && <SignatureSetup user={user} reloadUser={reloadUser} />}
          {sig && <p style={{ margin: 0, color: C.ink2 }} data-testid="sign-on-approve">Clicking <b>Approve</b> signs the form with your saved signature. <button onClick={() => go('profile')} style={{ background: 'none', border: 0, padding: 0, color: C.brand, textDecoration: 'underline', fontWeight: 600 }}>Change it in Profile</button></p>}
          <div><Button disabled={!profileOk || !sig} onClick={() => done(() => api.decideRequest({ id: r.id, decision: 'approve' }), () => 'Approved and signed. The requestor has been told.')}>Approve and sign</Button></div>
        </>
      ) : (
        <>
          <Field label="Reason (the requestor sees this)" id="rr" error={tried && reason.trim().length < 5 ? 'Give a reason (at least 5 characters).' : undefined}><textarea id="rr" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <div><Button kind="danger" onClick={() => { setTried(true); if (reason.trim().length < 5) return; done(() => api.decideRequest({ id: r.id, decision: 'reject', reason }), () => 'Rejected. The requestor has been told.'); }}>Reject request</Button></div>
        </>)}
    </Card>
  );
}

// Loose name match: same words in any order, ignoring case, BIN/BINTI and punctuation.
const nameWords = (n) => String(n || '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((w) => w && !['bin', 'binti', 'bte', 'b', 'a/l', 'al', 'ap'].includes(w));
function sameName(a, b) { const x = nameWords(a), y = nameWords(b); if (!x.length || !y.length) return true; const [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.every((w) => l.includes(w)); }

function PcvForm({ r, user, summary, done }) {
  const [file, setFile] = useState(null);
  const [f, setF] = useState({ pcv_ref: '', pcv_date: '', pcv_amount: '' });
  const [payTo, setPayTo] = useState('');
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const input = useRef();
  const today = api.getToday();
  async function pick(file0) {
    if (!file0) return;
    if (!ACCEPTED_TYPES.includes(file0.type) && !/\.(pdf|jpe?g|png|heic|webp)$/i.test(file0.name)) { setNote('Use a PDF, JPG, PNG or HEIC file.'); return; }
    if (file0.size > MAX_FILE_MB * 1024 * 1024) { setNote(`The file is bigger than ${MAX_FILE_MB} MB.`); return; }
    setNote(''); setReading(true);
    try {
      const up = await api.uploadFile(await normaliseImage(file0)); setFile(up);
      try { const x = await api.extractPcv(up.path, file0.name, { total: Number(r.total), payTo: r.requestor_name }); setPayTo(x.pay_to || ''); setF({ pcv_ref: x.pcv_ref || '', pcv_date: x.pcv_date || '', pcv_amount: x.amount ? Number(x.amount).toFixed(2) : '' }); }
      catch (x) { setNote(x.message); }
    } catch (x) { setNote(x.message); } finally { setReading(false); }
  }
  const v = validatePcv({ ...f }, r, { today });
  const low = r.total > summary.cashInHand;
  return (
    <Card style={{ display: 'grid', gap: 12 }} data-testid="pcv-card">
      <h2 style={{ fontSize: 18 }}>Upload the P.C.V. from Finance</h2>
      <ol style={{ margin: 0, paddingLeft: 20, color: C.ink2, display: 'grid', gap: 4 }}>
        <li>Print the approval pack above and give it to Finance.</li>
        <li>Finance gives you the Petty Cash Voucher. Take a photo or scan of it.</li>
        <li>Upload it here. The petty cash book is updated and Seha is told the new balance.</li>
      </ol>
      <div role="button" tabIndex={0} aria-label="Add the P.C.V. file" onClick={() => input.current.click()} onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && input.current.click()}
        style={{ border: `2px dashed ${C.line}`, borderRadius: 14, padding: '18px 12px', textAlign: 'center', cursor: 'pointer', background: C.brandSoft }}>
        {reading ? <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}><Loader2 className="spin" size={18} aria-hidden />Reading…</span> : <><UploadCloud size={26} color={C.brand} aria-hidden /><div style={{ fontWeight: 600 }}>{file ? file.name : 'Tap to add the P.C.V.'}</div></>}
      </div>
      <input ref={input} data-testid="pcv-input" type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,image/*,application/pdf" style={{ display: 'none' }} onChange={(ev) => { pick(ev.target.files[0]); ev.target.value = ''; }} />
      {note && <Notice tone="warn">{note}</Notice>}
      {payTo && !sameName(payTo, r.requestor_name) && <Notice tone="warn">The voucher is made out to “{payTo}”, but this request is from {r.requestor_name}. Check that it is the right voucher.</Notice>}
      {low && <Notice tone="warn">Petty cash left is {rm(summary.cashInHand)}, less than this request. Ask Finance for a top-up first.</Notice>}
      <div className="grid2">
        <Field label="P.C.V. number" id="pr" error={tried ? v.errors.pcv_ref : undefined}><input id="pr" value={f.pcv_ref} onChange={(e) => setF({ ...f, pcv_ref: e.target.value })} /></Field>
        <Field label="Voucher date" id="pd" error={tried ? v.errors.pcv_date : undefined}><input id="pd" type="date" max={today} value={f.pcv_date} onChange={(e) => setF({ ...f, pcv_date: e.target.value })} /></Field>
        <Field label="Amount on the voucher (RM)" id="pa" error={tried ? v.errors.pcv_amount : undefined} hint={`Must equal the approved total, ${rm(r.total)}.`}><input id="pa" inputMode="decimal" value={f.pcv_amount} onChange={(e) => setF({ ...f, pcv_amount: e.target.value.replace(/[^0-9.]/g, '') })} /></Field>
      </div>
      <div><Button disabled={reading} onClick={() => { setTried(true); if (!v.ok || !file) { if (!file) setNote('Add the P.C.V. file first.'); return; } done(() => api.postPcv({ id: r.id, pcv_ref: f.pcv_ref, pcv_date: f.pcv_date, pcv_amount: Number(f.pcv_amount), path: file.path }), () => 'PCV posted. The petty cash book is updated and Seha has been told the balance.'); }}>Post to petty cash book</Button></div>
    </Card>
  );
}

function VoidBox({ r, done }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  if (!open) return <div><Button kind="ghost" onClick={() => setOpen(true)}><Ban size={16} aria-hidden />Void this request…</Button></div>;
  return (
    <Card style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
      <h2 style={{ fontSize: 18 }}>Void {r.pcrf_no}?</h2>
      <p style={{ margin: 0, color: C.ink2 }}>It stays in the history. {r.ledger_entry_id ? 'Its entry in the petty cash book is voided too, and the money goes back into the balance.' : ''} This cannot be undone.</p>
      <Field label="Reason" id="vr" error={tried && reason.trim().length < 5 ? 'Give a reason (at least 5 characters).' : undefined}><textarea id="vr" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="row-wrap"><Button kind="danger" onClick={() => { setTried(true); if (reason.trim().length >= 5) done(() => api.voidRequest(r.id, reason), () => 'Request voided.'); }}>Void request</Button><Button kind="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </Card>
  );
}
