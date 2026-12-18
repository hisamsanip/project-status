import React from 'react';
import { Home, FilePlus2, ClipboardList, BookOpen, Settings, LogOut, Inbox, UserRound, PenLine } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { Logo } from './Logo.jsx';
import { isDemo } from '../lib/backend.js';

const Pip = ({ n, corner }) => (
  <span aria-label={`${n} waiting`} style={{ background: C.amber, color: C.onAmber, borderRadius: 99, minWidth: 18, height: 18, padding: '0 5px', fontSize: 11, fontWeight: 700, display: 'inline-grid', placeItems: 'center',
    ...(corner ? { position: 'absolute', top: -6, right: -10 } : {}) }}>{n}</span>
);

export default function Layout({ user, page, go, onSignOut, isMgr, seesBook, approvalCount = 0, children }) {
  const tabs = [
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'new', label: 'New request', Icon: FilePlus2 },
    { id: 'requests', label: 'Requests', Icon: ClipboardList },
    ...(user.can_approve ? [{ id: 'approvals', label: 'Approvals', Icon: PenLine, badge: approvalCount }] : []),
    ...(seesBook ? [{ id: 'book', label: 'Book', Icon: BookOpen }] : []),
    ...(isMgr ? [{ id: 'settings', label: 'Manage', Icon: Settings }] : []),
    ...(isDemo ? [{ id: 'outbox', label: 'Outbox', Icon: Inbox }] : []),
  ];
  return (
    <div style={{ minHeight: '100vh', paddingBottom: 84 }}>
      {isDemo && (
        <div style={{ background: C.amberSoft, color: C.amber, padding: '8px 16px', fontSize: 13, fontWeight: 600, textAlign: 'center' }}>
          Test mode. Nothing here is sent to SharePoint, Notion or email. Open “Outbox” to see what would have been sent. Sign in as staff@demo, then admin@demo to approve.
        </div>
      )}
      <header style={{ background: C.card, borderBottom: `1px solid ${C.line}`, position: 'sticky', top: 0, zIndex: 5 }}>
        <div style={{ maxWidth: 1040, margin: '0 auto', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={() => go('home')} aria-label="Tunai home" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Logo size={26} />
            <span style={{ fontSize: 10, color: C.ink2, letterSpacing: '.14em', textTransform: 'uppercase', fontWeight: 600 }}>Petty cash · PFMSB</span>
          </button>
          <nav className="hide-sm" aria-label="Main" style={{ display: 'flex', gap: 4, marginLeft: 12, flex: 1 }}>
            {tabs.map(({ id, label, Icon, badge }) => (
              <button key={id} onClick={() => go(id)} aria-current={page === id || (id === 'requests' && page === 'request') ? 'page' : undefined}
                style={{ minHeight: 40, padding: '0 14px', borderRadius: 10, border: 0, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600,
                  background: page === id || (id === 'requests' && page === 'request') ? C.brand : 'transparent', color: page === id || (id === 'requests' && page === 'request') ? C.onBrand : C.ink2 }}>
                <Icon size={16} aria-hidden />{label}{badge > 0 && <Pip n={badge} />}
              </button>
            ))}
          </nav>
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="hide-sm" style={{ textAlign: 'right', fontSize: 13 }}>
              <div style={{ fontWeight: 600 }}>{user.full_name}</div><div style={{ color: C.ink2, textTransform: 'capitalize' }}>{user.role}</div>
            </div>
            <button onClick={() => go('profile')} aria-label="Profile" aria-current={page === 'profile' ? 'page' : undefined} style={{ minWidth: 44, minHeight: 44, borderRadius: 12, border: `1px solid ${C.line}`, background: page === 'profile' ? C.brandSoft : 'transparent', display: 'grid', placeItems: 'center' }}><UserRound size={18} /></button>
            <button onClick={onSignOut} aria-label="Sign out" style={{ minWidth: 44, minHeight: 44, borderRadius: 12, border: `1px solid ${C.line}`, background: 'transparent', display: 'grid', placeItems: 'center' }}><LogOut size={18} /></button>
          </div>
        </div>
      </header>
      <main style={{ maxWidth: 1040, margin: '0 auto', padding: 16 }}>{children}</main>
      <nav aria-label="Main (phone)" className="tabbar" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, background: C.card, borderTop: `1px solid ${C.line}`, display: 'flex', paddingBottom: 'env(safe-area-inset-bottom)', zIndex: 6 }}>
        {tabs.map(({ id, label, Icon, badge }) => (
          <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}
            style={{ flex: 1, minHeight: 60, minWidth: 0, border: 0, background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 11, fontWeight: 600, color: page === id ? C.brand : C.ink2 }}>
            <span style={{ position: 'relative', display: 'inline-flex' }}><Icon size={20} aria-hidden />{badge > 0 && <Pip n={badge} corner />}</span>{label}
          </button>
        ))}
      </nav>
      <style>{`@media (min-width:641px){.tabbar{display:none!important}}`}</style>
    </div>
  );
}
