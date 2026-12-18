import React from 'react';
import { ChevronRight, PenLine } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { STATUS } from '../lib/pcrf.js';
import { Card, Empty, StatusBadge } from '../components/ui.jsx';

// For people marked as Approvers: what is waiting for my signature, and what I have already decided.
// Uses only the requests this person is allowed to read, so it needs no extra permission.
export const awaitingMe = (requests, user) => requests.filter((r) => r.approver_id === user.id && r.status === STATUS.AWAITING);

export default function Approvals({ user, requests, go }) {
  const waiting = awaitingMe(requests, user).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const decided = requests.filter((r) => r.approver_id === user.id && r.status !== STATUS.AWAITING).sort((a, b) => String(b.decided_at || b.created_at).localeCompare(String(a.decided_at || a.created_at)));
  const sum = waiting.reduce((t, r) => t + Number(r.total), 0);
  const Row = ({ r, showDecision }) => (
    <button onClick={() => go('request', r.id)} style={{ width: '100%', textAlign: 'left', display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '12px 4px', minHeight: 56, border: 0, borderTop: `1px solid ${C.line}`, background: 'transparent' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>{r.pcrf_no} · <span className="tabular">{rm(r.total)}</span> {showDecision && <StatusBadge status={r.status} />}</div>
        <div style={{ color: C.ink2, fontSize: 13 }}>{r.requestor_name}{r.requestor_department ? ` · ${r.requestor_department}` : ''} · sent {fmtDate(r.request_date)}</div>
        {showDecision && r.decided_at && <div style={{ color: C.ink2, fontSize: 13 }}>Decided {fmtDate(String(r.decided_at).slice(0, 10))}</div>}
      </div>
      <ChevronRight size={20} color={C.ink2} aria-hidden />
    </button>);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Approvals</h1>
      <Card data-testid="approvals-waiting" aria-label="Waiting for your signature">
        <h2 style={{ fontSize: 18, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 8 }}><PenLine size={18} aria-hidden />Waiting for your signature
          {waiting.length > 0 && <span style={{ background: C.amberSoft, color: C.amber, borderRadius: 99, padding: '1px 9px', fontSize: 13 }}>{waiting.length}</span>}</h2>
        {waiting.length > 0 && <p style={{ margin: '0 0 4px', color: C.ink2 }}>{waiting.length} request{waiting.length === 1 ? '' : 's'} · <b className="tabular" style={{ color: C.ink }}>{rm(sum)}</b> in total, oldest first.</p>}
        {waiting.length === 0 ? <Empty title="Nothing to sign" hint="Requests sent to you for approval show up here, and in an email." /> : waiting.map((r) => <Row key={r.id} r={r} />)}
      </Card>
      <Card data-testid="approvals-decided" aria-label="Decided by you">
        <h2 style={{ fontSize: 18, marginBottom: 4 }}>Decided by you</h2>
        {decided.length === 0 ? <Empty title="No decisions yet" hint="Requests you approve or reject are listed here." /> : decided.map((r) => <Row key={r.id} r={r} showDecision />)}
      </Card>
    </div>
  );
}
