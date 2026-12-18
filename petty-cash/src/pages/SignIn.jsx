import React, { useState } from 'react';
import { COLORS as C } from '../lib/colors.js';
import { Field, Button, Notice } from '../components/ui.jsx';
import { Logo } from '../components/Logo.jsx';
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
      <div className="auth" style={{ width: '100%', maxWidth: 860, background: C.card, border: `1px solid ${C.line}`, borderRadius: 24, overflow: 'hidden' }}>
        <form onSubmit={submit} style={{ display: 'grid', gap: 14, padding: 'clamp(20px,4vw,40px)', alignContent: 'center' }}>
          <div>
            <h1 style={{ fontSize: 26 }}>{mode === 'in' ? 'Welcome to Tunai' : 'Request access'}</h1>
            <p style={{ margin: '4px 0 0', color: C.ink2 }}>{mode === 'in' ? 'Sign in to manage petty cash.' : 'An administrator approves new accounts.'}</p>
          </div>
          {api.isDemo && <Notice>Demo accounts: <b>staff@demo</b>, <b>admin@demo</b>, <b>anita@demo</b>, <b>pending@demo</b>. Any password.</Notice>}
          {mode === 'up' && <Field label="Full name" id="fn"><input id="fn" required value={f.full_name} onChange={set('full_name')} autoComplete="name" /></Field>}
          <Field label="Email" id="em"><input id="em" type="text" inputMode="email" required value={f.email} onChange={set('email')} autoComplete="email" /></Field>
          <Field label="Password" id="pw"><input id="pw" type="password" required={!api.isDemo} minLength={api.isDemo ? 0 : 8} value={f.password} onChange={set('password')} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></Field>
          {err && <Notice tone="bad">{err}</Notice>}
          <Button busy={busy} type="submit">{mode === 'in' ? 'Sign in' : 'Send request'}</Button>
          <button type="button" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setErr(''); }} style={{ background: 'none', border: 0, color: C.brand, fontWeight: 600, minHeight: 44 }}>
            {mode === 'in' ? 'New here? Request access' : 'Back to sign in'}
          </button>
        </form>
        <aside className="auth-art" aria-hidden="true" style={{ background: '#1E40AF', color: '#fff', position: 'relative', overflow: 'hidden', padding: 'clamp(20px,4vw,32px)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 24 }}>
          <svg viewBox="0 0 200 200" style={{ position: 'absolute', right: -60, top: -40, width: 260, opacity: 0.22 }} fill="none" stroke="#fff"><circle cx="100" cy="100" r="96" /><circle cx="100" cy="100" r="68" /><circle cx="100" cy="100" r="40" /></svg>
          <Logo size={34} tone="light" />
          <div>
            <div style={{ fontFamily: 'var(--font-brand)', fontWeight: 700, fontSize: 24, lineHeight: 1.2 }}>Petty cash, made clear.</div>
            <div style={{ marginTop: 8, fontSize: 13, opacity: 0.85 }}>Upload receipts, sign once, and follow every request to the cash in hand.</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
