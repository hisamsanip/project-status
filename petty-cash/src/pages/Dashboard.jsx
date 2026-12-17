import React from 'react';
import { FilePlus2 } from 'lucide-react';
import { COLORS as C } from '../lib/colors.js';
import { rm, fmtDate } from '../lib/format.js';
import { Card, Button, Empty, Badge } from '../components/ui.jsx';
import BalanceCard from '../components/BalanceCard.jsx';

export default function Dashboard({ user, entries, summary, go }) {
  const claims = entries.filter((e) => e.entry_type === 'claim' && e.status !== 'Voided').slice(0, 5);
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="row-wrap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 style={{ fontSize: 26 }}>Hello, {user.full_name.split(' ')[0]}</h1>
        <Button onClick={() => go('new')}><FilePlus2 size={18} aria-hidden />New claim</Button>
      </div>
      <BalanceCard s={summary} />
      <Card>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Recent claims</h2>
        {claims.length === 0 ? <Empty title="No claims yet" hint="Upload your first voucher to get started." action={<Button onClick={() => go('new')}>New claim</Button>} /> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl"><thead><tr><th>Date</th><th>P.C.V.</th><th>Claimant</th><th className="num">Amount</th><th className="hide-sm">Filed</th></tr></thead>
              <tbody>{claims.map((e) => (
                <tr key={e.id}><td>{fmtDate(e.entry_date)}</td><td>{e.pcv_ref}</td><td>{e.payee}</td><td className="num tabular">{rm(e.amount)}</td>
                  <td className="hide-sm">{e.sync_status === 'synced' ? <Badge tone="ok">Filed</Badge> : <Badge tone="warn">Pending</Badge>}</td></tr>))}</tbody></table>
          </div>)}
      </Card>
    </div>
  );
}
