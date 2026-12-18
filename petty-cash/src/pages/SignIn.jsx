import React, { useState } from 'react';
import { COLORS as C } from '../lib/colors.js';
import { Card, Field, Button, Notice } from '../components/ui.jsx';
import * as api from '../lib/backend.js';

export default function SignIn({ onDone }) {
  const [mode, setMode] = useState('in');
  const [f, setF] = useState({ full_name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (mode === 'in') await api.signIn(f.email, f.password);
      else await api.signUp({ email: f.email, password: f.password, full_name: f.full_name });
      onDone();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div style={{ fontFamily: 'Bricolage Grotesque', fontWeight: 700, fontSize: 40, color: C.brand }}>Tunai</div>
          <div style={{ color: C.ink2 }}>Upload a petty cash voucher. We read it, file it and update the book.</div>
        </div>
        <Card>
          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            <h1 style={{ fontSize: 22 }}>{mode === 'in' ? 'Sign in' : 'Request access'}</h1>
            {api.isDemo && <Notice>Demo accounts: <b>staff@demo</b>, <b>finance@demo</b>, <b>admin@demo</b>, <b>anita@demo</b>, <b>pending@demo</b>. Any password.</Notice>}
            {mode === 'up' && <Field label="Full name" id="fn"><input id="fn" required value={f.full_name} onChange={set('full_name')} autoComplete="name" /></Field>}
            <Field label="Email" id="em"><input id="em" type="text" inputMode="email" required value={f.email} onChange={set('email')} autoComplete="email" /></Field>
            <Field label="Password" id="pw"><input id="pw" type="password" required={!api.isDemo} minLength={api.isDemo ? 0 : 8} value={f.password} onChange={set('password')} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>
            {err && <Notice tone="bad">{err}</Notice>}
            <Button busy={busy} type="submit">{mode === 'in' ? 'Sign in' : 'Send request'}</Button>
            <button type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); }} style={{ background: 'none', border: 0, color: C.brand, fontWeight: 600, minHeight: 44 }}>
              {mode === 'in' ? 'New here? Request access' : 'Back to sign in'}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}
