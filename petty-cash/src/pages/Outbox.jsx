import React from 'react';
import { FileSpreadsheet, Bot, Mail, FolderOpen } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { Card, Empty } from '../components/ui.jsx';
import * as api from '../lib/backend.js';

// Test mode only: shows exactly what the live system would write to Excel and send to Seha.
export default function Outbox() {
  const items = api.getOutbox();
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <h1 style={{ fontSize: 26 }}>Outbox (test mode)</h1>
      <p style={{ margin: 0, color: C.ink2 }}>In the live system these go to the Petty Cash Book in SharePoint, to Seha's Notion inbox, and to people's email.</p>
      {items.length === 0 ? <Card><Empty title="Nothing sent yet" hint="Send a request and come back here." /></Card> : items.map((o, i) => (
        <Card key={i} data-kind={o.kind}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700, marginBottom: 8 }}>
            {o.kind === 'excel' ? <FileSpreadsheet size={18} color={C.ok} /> : o.kind === 'file' ? <FolderOpen size={18} color={C.ok} /> : o.kind === 'email' ? <Mail size={18} color={C.amber} /> : <Bot size={18} color={C.brand} />}{o.kind === 'excel' ? 'Excel' : o.kind === 'file' ? 'SharePoint file' : o.kind === 'seha' ? 'Seha inbox' : 'Email'} · {o.title || o.subject}
          </div>
          {o.rows && <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 14px', fontSize: 14 }}>
            {Object.entries(o.rows).map(([k, v]) => <React.Fragment key={k}><dt style={{ color: C.ink2 }}>{k}</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{String(v) || '—'}</dd></React.Fragment>)}
          </dl>}
          {o.to && <div style={{ color: C.ink2, fontSize: 13, marginBottom: 4 }}>To: {o.to}</div>}
          {o.body && <p style={{ margin: 0 }}>{o.body}</p>}
          {o.pack && <div style={{ marginTop: 8, fontSize: 13 }}>{o.pack}</div>}
          {o.filedAs && <div style={{ marginTop: 8, color: C.ink2, fontSize: 13, overflowWrap: 'anywhere' }}>Filed as: {o.filedAs}</div>}
        </Card>))}
    </div>
  );
}
