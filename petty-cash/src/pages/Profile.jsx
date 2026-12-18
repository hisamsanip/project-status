import React, { useState } from 'react';
import { COLORS as C } from '../lib/colors.js';
import { Card, Field, Button, Notice } from '../components/ui.jsx';
import SignaturePanel from '../components/SignaturePanel.jsx';
import * as api from '../lib/backend.js';

// What is printed next to your signature on every form you sign. Changing it later never alters forms already signed.
export default function Profile({ user, reloadUser, flash }) {
  const [designation, setDesignation] = useState(user.designation || '');
  const [department, setDepartment] = useState(user.department || '');
  const [sig, setSig] = useState(user.signature_png);
  const [keep, setKeep] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  async function save() {
    setTried(true); setErr('');
    if (!designation.trim() || !department.trim()) return;
    setBusy(true);
    try { await api.updateProfile({ designation, department, signature: keep && sig ? sig : undefined }); await reloadUser(); flash('Profile saved.'); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 640 }}>
      <h1 style={{ fontSize: 26 }}>Profile</h1>
      <Card style={{ display: 'grid', gap: 12 }}>
        <div><div style={{ fontWeight: 700, fontSize: 17 }}>{user.full_name}</div><div style={{ color: C.ink2 }}>{user.email} · <span style={{ textTransform: 'capitalize' }}>{user.role}</span>{user.can_approve ? ' · Approver' : ''}</div></div>
        <div className="grid2">
          <Field label="Designation" id="pd" error={tried && !designation.trim() ? 'Enter your designation.' : undefined} hint="Printed under your signature, e.g. Executive."><input id="pd" value={designation} onChange={(e) => setDesignation(e.target.value)} /></Field>
          <Field label="Department" id="pdp" error={tried && !department.trim() ? 'Enter your department.' : undefined} hint="Printed on the form header."><input id="pdp" value={department} onChange={(e) => setDepartment(e.target.value)} /></Field>
        </div>
        <h2 style={{ fontSize: 18, marginTop: 4 }}>Your signature</h2>
        <p style={{ margin: 0, color: C.ink2 }}>Saved once, used whenever you sign a request or approve one. Only you can sign with it.</p>
        <SignaturePanel saved={user.signature_png} onChange={setSig} onSave={setKeep} defaultKeep />
        {err && <Notice tone="bad">{err}</Notice>}
        <div><Button onClick={save} busy={busy}>Save profile</Button></div>
      </Card>
    </div>
  );
}
