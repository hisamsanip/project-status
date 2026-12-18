import React from 'react';
import { Loader2, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';

export const Card = ({ children, style, ...p }) => (
  <section {...p} style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 16, padding: 18, ...style }}>{children}</section>
);
export function Button({ kind = 'primary', busy, children, style, ...p }) {
  const kinds = {
    primary: { background: C.brand, color: C.onBrand, border: `1px solid ${C.brand}` },
    ghost: { background: 'transparent', color: C.ink, border: `1px solid ${C.line}` },
    danger: { background: C.danger, color: '#fff', border: `1px solid ${C.danger}` },
  };
  return (
    <button {...p} disabled={busy || p.disabled}
      style={{ minHeight: 44, padding: '0 18px', borderRadius: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, opacity: busy || p.disabled ? 0.6 : 1, ...kinds[kind], ...style }}>
      {busy && <Loader2 size={16} className="spin" aria-hidden />}{children}
    </button>
  );
}
export const Field = ({ label, error, hint, children, id }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    <label htmlFor={id} style={{ fontWeight: 600, fontSize: 13 }}>{label}</label>
    {children}
    {error ? <span role="alert" style={{ color: C.danger, fontSize: 13 }}>{error}</span> : hint ? <span style={{ color: C.ink2, fontSize: 13 }}>{hint}</span> : null}
  </div>
);
export const Notice = ({ tone = 'info', children, style }) => {
  const t = { info: [C.brandSoft, C.brand2, Info], warn: [C.amberSoft, C.amber, AlertTriangle], bad: [C.dangerSoft, C.danger, AlertTriangle], ok: [C.okSoft, C.ok, CheckCircle2] }[tone];
  const Icon = t[2];
  return (
    <div role={tone === 'bad' ? 'alert' : 'status'} style={{ display: 'flex', gap: 10, background: t[0], color: t[1], padding: '10px 12px', borderRadius: 12, fontSize: 14, ...style }}>
      <Icon size={18} style={{ flex: 'none', marginTop: 1 }} aria-hidden /><div style={{ color: C.ink }}>{children}</div>
    </div>
  );
};
export const Badge = ({ tone = 'info', children }) => {
  const t = { info: [C.brandSoft, C.brand2], ok: [C.okSoft, C.ok], warn: [C.amberSoft, C.amber], bad: [C.dangerSoft, C.danger] }[tone];
  return <span style={{ background: t[0], color: t[1], borderRadius: 999, padding: '2px 10px', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>{children}</span>;
};
export const Empty = ({ title, hint, action }) => (
  <div style={{ textAlign: 'center', padding: '32px 12px', color: C.ink2 }}>
    <div style={{ fontWeight: 600, color: C.ink, marginBottom: 4 }}>{title}</div>
    <div style={{ marginBottom: action ? 14 : 0 }}>{hint}</div>{action}
  </div>
);
// One place for status colours so every list and page says the same thing.
export const STATUS_TONE = { 'Awaiting approval': 'warn', Approved: 'info', 'PCV received': 'info', Closed: 'ok', Rejected: 'bad', Voided: 'bad' };
export const StatusBadge = ({ status }) => <Badge tone={STATUS_TONE[status] || 'info'}>{status}</Badge>;
