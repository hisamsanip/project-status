import React, { useState } from 'react';
import { PenLine } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { Button, Notice } from './ui.jsx';
import SignaturePad from './SignaturePad.jsx';
import * as api from '../lib/backend.js';

// Your signature is drawn ONCE and kept on your profile. After that, sending or approving a form signs it with this
// saved signature automatically. This component shows the saved one, or lets you draw it the first time (or change it).
export default function SignatureSetup({ user, reloadUser, allowChange = true, flash }) {
  const [editing, setEditing] = useState(!user.signature_png);
  const [sig, setSig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save() {
    setBusy(true); setErr('');
    try {
      await api.updateProfile({ designation: user.designation, department: user.department, signature: sig });
      await reloadUser(); setEditing(false); setSig(null); flash?.('Signature saved. It is used automatically when you send or approve a form.');
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  if (!editing) return (
    <div style={{ display: 'grid', gap: 8 }} data-testid="signature-saved">
      <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, background: '#fff', padding: 10, maxWidth: 300 }}><img src={user.signature_png} alt="Your saved signature" style={{ width: '100%', display: 'block' }} /></div>
      {allowChange && <div><Button kind="ghost" type="button" onClick={() => setEditing(true)} style={{ minHeight: 40 }}><PenLine size={16} aria-hidden />Change my signature</Button></div>}
    </div>);
  return (
    <div style={{ display: 'grid', gap: 10 }} data-testid="signature-setup">
      {!user.signature_png && <Notice>Draw your signature once. Tunai keeps it on your profile and signs for you each time you send or approve a form.</Notice>}
      <SignaturePad onChange={setSig} />
      {err && <Notice tone="bad">{err}</Notice>}
      <div className="row-wrap">
        <Button type="button" onClick={save} busy={busy} disabled={!sig}>Save my signature</Button>
        {user.signature_png && <Button kind="ghost" type="button" onClick={() => { setEditing(false); setSig(null); }}>Cancel</Button>}
      </div>
    </div>
  );
}
