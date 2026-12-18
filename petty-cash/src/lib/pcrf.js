import { MAX_PER_CLAIM, MAX_LINES } from './constants.js';
import { toSen, fromSen } from './format.js';

// Status flow: Awaiting approval -> Approved -> PCV received -> Closed.  Awaiting approval -> Rejected (final;
// the requestor sends a new copy).  Any open request can be Voided by an administrator, with a reason.
export const STATUS = {
  AWAITING: 'Awaiting approval', REJECTED: 'Rejected', APPROVED: 'Approved',
  PCV: 'PCV received', CLOSED: 'Closed', VOIDED: 'Voided',
};
export const OPEN_STATUSES = [STATUS.AWAITING, STATUS.APPROVED, STATUS.PCV];

export const totalOfLines = (lines) => fromSen(lines.reduce((s, l) => s + toSen(l.amount || 0), 0));

// Rules printed on the Petty Cash Request Form: max RM250 per transaction, receipt attached,
// requestor cannot be the approver. The database enforces the same again.
export function validateRequest({ lines, requestorId, approverId, hasSignature }, { today }) {
  const errors = {};
  const lineErrors = lines.map(() => ({}));
  const warnings = [];
  if (!lines.length) errors.lines = 'Add at least one receipt.';
  if (lines.length > MAX_LINES) errors.lines = `A form has room for ${MAX_LINES} receipts. Send the rest in a new request.`;
  lines.forEach((l, i) => {
    const e = lineErrors[i];
    if (!l.receipt_path && !l.hasFile) e.file = 'Attach the receipt.';
    if (!l.receipt_date) e.receipt_date = 'Enter the receipt date.';
    else if (l.receipt_date > today) e.receipt_date = 'The date is in the future.';
    else if (Date.parse(today) - Date.parse(l.receipt_date) > 90 * 864e5) warnings.push(`Receipt ${i + 1} is more than 90 days old. Check the date.`);
    if (!String(l.receipt_no || '').trim()) e.receipt_no = 'Enter the receipt number.';
    if (!String(l.purpose || '').trim()) e.purpose = 'Describe what it was for.';
    const amt = Number(l.amount);
    if (!(amt > 0)) e.amount = 'Enter an amount above RM 0.00.';
    else if (toSen(amt) > toSen(MAX_PER_CLAIM)) e.amount = `One receipt cannot exceed RM ${MAX_PER_CLAIM.toFixed(2)}.`;
  });
  if (!approverId) errors.approver = 'Choose who will approve.';
  else if (approverId === requestorId) errors.approver = 'You cannot approve your own request. Choose someone else.';
  if (!hasSignature) errors.signature = 'Sign the form before sending it.';
  const ok = !Object.keys(errors).length && lineErrors.every((e) => !Object.keys(e).length);
  return { ok, errors, lineErrors, warnings };
}

// PCV must match the approved PCRF; cash released can't be less than the total.
export function validatePcv({ pcv_ref, pcv_date, pcv_amount }, request, { today }) {
  const errors = {};
  if (!String(pcv_ref || '').trim()) errors.pcv_ref = 'Enter the P.C.V. number.';
  if (!pcv_date) errors.pcv_date = 'Enter the voucher date.';
  else if (pcv_date > today) errors.pcv_date = 'The date is in the future.';
  const amt = Number(pcv_amount);
  if (!(amt > 0)) errors.pcv_amount = 'Enter the amount on the voucher.';
  else if (toSen(amt) !== toSen(request.total)) errors.pcv_amount = `The voucher must match the approved total of RM ${Number(request.total).toFixed(2)}.`;
  return { ok: !Object.keys(errors).length, errors };
}

// What should this person do next with this request? Drives the dashboard and the request page.
export function nextAction(req, userId) {
  const mine = req.requestor_id === userId;
  switch (req.status) {
    case STATUS.AWAITING:
      return req.approver_id === userId ? { who: 'you', label: 'Review and sign', key: 'decide' }
        : { who: req.approver_name, label: 'Waiting for ' + req.approver_name, key: 'wait' };
    case STATUS.APPROVED:
      return mine ? { who: 'you', label: 'Take the signed form to Finance, then upload the PCV', key: 'pcv' } : { who: req.requestor_name, label: 'Waiting for the PCV', key: 'wait' };
    case STATUS.PCV:
      return mine ? { who: 'you', label: 'Confirm you received the cash', key: 'ack' } : { who: req.requestor_name, label: 'Waiting for cash acknowledgement', key: 'wait' };
    case STATUS.REJECTED:
      return mine ? { who: 'you', label: 'Fix it and send a new request', key: 'resubmit' } : { who: null, label: 'Rejected', key: 'none' };
    default:
      return { who: null, label: req.status, key: 'none' };
  }
}

// Phones send big HEIC/JPEG. The server only needs a normal JPEG, so shrink in the browser (long edge 2000px).
export function fitSize(w, h, max = 2000) {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.round(w * k), height: Math.round(h * k) };
}
