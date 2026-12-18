import React, { useMemo, useState } from 'react';
import { Download, Search, Ban } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { toCSV } from '../lib/csv.js';
import { Card, Button, Empty, Badge, Notice } from '../components/ui.jsx';
import * as api from '../lib/backend.js';

const TYPE = { claim: 'Claim', topup: 'Top-up', opening: 'Opening' };
export default function Book({ entries, reload, go, canVoid = false }) {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [voiding, setVoiding] = useState(null);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const rows = useMemo(() => entries.filter((e) => (type === 'all' || e.entry_type === type) &&
    (!q || [e.pcv_ref, e.payee, e.purpose, e.merchant].join(' ').toLowerCase().includes(q.toLowerCase()))), [entries, q, type]);
  const csv = () => {
    const text = toCSV(rows, [{ label: 'Date', get: (r) => r.entry_date }, { label: 'Type', get: (r) => TYPE[r.entry_type] }, { label: 'PCV Ref', get: (r) => r.pcv_ref }, { label: 'Payee', get: (r) => r.payee },
      { label: 'Purpose', get: (r) => r.purpose }, { label: 'Amount (RM)', get: (r) => r.amount }, { label: 'Status', get: (r) => r.status }]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'petty-cash-book.csv'; a.click();
  };
  async function doVoid() {
    setErr('');
    try { await api.voidEntry(voiding.id, reason); setVoiding(null); setReason(''); await reload(); } catch (x) { setErr(x.message); }
  }
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row-wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 26 }}>Petty cash book</h1>
        <Button kind="ghost" onClick={csv} disabled={!rows.length}><Download size={16} aria-hidden />Export CSV</Button>
      </div>
      {!canVoid && <Notice>You can read the book as an approver. Only Finance or an administrator can void entries or record top-ups.</Notice>}
      <div className="row-wrap">
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={16} aria-hidden style={{ position: 'absolute', left: 12, top: 14, color: C.ink2 }} />
          <input aria-label="Search the book" placeholder="Search P.C.V., name or purpose" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        <select aria-label="Type" value={type} onChange={(e) => setType(e.target.value)} style={{ width: 'auto', minWidth: 140 }}>
          <option value="all">All entries</option><option value="claim">Claims</option><option value="topup">Top-ups</option><option value="opening">Opening</option>
        </select>
      </div>
      <Card style={{ padding: 8 }}>
        {rows.length === 0 ? <Empty title="Nothing matches" hint={q ? 'Try a different search.' : 'Entries appear here once a PCV is posted or a top-up is recorded.'} action={!q && <Button onClick={() => go('new')}>New request</Button>} /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl"><thead><tr><th>Date</th><th>Type</th><th>P.C.V.</th><th>Payee / purpose</th><th className="num">Amount</th><th>Status</th>{canVoid && <th><span className="sr-only" style={{ position: 'absolute', left: -9999 }}>Actions</span></th>}</tr></thead>
              <tbody>{rows.map((e) => (
                <tr key={e.id} style={{ opacity: e.status === 'Voided' ? 0.55 : 1 }}>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(e.entry_date)}</td><td>{TYPE[e.entry_type]}</td><td>{e.pcv_ref}</td>
                  <td><div style={{ fontWeight: 600 }}>{e.payee}</div>{e.purpose && <div style={{ color: C.ink2, fontSize: 13 }}>{e.purpose}</div>}{e.void_reason && <div style={{ color: C.danger, fontSize: 13 }}>Voided: {e.void_reason}</div>}</td>
                  <td className="num tabular" style={{ whiteSpace: 'nowrap', color: e.entry_type === 'claim' ? C.ink : C.ok }}>{e.entry_type === 'claim' ? '−' : '+'}{rm(e.amount)}</td>
                  <td>{e.status === 'Voided' ? <Badge tone="bad">Voided</Badge> : e.sync_status === 'synced' ? <Badge tone="ok">Posted</Badge> : <Badge tone="warn">Sync pending</Badge>}</td>
                  {canVoid && <td>{e.status !== 'Voided' && !e.request_id && <button aria-label={`Void ${e.pcv_ref || e.payee}`} onClick={() => { setVoiding(e); setErr(''); }} style={{ minWidth: 44, minHeight: 44, border: 0, background: 'none', color: C.danger }}><Ban size={18} /></button>}</td>}
                </tr>))}</tbody></table>
          </div>)}
      </Card>
      {voiding && (
        <div role="dialog" aria-modal="true" aria-label="Void entry" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'grid', placeItems: 'center', padding: 16, zIndex: 20 }}>
          <Card style={{ width: '100%', maxWidth: 420, display: 'grid', gap: 12 }}>
            <h2 style={{ fontSize: 18 }}>Void {voiding.pcv_ref || voiding.payee}?</h2>
            <p style={{ margin: 0, color: C.ink2 }}>The entry stays in the history and stops counting toward the balance. This cannot be undone.</p>
            <textarea aria-label="Reason" rows={2} placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} />
            {err && <Notice tone="bad">{err}</Notice>}
            <div className="row-wrap"><Button kind="danger" onClick={doVoid}>Void entry</Button><Button kind="ghost" onClick={() => setVoiding(null)}>Cancel</Button></div>
          </Card>
        </div>)}
    </div>
  );
}
