import React, { useMemo, useState } from 'react';
import { Search, ChevronRight } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { nextAction } from '../lib/pcrf.js';
import { Card, Button, Empty, StatusBadge } from '../components/ui.jsx';

const STATUSES = ['Awaiting approval', 'Approved', 'PCV received', 'Closed', 'Rejected', 'Voided'];
export default function Requests({ requests, user, go }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const rows = useMemo(() => requests.filter((r) => (status === 'all' || r.status === status) &&
    (!q || [r.pcrf_no, r.requestor_name, r.approver_name, r.pcv_ref].join(' ').toLowerCase().includes(q.toLowerCase()))), [requests, q, status]);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row-wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}><h1 style={{ fontSize: 26 }}>Requests</h1><Button onClick={() => go('new')}>New request</Button></div>
      <div className="row-wrap">
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={16} aria-hidden style={{ position: 'absolute', left: 12, top: 14, color: C.ink2 }} />
          <input aria-label="Search requests" placeholder="Search PCRF, name or P.C.V." value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto', minWidth: 160 }}>
          <option value="all">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <Card style={{ padding: 8 }}>
        {rows.length === 0 ? <Empty title="No requests" hint={q || status !== 'all' ? 'Try a different search or status.' : 'Upload your receipts to make the first one.'} action={!q && status === 'all' && <Button onClick={() => go('new')}>New request</Button>} /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl"><thead><tr><th>PCRF</th><th className="hide-sm">Date</th><th>Requestor</th><th className="num">Total</th><th>Status</th><th className="hide-sm">Next</th><th /></tr></thead>
              <tbody>{rows.map((r) => { const a = nextAction(r, user.id); return (
                <tr key={r.id} style={{ opacity: r.status === 'Voided' ? 0.55 : 1 }}>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{r.pcrf_no}</td><td className="hide-sm" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.request_date)}</td><td>{r.requestor_name}<div style={{ color: C.ink2, fontSize: 13 }}>→ {r.approver_name}</div></td>
                  <td className="num tabular" style={{ whiteSpace: 'nowrap' }}>{rm(r.total)}</td><td><StatusBadge status={r.status} /></td>
                  <td className="hide-sm" style={{ color: a.who === 'you' ? C.ink : C.ink2, fontWeight: a.who === 'you' ? 600 : 400 }}>{a.label}</td>
                  <td><button aria-label={`Open ${r.pcrf_no}`} onClick={() => go('request', r.id)} style={{ minWidth: 44, minHeight: 44, border: 0, background: 'none', color: C.brand }}><ChevronRight size={20} /></button></td>
                </tr>); })}</tbody></table>
          </div>)}
      </Card>
    </div>
  );
}
