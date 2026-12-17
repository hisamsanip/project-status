import React, { useRef, useState } from 'react';
import { UploadCloud, FileText, CheckCircle2, ScanLine, RefreshCw } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { ACCEPTED_TYPES, MAX_FILE_MB, MAX_PER_CLAIM } from '../lib/constants.js';
import { rm } from '../lib/format.js';
import { balanceAfter } from '../lib/balance.js';
import { validateClaim } from '../lib/validate.js';
import { Card, Field, Button, Notice, Badge } from '../components/ui.jsx';
import BalanceCard from '../components/BalanceCard.jsx';
import * as api from '../lib/backend.js';

const EMPTY = { voucher_date: '', pcv_ref: '', claimant: '', merchant: '', receipt_no: '', purpose: '', amount: '', approved_by: '' };

export default function NewClaim({ user, summary, onPosted, go }) {
  const [step, setStep] = useState('upload'); // upload | reading | review | done
  const [file, setFile] = useState(null);
  const [f, setF] = useState(EMPTY);
  const [conf, setConf] = useState({});
  const [readErr, setReadErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [subErr, setSubErr] = useState('');
  const [tried, setTried] = useState(false);
  const [result, setResult] = useState(null);
  const input = useRef();
  const today = api.getToday();

  async function pick(file0) {
    if (!file0) return;
    if (!ACCEPTED_TYPES.includes(file0.type) && !/\.(pdf|jpe?g|png|heic|webp)$/i.test(file0.name)) { setReadErr('Use a PDF, JPG, PNG or HEIC file.'); return; }
    if (file0.size > MAX_FILE_MB * 1024 * 1024) { setReadErr(`The file is bigger than ${MAX_FILE_MB} MB.`); return; }
    setReadErr(''); setStep('reading');
    try {
      const up = await api.uploadVoucher(file0);
      setFile(up);
      try {
        const r = await api.extractVoucher(up.path, file0.name);
        setF({ ...EMPTY, voucher_date: r.voucher_date || '', pcv_ref: r.pcv_ref || '', merchant: r.merchant || '', receipt_no: r.receipt_no || '', purpose: r.purpose || '',
          amount: r.amount ? Number(r.amount).toFixed(2) : '', claimant: r.claimant_hint || user.full_name, approved_by: '' });
        setConf(r.confidence || {});
      } catch (x) {
        setReadErr(x.message); setF({ ...EMPTY, claimant: user.full_name }); setConf({});
      }
      setStep('review');
    } catch (x) { setReadErr(x.message); setStep('upload'); }
  }
  const v = validateClaim({ ...f, amount: f.amount }, { cashInHand: summary?.cashInHand ?? 0, today, hasFile: !!file });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const err = (k) => (tried ? v.errors[k] : undefined);
  const low = (k) => conf[k] !== undefined && conf[k] < 0.8;
  const hint = (k, t) => (low(k) ? `Check this one: the scan was only ${Math.round(conf[k] * 100)}% sure.` : t);

  async function submit(e) {
    e.preventDefault(); setTried(true); setSubErr('');
    if (!v.ok) return;
    setBusy(true);
    try {
      const r = await api.submitClaim({ ...f, amount: Number(f.amount), path: file.path, file_name: file.name });
      setResult(r); setStep('done'); onPosted();
    } catch (x) { setSubErr(x.message); } finally { setBusy(false); }
  }
  const reset = () => { setStep('upload'); setFile(null); setF(EMPTY); setConf({}); setReadErr(''); setTried(false); setResult(null); setSubErr(''); };

  if (step === 'done') {
    const r = result;
    return (
      <div style={{ display: 'grid', gap: 16, maxWidth: 560, margin: '0 auto' }}>
        <Card>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: C.ok }}><CheckCircle2 /><h2 style={{ color: C.ink }}>Claim posted</h2></div>
          <p style={{ color: C.ink2 }}>{r.entry.payee} · P.C.V. {r.entry.pcv_ref} · <b className="tabular" style={{ color: C.ink }}>{rm(r.entry.amount)}</b></p>
          <ul style={{ paddingLeft: 18, lineHeight: 1.7 }}>
            <li>Filed in the petty cash folder {r.sync.excel === 'ok' ? <Badge tone="ok">Done</Badge> : <Badge tone="warn">Pending. Finance will retry.</Badge>}</li>
            <li>Row added to the Petty Cash Book {r.sync.excel === 'ok' ? <Badge tone="ok">Done</Badge> : <Badge tone="warn">Pending</Badge>}</li>
            <li>Seha told, with the balance {r.sync.seha === 'ok' ? <Badge tone="ok">Done</Badge> : <Badge tone="warn">Pending</Badge>}</li>
          </ul>
          <div className="tabular" style={{ color: C.ink2 }}>Balance: {rm(r.balanceBefore)} → <b style={{ color: C.ink }}>{rm(r.balance.cashInHand)}</b></div>
        </Card>
        <div className="row-wrap"><Button onClick={reset}>Add another voucher</Button><Button kind="ghost" onClick={() => go('claims')}>See my claims</Button></div>
      </div>
    );
  }
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>New claim</h1>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: 16 }}>
          {step === 'upload' && (
            <Card>
              <div role="button" tabIndex={0} aria-label="Upload voucher" onClick={() => input.current.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current.click()}
                onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
                style={{ border: `2px dashed ${C.line}`, borderRadius: 14, padding: '36px 16px', textAlign: 'center', cursor: 'pointer' }}>
                <UploadCloud size={36} color={C.brand} aria-hidden />
                <div style={{ fontWeight: 600, marginTop: 8 }}>Drop the voucher here, or tap to choose</div>
                <div style={{ color: C.ink2, fontSize: 13, marginTop: 4 }}>PDF, JPG, PNG or HEIC, up to {MAX_FILE_MB} MB. One voucher per file.</div>
                <div style={{ color: C.ink2, fontSize: 13 }}>Tip: name the file <code>92200027_receipt.pdf</code> and the P.C.V. number is filled in for you.</div>
              </div>
              <input ref={input} data-testid="file" type="file" accept=".pdf,image/*" capture={undefined} hidden onChange={(e) => pick(e.target.files[0])} />
              {readErr && <Notice tone="bad" style={{ marginTop: 12 }}>{readErr}</Notice>}
            </Card>
          )}
          {step === 'reading' && (
            <Card style={{ textAlign: 'center', padding: 40 }} aria-live="polite">
              <ScanLine size={40} color={C.brand} className="spin" style={{ animationDuration: '2.5s' }} aria-hidden />
              <h2 style={{ marginTop: 10 }}>Reading your voucher…</h2>
              <p style={{ color: C.ink2 }}>This takes a few seconds. You will check every field before anything is posted.</p>
            </Card>
          )}
          {step === 'review' && file && (
            <Card>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}><FileText size={18} aria-hidden /><b style={{ overflowWrap: 'anywhere' }}>{file.name}</b>
                <button onClick={reset} style={{ marginLeft: 'auto', background: 'none', border: 0, color: C.brand, fontWeight: 600, display: 'flex', gap: 4, alignItems: 'center', minHeight: 44 }}><RefreshCw size={14} />Change file</button></div>
              {file.type?.startsWith('image/') ? <img src={file.previewUrl} alt="Uploaded voucher" style={{ width: '100%', maxHeight: 420, objectFit: 'contain', borderRadius: 10, background: C.mist }} />
                : <object data={file.previewUrl} type="application/pdf" aria-label="Uploaded voucher" style={{ width: '100%', height: 420, borderRadius: 10 }}><p style={{ color: C.ink2 }}>PDF preview is not available here. The file is attached.</p></object>}
            </Card>
          )}
          <BalanceCard s={summary} compact />
        </div>

        {step === 'review' && (
          <form onSubmit={submit} noValidate>
            <Card style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ fontSize: 20 }}>Check the details</h2>
              {readErr ? <Notice tone="warn">{readErr}</Notice> : <Notice>Read from your voucher. Correct anything that looks wrong.</Notice>}
              <div className="grid2">
                <Field label="Voucher date" id="vd" error={err('voucher_date')} hint={hint('date')}><input id="vd" type="date" max={today} value={f.voucher_date} onChange={set('voucher_date')} aria-invalid={!!err('voucher_date')} /></Field>
                <Field label="P.C.V. number" id="pc" error={err('pcv_ref')} hint={hint('pcv_ref', 'Printed on the voucher')}><input id="pc" value={f.pcv_ref} onChange={set('pcv_ref')} inputMode="numeric" aria-invalid={!!err('pcv_ref')} /></Field>
              </div>
              <Field label="Claimant (paid back to)" id="cl" error={err('claimant')}><input id="cl" value={f.claimant} onChange={set('claimant')} aria-invalid={!!err('claimant')} /></Field>
              <div className="grid2">
                <Field label="Shop or supplier" id="mc" hint={hint('merchant')}><input id="mc" value={f.merchant} onChange={set('merchant')} /></Field>
                <Field label="Receipt no." id="rn"><input id="rn" value={f.receipt_no} onChange={set('receipt_no')} /></Field>
              </div>
              <Field label="What was it for?" id="pu" error={err('purpose')}><textarea id="pu" rows={2} value={f.purpose} onChange={set('purpose')} aria-invalid={!!err('purpose')} /></Field>
              <Field label="Amount (RM)" id="am" error={err('amount')} hint={hint('amount', `Maximum ${rm(MAX_PER_CLAIM)} per claim`)}>
                <input id="am" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^0-9.]/g, '') })} aria-invalid={!!err('amount')} />
              </Field>
              <Field label="Approved by (Head of Department or Finance)" id="ab" error={err('approved_by')} hint="Must be someone other than the claimant">
                <input id="ab" value={f.approved_by} onChange={set('approved_by')} aria-invalid={!!err('approved_by')} />
              </Field>
              {v.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
              {Number(f.amount) > 0 && !v.errors.amount && (
                <div className="tabular" style={{ color: C.ink2 }}>Balance after this claim: <b style={{ color: C.ink }}>{rm(balanceAfter(summary.cashInHand, Number(f.amount)))}</b></div>
              )}
              {tried && !v.ok && <Notice tone="bad">Fix the {Object.keys(v.errors).length} highlighted item{Object.keys(v.errors).length > 1 ? 's' : ''} above.</Notice>}
              {subErr && <Notice tone="bad">{subErr}</Notice>}
              <Button busy={busy} type="submit">Submit claim</Button>
              <div style={{ color: C.ink2, fontSize: 13 }}>Submitting files the voucher in SharePoint, adds a row to the Petty Cash Book and tells Seha.</div>
            </Card>
          </form>
        )}
      </div>
    </div>
  );
}
