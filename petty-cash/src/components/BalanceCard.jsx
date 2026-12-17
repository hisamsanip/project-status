import React from 'react';
import { Wallet, AlertTriangle } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm } from '../lib/format.js';
import { Card } from './ui.jsx';

export default function BalanceCard({ s, compact }) {
  if (!s) return null;
  const bar = s.low ? C.amber : C.brand;
  return (
    <Card aria-label="Petty cash balance" style={{ background: s.low ? C.amberSoft : C.card }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: C.ink2, fontSize: 13, fontWeight: 600 }}>
        <Wallet size={16} aria-hidden /> Cash in hand
      </div>
      <div className="tabular" style={{ fontFamily: 'Bricolage Grotesque', fontSize: compact ? 30 : 38, fontWeight: 700, margin: '4px 0 10px' }}>{rm(s.cashInHand)}</div>
      <div role="progressbar" aria-valuenow={s.pctLeft} aria-valuemin={0} aria-valuemax={100} aria-label="Petty cash left" style={{ height: 8, background: C.line, borderRadius: 99, overflow: 'hidden' }}>
        <div style={{ width: `${s.pctLeft}%`, height: '100%', background: bar }} />
      </div>
      <div className="row-wrap tabular" style={{ marginTop: 10, color: C.ink2, fontSize: 13, justifyContent: 'space-between' }}>
        <span>Float {rm(s.float)}</span><span>Utilised {rm(s.utilised)}</span><span>{s.pctLeft}% left</span>
      </div>
      {s.low && (
        <div style={{ display: 'flex', gap: 8, marginTop: 12, color: C.amber, fontWeight: 600, fontSize: 14 }}>
          <AlertTriangle size={18} aria-hidden /> Below the {rm(s.lowThreshold)} alert level. Ask Finance for a top-up.
        </div>
      )}
    </Card>
  );
}
