import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, balanceAfter } from './balance.js';
import { validateClaim } from './validate.js';
import { formatPersonName } from './format.js';

// Real figures from PETTY CASH BOOK-Hisam.xlsx, Dec 2026: opening 284.50 + top-up 4,715.50, claim 163.20.
const settings = { float_amount: 5000, low_balance: 1000 };
const entries = [
  { entry_type: 'opening', amount: 284.5, status: 'Posted' },
  { entry_type: 'topup', amount: 4715.5, status: 'Posted' },
  { entry_type: 'claim', amount: 163.2, status: 'Posted' },
];
test('matches the workbook totals', () => {
  const s = summarize(entries, settings);
  assert.equal(s.cashInHand, 4836.8);
  assert.equal(s.utilised, 163.2);
  assert.equal(s.float, 5000);
  assert.equal(s.low, false);
});
test('voided entries are ignored', () => {
  const s = summarize([...entries, { entry_type: 'claim', amount: 1000, status: 'Voided' }], settings);
  assert.equal(s.cashInHand, 4836.8);
});
test('no floating point drift', () => {
  const e = [{ entry_type: 'opening', amount: 0.3, status: 'Posted' }, { entry_type: 'claim', amount: 0.1, status: 'Posted' }];
  assert.equal(summarize(e, settings).cashInHand, 0.2);
  assert.equal(balanceAfter(4836.8, 163.2), 4673.6);
});
test('low balance flag', () => {
  assert.equal(summarize([{ entry_type: 'opening', amount: 999.99, status: 'Posted' }], settings).low, true);
});
const base = { voucher_date: '2026-12-14', pcv_ref: '92200026', claimant: 'Hastika binti Sulaiman', purpose: 'Postage', amount: 163.2, approved_by: 'Hisam Sanip' };
const ctx = { cashInHand: 4836.8, today: '2026-12-17', hasFile: true };
test('valid claim passes', () => assert.equal(validateClaim(base, ctx).ok, true));
test('RM250 cap', () => assert.ok(validateClaim({ ...base, amount: 250.01 }, ctx).errors.amount));
test('RM250 exactly is allowed', () => assert.equal(validateClaim({ ...base, amount: 250 }, ctx).ok, true));
test('claimant cannot approve own claim', () => assert.ok(validateClaim({ ...base, approved_by: ' hastika BINTI sulaiman ' }, ctx).errors.approved_by));
test('receipt required', () => assert.ok(validateClaim(base, { ...ctx, hasFile: false }).errors.file));
test('more than cash left', () => assert.ok(validateClaim({ ...base, amount: 200 }, { ...ctx, cashInHand: 150 }).errors.amount));
test('future date rejected', () => assert.ok(validateClaim({ ...base, voucher_date: '2026-12-18' }, ctx).errors.voucher_date));
test('name format', () => assert.equal(formatPersonName('NUR AFIQAH BINTI IBRAHIM'), 'Nur Afiqah binti Ibrahim'));
