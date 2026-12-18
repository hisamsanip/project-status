import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { COLORS as C } from './lib/colors.js';
import { summaryFromTotals } from './lib/balance.js';
import { MANAGER_ROLES, canSeeBook } from './lib/constants.js';
import * as api from './lib/backend.js';
import Layout from './components/Layout.jsx';
import { Card, Notice } from './components/ui.jsx';
import SignIn from './pages/SignIn.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NewRequest from './pages/NewRequest.jsx';
import Approvals, { awaitingMe } from './pages/Approvals.jsx';
import Requests from './pages/Requests.jsx';
import RequestDetail from './pages/RequestDetail.jsx';
import Profile from './pages/Profile.jsx';
import Book from './pages/Book.jsx';
import Manage from './pages/Manage.jsx';
import Outbox from './pages/Outbox.jsx';

// Links in emails look like  .../#/request/<id>
const fromHash = () => { const m = location.hash.match(/^#\/request\/([\w-]+)/); return m ? { page: 'request', arg: m[1] } : { page: 'home', arg: null }; };

export default function App() {
  const [user, setUser] = useState(undefined);
  const [nav, setNav] = useState(fromHash);
  const [requests, setRequests] = useState([]);
  const [entries, setEntries] = useState([]);
  const [settings, setSettings] = useState(null);
  const [totals, setTotals] = useState(null);
  const [toast, setToast] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const go = (page, arg = null) => { setNav({ page, arg }); window.scrollTo?.(0, 0); };

  const loadUser = useCallback(async () => { try { setUser(await api.getUser()); } catch { setUser(null); } }, []);
  useEffect(() => { loadUser(); return api.onAuthChange(loadUser); }, [loadUser]);
  const isMgr = !!user && MANAGER_ROLES.includes(user.role);
  const seesBook = canSeeBook(user);
  const reload = useCallback(async () => {
    try {
      const [r, s, t] = await Promise.all([api.listRequests(), api.getSettings(), api.getTotals()]);
      setRequests(r); setSettings(s); setTotals(t);
      if (seesBook) setEntries(await api.listEntries());
      setLoadErr('');
    } catch (x) { setLoadErr(x.message); }
  }, [seesBook]);
  useEffect(() => { if (user && user.role !== 'pending') reload(); }, [user, reload]);
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 5000); };

  if (user === undefined) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><Loader2 className="spin" /></div>;
  if (!user) return <SignIn onDone={loadUser} />;
  const signOut = async () => { await api.signOut(); setUser(null); go('home'); };
  if (user.role === 'pending') return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <Card style={{ maxWidth: 420, display: 'grid', gap: 12 }}>
        <h1 style={{ fontSize: 22 }}>Waiting for approval</h1>
        <p style={{ margin: 0, color: C.ink2 }}>Hi {user.full_name}. An administrator has been told about your request. You can send petty cash requests as soon as it is approved.</p>
        <button onClick={signOut} style={{ minHeight: 44, border: `1px solid ${C.line}`, borderRadius: 12, background: 'transparent' }}>Sign out</button>
      </Card>
    </div>);
  const summary = settings && totals ? summaryFromTotals(totals, settings) : null;
  const { page, arg } = nav;
  const tab = page === 'request' ? 'requests' : page;
  return (
    <Layout user={user} page={tab} go={(p) => go(p)} onSignOut={signOut} isMgr={isMgr} seesBook={seesBook} approvalCount={user.can_approve ? awaitingMe(requests, user).length : 0}>
      {toast && <Notice tone="ok" style={{ marginBottom: 12 }}>{toast}</Notice>}
      {loadErr && <Notice tone="bad" style={{ marginBottom: 12 }}>{loadErr}</Notice>}
      {!summary ? <div style={{ textAlign: 'center', padding: 40 }}><Loader2 className="spin" /></div> : (
        <>
          {page === 'home' && <Dashboard user={user} requests={requests} summary={summary} go={go} />}
          {page === 'new' && <NewRequest key={arg?.request?.id || 'new'} user={user} reloadUser={loadUser} onSent={reload} go={go} from={arg} />}
          {page === 'requests' && <Requests requests={requests} user={user} go={go} />}
          {page === 'approvals' && user.can_approve && <Approvals user={user} requests={requests} go={go} />}
          {page === 'request' && <RequestDetail key={arg} id={arg} user={user} summary={summary} reload={reload} reloadUser={loadUser} go={go} flash={flash} />}
          {page === 'profile' && <Profile user={user} reloadUser={loadUser} flash={flash} />}
          {page === 'book' && seesBook && <Book entries={entries} reload={reload} go={go} canVoid={isMgr} />}
          {page === 'settings' && isMgr && <Manage user={user} settings={settings} summary={summary} reload={reload} flash={flash} />}
          {page === 'outbox' && api.isDemo && <Outbox />}
        </>)}
    </Layout>
  );
}
