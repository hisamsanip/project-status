import React from 'react';
import { FilePlus2, ChevronRight } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { nextAction } from '../lib/pcrf.js';
import { Card, Button, Empty, StatusBadge } from '../components/ui.jsx';
import BalanceCard from '../components/BalanceCard.jsx';

export default function Dashboard({ user, requests, summary, go }) {
  const mine = requests.map((r) => ({ r, a: nextAction(r, user.id) }));
  const todo = mine.filter((x) => x.a.who === 'you');
  const recent = mine.filter((x) => x.a.who !== 'you' && x.r.requestor_id === user.id).slice(0, 5);
  const Row = ({ r, a }) => (
    <button onClick={() => go('request', r.id)} style={{ width: '100%', textAlign: 'left', display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-between', padding: '12px 4px', minHeight: 56, border: 0, borderTop: `1px solid ${C.line}`, background: 'transparent' }}>
      <div style={{ minWidth: 0 }}><div style={{ fontWeight: 600 }}>{r.pcrf_no} · <span className="tabular">{rm(r.total)}</span> <StatusBadge status={r.status} /></div>
        <div style={{ color: C.ink2, fontSize: 13 }}>{r.requestor_id === user.id ? `To ${r.approver_name}` : `From ${r.requestor_name}`} · {fmtDate(r.request_date)}</div>
        <div style={{ fontSize: 14, color: a.who === 'you' ? C.brand2 : C.ink2, fontWeight: a.who === 'you' ? 600 : 400 }}>{a.label}</div></div>
      <ChevronRight size={20} color={C.ink2} aria-hidden />
    </button>);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row-wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 26 }}>Hello, {user.full_name.split(' ')[0]}</h1>
        <Button onClick={() => go('new')}><FilePlus2 size={18} aria-hidden />New request</Button>
      </div>
      <BalanceCard s={summary} />
      <Card data-testid="todo" aria-label="Needs your action">
        <h2 style={{ fontSize: 18, marginBottom: 4 }}>Needs your action {todo.length > 0 && <span style={{ background: C.amberSoft, color: C.amber, borderRadius: 99, padding: '1px 9px', fontSize: 13 }}>{todo.length}</span>}</h2>
        {todo.length === 0 ? <Empty title="You are all caught up" hint="Nothing is waiting for you." /> : todo.map((x) => <Row key={x.r.id} {...x} />)}
      </Card>
      <Card aria-label="My requests">
        <h2 style={{ fontSize: 18, marginBottom: 4 }}>My other requests</h2>
        {recent.length === 0 ? <Empty title="Nothing else in progress" hint="Upload your receipts to start a petty cash request." action={<Button onClick={() => go('new')}>New request</Button>} /> : recent.map((x) => <Row key={x.r.id} {...x} />)}
      </Card>
    </div>
  );
}
