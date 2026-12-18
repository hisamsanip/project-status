import React, { useEffect, useState } from 'react';
import { COLORS as C } from '../lib/colors.js';
import { rm } from '../lib/format.js';
import { Card, Field, Button, Notice, Badge } from '../components/ui.jsx';
import * as api from '../lib/backend.js';

export default function Manage({ user, settings, summary, reload, flash }) {
  const [top, setTop] = useState({ entry_date: api.getToday(), pcv_ref: '', amount: '', note: '' });
  const [cfg, setCfg] = useState({ float_amount: settings.float_amount, low_balance: settings.low_balance });
  const [people, setPeople] = useState([]);
  const [err, setErr] = useState('');
  const isAdmin = user.role === 'admin';
  const loadPeople = () => api.listPeople().then(setPeople).catch((x) => setErr(x.message));
  useEffect(() => { loadPeople(); }, []);
  const wrap = (fn, ok) => async () => { setErr(''); try { await fn(); await reload(); flash(ok); } catch (x) { setErr(x.message); } };
  const pending = people.filter((p) => p.role === 'pending');
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Manage</h1>
      {err && <Notice tone="bad">{err}</Notice>}
      <div className="grid2" style={{ alignItems: 'start' }}>
        <Card style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>Record a top-up</h2>
          <p style={{ margin: 0, color: C.ink2 }}>Cash in hand is now <b className="tabular" style={{ color: C.ink }}>{rm(summary.cashInHand)}</b>. Use this when the float is replenished.</p>
          <div className="grid2">
            <Field label="Date" id="td"><input id="td" type="date" value={top.entry_date} onChange={(e) => setTop({ ...top, entry_date: e.target.value })} /></Field>
            <Field label="Reference" id="tr"><input id="tr" value={top.pcv_ref} onChange={(e) => setTop({ ...top, pcv_ref: e.target.value })} placeholder="e.g. MYIT2612078146742" /></Field>
          </div>
          <Field label="Amount (RM)" id="ta"><input id="ta" inputMode="decimal" value={top.amount} onChange={(e) => setTop({ ...top, amount: e.target.value.replace(/[^0-9.]/g, '') })} /></Field>
          <Field label="Note" id="tn"><input id="tn" value={top.note} onChange={(e) => setTop({ ...top, note: e.target.value })} placeholder="Petty Cash Disbursement - name" /></Field>
          <Button onClick={wrap(() => api.addTopup({ ...top, amount: Number(top.amount) }), 'Top-up recorded. Seha has been told the new balance.')}>Record top-up</Button>
        </Card>
        <Card style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>Float and alerts</h2>
          <Field label="Total cash float (RM)" id="ff"><input id="ff" inputMode="decimal" value={cfg.float_amount} onChange={(e) => setCfg({ ...cfg, float_amount: e.target.value.replace(/[^0-9.]/g, '') })} /></Field>
          <Field label="Low-balance alert (RM)" id="lb" hint="Seha and Finance are warned when cash in hand drops below this."><input id="lb" inputMode="decimal" value={cfg.low_balance} onChange={(e) => setCfg({ ...cfg, low_balance: e.target.value.replace(/[^0-9.]/g, '') })} /></Field>
          <Button kind="ghost" onClick={wrap(() => api.updateSettings({ float_amount: Number(cfg.float_amount), low_balance: Number(cfg.low_balance) }), 'Settings saved.')}>Save settings</Button>
        </Card>
      </div>
      <Card>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>People {pending.length > 0 && <Badge tone="warn">{pending.length} waiting</Badge>}</h2>
        <p style={{ margin: '0 0 8px', color: C.ink2 }}>Approvers (Head of Department, Head of Finance) can be chosen to sign requests. Everyone needs a designation and department before they can sign.</p>
        {people.length === 0 ? <p style={{ color: C.ink2 }}>No people yet.</p> : people.map((p) => <PersonRow key={p.id} p={p} isAdmin={isAdmin} me={user} wrap={wrap} loadPeople={loadPeople} />)}
      </Card>
    </div>
  );
}

function PersonRow({ p, isAdmin, me, wrap, loadPeople }) {
  const [d, setD] = useState({ designation: p.designation || '', department: p.department || '' });
  const dirty = d.designation !== (p.designation || '') || d.department !== (p.department || '');
  return (
    <div data-testid="person" style={{ display: 'grid', gap: 8, padding: '12px 0', borderTop: `1px solid ${C.line}` }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}><div style={{ fontWeight: 600 }}>{p.full_name} {p.can_approve && <Badge tone="info">Approver</Badge>}</div><div style={{ color: C.ink2, fontSize: 13, overflowWrap: 'anywhere' }}>{p.email}</div></div>
        {isAdmin && p.id !== me.id ? (
          <>
            <select aria-label={`Role for ${p.full_name}`} value={p.role} onChange={(e) => wrap(() => api.setRole(p.id, e.target.value).then(loadPeople), 'Role updated.')()} style={{ width: 'auto', minWidth: 120 }}>
              {['pending', 'staff', 'finance', 'admin'].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            {p.role === 'pending' && <Button kind="ghost" onClick={wrap(() => api.rejectPerson(p.id).then(loadPeople), 'Request rejected.')}>Reject</Button>}
          </>
        ) : <Badge>{p.role}</Badge>}
      </div>
      {isAdmin && p.role !== 'pending' && (
        <div className="row-wrap" style={{ alignItems: 'center' }}>
          <input aria-label={`Designation for ${p.full_name}`} placeholder="Designation" value={d.designation} onChange={(e) => setD({ ...d, designation: e.target.value })} style={{ flex: '1 1 160px', width: 'auto' }} />
          <input aria-label={`Department for ${p.full_name}`} placeholder="Department" value={d.department} onChange={(e) => setD({ ...d, department: e.target.value })} style={{ flex: '1 1 160px', width: 'auto' }} />
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14 }}><input type="checkbox" checked={p.can_approve} onChange={(e) => wrap(() => api.updatePerson(p.id, { can_approve: e.target.checked }).then(loadPeople), e.target.checked ? 'Marked as approver.' : 'No longer an approver.')()} style={{ width: 20, minHeight: 20 }} />Approver</label>
          {dirty && <Button kind="ghost" onClick={wrap(() => api.updatePerson(p.id, { designation: d.designation.trim() || null, department: d.department.trim() || null }).then(loadPeople), 'Saved.')}>Save</Button>}
        </div>)}
    </div>
  );
}
