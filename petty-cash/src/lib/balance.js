import { toSen, fromSen } from './format.js';
// One shared calculation for UI, demo backend and the notification text.
// Mirrors the workbook: Cash in hand = debits (opening + top-ups) - claims; Utilised = float - cash in hand.
export function totalsOf(entries) {
  const live = entries.filter((e) => e.status !== 'Voided');
  const sum = (arr) => fromSen(arr.reduce((s, e) => s + toSen(e.amount), 0));
  return { debit: sum(live.filter((e) => e.entry_type !== 'claim')), credit: sum(live.filter((e) => e.entry_type === 'claim')),
    claimCount: live.filter((e) => e.entry_type === 'claim').length };
}
export const summarize = (entries, settings) => summaryFromTotals(totalsOf(entries), settings);
// Staff only see their own rows, so the live app takes totals for the WHOLE book from the database.
export function summaryFromTotals({ debit, credit, claimCount = 0 }, settings) {
  const inHand = toSen(debit) - toSen(credit);
  const float = toSen(settings.float_amount);
  const low = toSen(settings.low_balance);
  return {
    cashInHand: fromSen(inHand),
    float: fromSen(float),
    utilised: fromSen(Math.max(float - inHand, 0)),
    pctLeft: float > 0 ? Math.max(0, Math.min(100, Math.round((inHand / float) * 100))) : 0,
    low: inHand < low,
    lowThreshold: fromSen(low),
    claimCount,
  };
}
export const balanceAfter = (cashInHand, amount) => fromSen(toSen(cashInHand) - toSen(amount));
