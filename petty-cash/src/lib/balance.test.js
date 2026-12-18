import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, balanceAfter } from './balance.js';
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
import { validateRequest, validatePcv, nextAction, totalOfLines, fitSize, STATUS } from './pcrf.js';
const line = { receipt_date: '2026-12-14', receipt_no: 'R-1001', purpose: 'Postage', amount: 163.2, hasFile: true };
const ok = { lines: [line], requestorId: 'u1', approverId: 'u2', hasSignature: true };
const ctx = { today: '2026-12-17' };
test('valid request passes', () => assert.equal(validateRequest(ok, ctx).ok, true));
test('RM250 per receipt', () => assert.ok(validateRequest({ ...ok, lines: [{ ...line, amount: 250.01 }] }, ctx).lineErrors[0].amount));
test('RM250 exactly is allowed', () => assert.equal(validateRequest({ ...ok, lines: [{ ...line, amount: 250 }] }, ctx).ok, true));
test('requestor cannot approve own request', () => assert.ok(validateRequest({ ...ok, approverId: 'u1' }, ctx).errors.approver));
test('approver required', () => assert.ok(validateRequest({ ...ok, approverId: '' }, ctx).errors.approver));
test('receipt file required', () => assert.ok(validateRequest({ ...ok, lines: [{ ...line, hasFile: false }] }, ctx).lineErrors[0].file));
test('signature required', () => assert.ok(validateRequest({ ...ok, hasSignature: false }, ctx).errors.signature));
test('needs a line, max 7 lines', () => {
  assert.ok(validateRequest({ ...ok, lines: [] }, ctx).errors.lines);
  assert.ok(validateRequest({ ...ok, lines: Array(8).fill(line) }, ctx).errors.lines);
});
test('future date rejected', () => assert.ok(validateRequest({ ...ok, lines: [{ ...line, receipt_date: '2026-12-18' }] }, ctx).lineErrors[0].receipt_date));
test('total of lines has no drift', () => assert.equal(totalOfLines([{ amount: 0.1 }, { amount: 0.2 }]), 0.3));
test('PCV must equal the approved total', () => {
  const req = { total: 163.2 };
  assert.equal(validatePcv({ pcv_ref: '92200026', pcv_date: '2026-12-16', pcv_amount: 163.2 }, req, ctx).ok, true);
  assert.ok(validatePcv({ pcv_ref: '92200026', pcv_date: '2026-12-16', pcv_amount: 160 }, req, ctx).errors.pcv_amount);
  assert.ok(validatePcv({ pcv_ref: '', pcv_date: '2026-12-16', pcv_amount: 163.2 }, req, ctx).errors.pcv_ref);
});
test('next action follows the status', () => {
  const r = (status) => ({ status, requestor_id: 'u1', requestor_name: 'A', approver_id: 'u2', approver_name: 'B' });
  assert.equal(nextAction(r(STATUS.AWAITING), 'u2').key, 'decide');
  assert.equal(nextAction(r(STATUS.AWAITING), 'u1').key, 'wait');
  assert.equal(nextAction(r(STATUS.APPROVED), 'u1').key, 'pcv');
  assert.equal(nextAction(r(STATUS.PCV), 'u1').key, 'ack');
  assert.equal(nextAction(r(STATUS.REJECTED), 'u1').key, 'resubmit');
  assert.equal(nextAction(r(STATUS.CLOSED), 'u1').key, 'none');
});
test('image resize keeps the ratio', () => assert.deepEqual(fitSize(4000, 3000), { width: 2000, height: 1500 }));
test('name format', () => assert.equal(formatPersonName('NUR AFIQAH BINTI IBRAHIM'), 'Nur Afiqah binti Ibrahim'));
