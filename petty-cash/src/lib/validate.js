import { MAX_PER_CLAIM } from './constants.js';
import { toSen } from './format.js';
// Rules from "Petty Cash Request Form PFMSB": max RM250 per transaction, receipt attached,
// claimant cannot be the same person as the approver. Enforced again in the database.
export function validateClaim(f, { cashInHand, today, hasFile }) {
  const errors = {};
  const warnings = [];
  if (!hasFile) errors.file = 'Attach the voucher or receipt.';
  if (!f.voucher_date) errors.voucher_date = 'Enter the voucher date.';
  else if (f.voucher_date > today) errors.voucher_date = 'The date is in the future.';
  else if (Date.parse(today) - Date.parse(f.voucher_date) > 90 * 864e5) warnings.push('This voucher is more than 90 days old. Check the date.');
  if (!String(f.pcv_ref || '').trim()) errors.pcv_ref = 'Enter the P.C.V. number.';
  if (!String(f.claimant || '').trim()) errors.claimant = 'Enter the claimant name.';
  if (!String(f.purpose || '').trim()) errors.purpose = 'Describe what the money was spent on.';
  const amt = Number(f.amount);
  if (!(amt > 0)) errors.amount = 'Enter an amount above RM 0.00.';
  else {
    if (toSen(amt) > toSen(MAX_PER_CLAIM)) errors.amount = `A single claim cannot exceed RM ${MAX_PER_CLAIM.toFixed(2)}. Split it into separate vouchers.`;
    if (toSen(amt) > toSen(cashInHand)) errors.amount = 'The amount is more than the petty cash left. Ask Finance for a top-up.';
  }
  if (!String(f.approved_by || '').trim()) errors.approved_by = 'Enter who approved this (Head of Department or Finance).';
  else if (String(f.approved_by).trim().toLowerCase() === String(f.claimant || '').trim().toLowerCase())
    errors.approved_by = 'The claimant cannot be the same person as the approver.';
  return { ok: Object.keys(errors).length === 0, errors, warnings };
}
