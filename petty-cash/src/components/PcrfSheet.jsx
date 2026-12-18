import { LOGO_PNG } from '../lib/logo.js';
import React from 'react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { MAX_LINES } from '../lib/constants.js';

const stamp = (iso) => {
  const t = new Date(new Date(iso).getTime() + 8 * 3600e3), p = (n) => String(n).padStart(2, '0');
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${p(t.getUTCDate())}-${M[t.getUTCMonth()]}-${t.getUTCFullYear()} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}(UTC+08:00)`;
};
const cell = { border: '1px solid #8c8c8c', padding: '6px 8px', verticalAlign: 'top' };

// The Petty Cash Request Form as shown on screen (paper-white on purpose: it mirrors the printed form).
// `preview` = not sent yet. The same layout is drawn as a PDF on the server for filing.
export default function PcrfSheet({ request, lines, sigs = [], preview }) {
  const sig = (role) => sigs.find((s) => s.role === role);
  const apFallback = request.status === 'Rejected' ? 'Rejected' : request.status === 'Voided' ? 'Voided' : preview ? 'Waiting for approval' : `Awaiting ${request.approver_name}`;
  return (
    <div data-testid="pcrf-sheet" style={{ background: '#fff', color: '#1a1a1a', border: `1px solid ${C.line}`, borderRadius: 8, padding: 'clamp(12px,3vw,28px)', fontSize: 13, position: 'relative', overflow: 'hidden' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, borderBottom: '1.5px solid #1a1a1a', paddingBottom: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <img src={LOGO_PNG} alt="PFMSB logo" width={40} style={{ height: 'auto' }} />
          <div><div style={{ fontWeight: 700 }}>PR1MA FACILITIES MANAGEMENT SDN BHD</div>
            <div style={{ fontSize: 11, color: '#555' }}>Level 3, Block F, No. 2, Jalan PJU 1A/7A, Oasis Square,<br />Oasis Damansara, 47301 Petaling Jaya, Selangor</div></div></div>
        <div style={{ textAlign: 'right' }}><div style={{ fontWeight: 700, fontSize: 16 }}>PETTY CASH REQUEST FORM</div>
          <div style={{ color: '#555' }}>{request.pcrf_no || '(not numbered yet)'}</div>{preview && <div style={{ color: '#b3261e', fontWeight: 700 }}>PREVIEW · not sent yet</div>}</div>
      </div>
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 12px', margin: '12px 0' }}>
        <dt style={{ fontWeight: 700 }}>Date Request</dt><dd style={{ margin: 0 }}>{fmtDate(request.request_date)}</dd>
        <dt style={{ fontWeight: 700 }}>Requestor</dt><dd style={{ margin: 0 }}>{request.requestor_name}</dd>
        <dt style={{ fontWeight: 700 }}>Department</dt><dd style={{ margin: 0 }}>{request.requestor_department}</dd>
      </dl>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 460 }}>
          <thead><tr style={{ background: '#e6eeec' }}>{['No.', 'Date of receipt', 'Receipt No', 'Purpose', 'Amount (RM)'].map((h, i) => <th key={h} style={{ ...cell, textAlign: i === 4 ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
          <tbody>
            {Array.from({ length: MAX_LINES }, (_, i) => { const l = lines[i]; return (
              <tr key={i} style={{ height: 30 }}><td style={{ ...cell, color: l ? 'inherit' : '#999' }}>{i + 1}</td><td style={cell}>{l?.receipt_date ? fmtDate(l.receipt_date) : ''}</td><td style={cell}>{l?.receipt_no}</td><td style={cell}>{l?.purpose}</td>
                <td style={{ ...cell, textAlign: 'right' }} className="tabular">{l && Number(l.amount) ? Number(l.amount).toLocaleString('en-MY', { minimumFractionDigits: 2 }) : ''}</td></tr>); })}
            <tr style={{ background: '#e6eeec', fontWeight: 700 }}><td colSpan={4} style={{ ...cell, textAlign: 'right' }}>TOTAL (RM)</td><td style={{ ...cell, textAlign: 'right' }} data-testid="pcrf-total" className="tabular">{Number(request.total).toLocaleString('en-MY', { minimumFractionDigits: 2 })}</td></tr>
          </tbody>
        </table>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 0, marginTop: 16, border: '1px solid #8c8c8c' }}>
        {[['Requested by:', sig('requestor'), preview ? 'Signs when you send it' : ''], ['Approved by:', sig('approver'), apFallback]].map(([title, s, fb]) => (
          <div key={title} style={{ borderRight: '1px solid #8c8c8c', minHeight: 150 }}>
            <div style={{ background: '#e6eeec', padding: '5px 8px', fontWeight: 700, borderBottom: '1px solid #8c8c8c' }}>{title}</div>
            <div style={{ padding: 8 }}>
              {s ? (<>
                <img src={s.signature_png} alt={`${s.signer_name}'s signature`} style={{ height: 52, maxWidth: '100%', objectFit: 'contain', display: 'block' }} />
                <div style={{ fontSize: 10.5, color: '#666', margin: '6px 0' }}>{s.signer_name} {stamp(s.signed_at)}</div>
                <div><b>Name</b> : {s.signer_name}</div><div><b>Designation</b> : {s.designation}</div><div><b>Date</b> : {fmtDate(new Date(new Date(s.signed_at).getTime() + 8 * 3600e3).toISOString())}</div>
              </>) : <div style={{ color: '#777', paddingTop: 20, fontSize: 15 }}>{fb}{title.startsWith('Approved') && preview && <div style={{ fontSize: 13, marginTop: 6 }}>Approver: {request.approver_name}</div>}</div>}
            </div>
          </div>))}
      </div>
      <div style={{ marginTop: 14, fontSize: 12 }}><b>Notes:</b><br />1. Claimant CANNOT be the same person as the approver.<br />2. Claimant must obtain approval from Head of Department and/or Head of Finance.<br />3. Petty Cash claim must not exceed RM250.00 per transaction.<br />4. Receipt MUST be attached.</div>
      {['Rejected', 'Voided'].includes(request.status) && <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', fontSize: 'clamp(40px,12vw,96px)', fontWeight: 800, color: 'rgba(200,40,30,.16)', transform: 'rotate(-24deg)' }}>{request.status.toUpperCase()}</div>}
    </div>
  );
}
