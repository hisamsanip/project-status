import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { COLORS as C } from './lib/colors.js';
import { summaryFromTotals } from './lib/balance.js';
import { MANAGER_ROLES } from './lib/constants.js';
import * as api from './lib/backend.js';
import Layout from './components/Layout.jsx';
import { Card, Notice } from './components/ui.jsx';
import SignIn from './pages/SignIn.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NewClaim from './pages/NewClaim.jsx';
import Claims from './pages/Claims.jsx';
import Manage from './pages/Manage.jsx';
import Outbox from './pages/Outbox.jsx';

export default function App() {
  const [user, setUser] = useState(undefined);
  const [page, setPage] = useState('home');
  const [entries, setEntries] = useState([]);
  const [settings, setSettings] = useState(null);
  const [totals, setTotals] = useState(null);
  const [toast, setToast] = useState('');
  const [loadErr, setLoadErr] = useState('');

  const loadUser = useCallback(async () => { try { setUser(await api.getUser()); } catch { setUser(null); } }, []);
  useEffect(() => { loadUser(); return api.onAuthChange(loadUser); }, [loadUser]);
  const reload = useCallback(async () => {
    try { const [e, s, t] = await Promise.all([api.listEntries(), api.getSettings(), api.getTotals()]); setEntries(e); setSettings(s); setTotals(t); setLoadErr(''); }
    catch (x) { setLoadErr(x.message); }
  }, []);
  useEffect(() => { if (user && user.role !== 'pending') reload(); }, [user, reload]);
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 4000); };

  if (user === undefined) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><Loader2 className="spin" /></div>;
  if (!user) return <SignIn onDone={loadUser} />;
  const signOut = async () => { await api.signOut(); setUser(null); setPage('home'); };
  if (user.role === 'pending') return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <Card style={{ maxWidth: 420, display: 'grid', gap: 12 }}>
        <h1 style={{ fontSize: 22 }}>Waiting for approval</h1>
        <p style={{ margin: 0, color: C.ink2 }}>Hi {user.full_name}. An administrator has been told about your request. You can upload claims as soon as it is approved.</p>
        <button onClick={signOut} style={{ minHeight: 44, border: `1px solid ${C.line}`, borderRadius: 12, background: 'transparent' }}>Sign out</button>
      </Card>
    </div>);
  const isMgr = MANAGER_ROLES.includes(user.role);
  const summary = settings && totals ? summaryFromTotals(totals, settings) : null;
  return (
    <Layout user={user} page={page} go={setPage} onSignOut={signOut} isMgr={isMgr}>
      {toast && <Notice tone="ok" style={{ marginBottom: 12 }}>{toast}</Notice>}
      {loadErr && <Notice tone="bad" style={{ marginBottom: 12 }}>{loadErr}</Notice>}
      {!summary ? <div style={{ textAlign: 'center', padding: 40 }}><Loader2 className="spin" /></div> : (
        <>
          {page === 'home' && <Dashboard user={user} entries={entries} summary={summary} go={setPage} />}
          {page === 'new' && <NewClaim user={user} summary={summary} onPosted={reload} go={setPage} />}
          {page === 'claims' && <Claims entries={entries} isMgr={isMgr} reload={reload} go={setPage} />}
          {page === 'settings' && isMgr && <Manage user={user} settings={settings} summary={summary} reload={reload} flash={flash} />}
          {page === 'outbox' && api.isDemo && <Outbox />}
        </>)}
    </Layout>
  );
}
