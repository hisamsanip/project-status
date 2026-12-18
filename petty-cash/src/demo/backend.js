// DEMO backend: everything lives in memory. Same functions as src/lib/backend.js.
import { summarize, totalsOf } from '../lib/balance.js';
import { MAX_PER_CLAIM, MAX_LINES, DEFAULT_FLOAT, DEFAULT_LOW_BALANCE } from '../lib/constants.js';
import { formatPersonName, safeFilePart, todayISO, rm, toSen, fromSen } from '../lib/format.js';
import { STATUS } from '../lib/pcrf.js';
import { SAMPLES } from './sampleVouchers.js';
export const isDemo = true;

// Small hand-drawn-looking signatures for the seeded people (people who sign in the demo draw their own).
const squiggle = (c, k) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100" viewBox="0 0 300 100"><path d="M10 60 C 40 ${10 + k} 60 ${95 - k} 90 50 S 140 20 170 ${60 + k} S 230 90 290 ${30 + k}" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/></svg>`);
const USERS = {
  'staff@demo': { id: 'u-staff', full_name: 'Nur Afiqah binti Ibrahim', email: 'staff@demo', role: 'staff', designation: 'Executive', department: 'Operations', can_approve: false, signature_png: null },
  'staff2@demo': { id: 'u-staff2', full_name: 'Hastika binti Sulaiman', email: 'staff2@demo', role: 'staff', designation: 'Admin Executive', department: 'Operations', can_approve: false, signature_png: squiggle('#14206b', 20) },
  'admin@demo': { id: 'u-admin', full_name: 'Hisam Sanip', email: 'admin@demo', role: 'admin', designation: 'General Manager', department: 'Management', can_approve: true, signature_png: squiggle('#14206b', 5) },
  'anita@demo': { id: 'u-anita', full_name: 'Nor Anita', email: 'anita@demo', role: 'staff', designation: 'Head of Department', department: 'Operations', can_approve: true, signature_png: squiggle('#14206b', 50) },
  'pending@demo': { id: 'u-pend', full_name: 'Aiman Hakim', email: 'pending@demo', role: 'pending', designation: null, department: null, can_approve: false, signature_png: null },
};
let current = null;
const listeners = new Set();
const notify = () => listeners.forEach((f) => f());
let today = todayISO();
let sampleIx = 0, pcvIx = 0, nextId = 10, nextPcrf = 2;
const now = () => new Date().toISOString();

const db = {
  settings: { id: 1, float_amount: DEFAULT_FLOAT, low_balance: DEFAULT_LOW_BALANCE },
  entries: [
    { id: 'e1', entry_type: 'opening', entry_date: '2026-11-30', pcv_ref: '', payee: 'Petty Cash Balance As of November 2026', amount: 284.5, status: 'Posted', sync_status: 'synced', created_by: 'u-admin', created_at: '2026-12-01T01:00:00Z' },
    { id: 'e2', entry_type: 'topup', entry_date: '2026-12-10', pcv_ref: 'MYIT2612078146742', payee: 'Petty Cash Disbursement - Hisam Sanip', amount: 4715.5, status: 'Posted', sync_status: 'synced', created_by: 'u-admin', created_at: '2026-12-10T02:00:00Z' },
    { id: 'e3', entry_type: 'claim', entry_date: '2026-12-14', pcv_ref: '92200026', payee: 'Hastika binti Sulaiman', purpose: 'Meeting refreshments', approved_by: 'Hisam Sanip', amount: 163.2, status: 'Posted', sync_status: 'synced', document_link: '#', created_by: 'u-staff2', created_at: '2026-12-14T03:00:00Z' },
  ],
  people: Object.values(USERS),
  requests: [], lines: [], sigs: [],
  outbox: [],
};
// One request already waiting for the administrator, so the approval queue is not empty on first look.
db.requests.push({ id: 'r1', pcrf_no: 'PCRF-00001', request_date: '2026-12-17', requestor_id: 'u-staff2', requestor_name: 'Hastika binti Sulaiman', requestor_designation: 'Admin Executive', requestor_department: 'Operations',
  approver_id: 'u-admin', approver_name: 'Hisam Sanip', status: STATUS.AWAITING, total: 120.5, created_at: '2026-12-17T03:00:00Z', pcv_ref: null, ledger_entry_id: null });
db.lines.push({ id: 'l1', request_id: 'r1', line_no: 1, receipt_date: '2026-12-16', receipt_no: 'K-2231', purpose: 'Cleaning supplies for pantry', amount: 75, receipt_path: 'demo/k2231.jpg' },
  { id: 'l2', request_id: 'r1', line_no: 2, receipt_date: '2026-12-16', receipt_no: 'K-2232', purpose: 'Bottled water for visitors', amount: 45.5, receipt_path: 'demo/k2232.jpg' });
db.sigs.push({ id: 's1', request_id: 'r1', role: 'requestor', signer_id: 'u-staff2', signer_name: 'Hastika binti Sulaiman', designation: 'Admin Executive', signature_png: USERS['staff2@demo'].signature_png, signed_at: '2026-12-17T03:00:00Z' });

const clone = (x) => JSON.parse(JSON.stringify(x));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
const isMgr = () => current && current.role === 'admin';
const person = (id) => db.people.find((p) => p.id === id);
const visible = (r) => r.requestor_id === current.id || r.approver_id === current.id || isMgr();
const out = (o) => db.outbox.unshift({ at: now(), ...o });
const summaryNow = () => summarize(db.entries, db.settings);
const mail = (to, subject, body) => out({ kind: 'email', to: person(to)?.email || to, subject, body });

export async function getUser() { return current ? clone(current) : null; }
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }
export async function signIn(email) { await wait(200); const u = USERS[email.trim().toLowerCase()]; need(u, 'Demo accounts: staff@demo, staff2@demo, admin@demo, anita@demo, pending@demo (any password).'); current = u; notify(); }
export async function signUp({ full_name, email }) { await wait(200); const u = { id: 'u' + nextId++, full_name, email, role: 'pending', designation: null, department: null, can_approve: false, signature_png: null }; USERS[email] = u; db.people.unshift(u);
  out({ kind: 'email', to: 'Administrators', subject: `Access request: ${full_name}`, body: `${full_name} (${email}) asked for access to Tunai.` }); current = u; notify(); }
export async function signOut() { current = null; notify(); }
export async function updateProfile({ designation, department, signature }) {
  need(current && current.role !== 'pending', 'This account is not approved yet.');
  current.designation = (designation || '').trim() || null; current.department = (department || '').trim() || null;
  if (signature) current.signature_png = signature;
}

// ── files ──
export async function uploadFile(file) { await wait(250); return { path: 'demo/' + file.name, previewUrl: URL.createObjectURL(file), name: file.name, type: file.type }; }
export async function extractReceipt(path, fileName) {
  await wait(900);
  if (/blur|bad|unread/i.test(fileName)) throw new Error('Could not read this file. Retype the details below, or upload a clearer photo.');
  return clone(SAMPLES[sampleIx++ % SAMPLES.length]);
}
export async function extractPcv(path, fileName, hint = {}) {
  await wait(900);
  if (/blur|bad|unread/i.test(fileName)) throw new Error('Could not read this file. Retype the details below, or upload a clearer photo.');
  const prefix = (fileName.match(/^(\d{6,})/) || [])[1];
  const total = hint.total ?? 0;
  return { pcv_date: today, pcv_ref: prefix || '9220003' + (pcvIx++ % 10), pay_to: /other/i.test(fileName) ? 'Someone Else' : hint.payTo || '', amount_words: '', amount: /wrong/i.test(fileName) ? Math.max(total - 10, 1) : total, confidence: { date: 0.95, pcv_ref: 0.9, pay_to: 0.9, amount: 0.97 } };
}
export async function fileUrl() { return null; }

// ── people / approvers ──
export async function listApprovers() { return db.people.filter((p) => p.can_approve && ['staff', 'admin'].includes(p.role)).map(({ id, full_name, designation, department }) => ({ id, full_name, designation, department })); }
export async function listPeople() { need(isMgr(), 'Not allowed.'); return clone(db.people).map(({ signature_png, ...p }) => p); }
export async function setRole(id, role) { need(current?.role === 'admin', 'Only an Administrator can change roles.'); need(id !== current.id, 'You cannot change your own role.'); person(id).role = role; }
export async function updatePerson(id, patch) { need(current?.role === 'admin', 'Only an Administrator can do this.'); Object.assign(person(id), patch); }
export async function rejectPerson(id) { need(current?.role === 'admin', 'Only an Administrator can reject.'); db.people = db.people.filter((p) => p.id !== id); }

// ── requests (same rules as the database) ──
export async function listRequests() { await wait(80); return clone(db.requests.filter(visible)).sort((a, b) => b.created_at.localeCompare(a.created_at)); }
export async function getRequest(id) {
  await wait(60);
  const request = db.requests.find((r) => r.id === id); need(request && visible(request), 'Request not found.');
  const entry = request.ledger_entry_id ? db.entries.find((e) => e.id === request.ledger_entry_id) : null;
  return clone({ request, lines: db.lines.filter((l) => l.request_id === id).sort((a, b) => a.line_no - b.line_no), sigs: db.sigs.filter((s) => s.request_id === id), entry });
}
export async function createRequest({ lines, approver_id, supersedes_id }) {
  await wait(600);
  need(current && ['staff', 'admin'].includes(current.role), 'This account is not approved to use Tunai.');
  need(current.designation && current.department, 'You must add your designation and department in Profile first.');
  need(approver_id !== current.id, 'You cannot approve your own request. Choose someone else.');
  const ap = person(approver_id); need(ap && ap.can_approve, 'That person is not an approver.');
  const signature = current.signature_png; need(signature, 'Create your signature in Profile first.');
  need(lines.length >= 1 && lines.length <= MAX_LINES, `A request needs 1 to ${MAX_LINES} receipts.`);
  lines.forEach((l) => need(Number(l.amount) > 0 && toSen(l.amount) <= toSen(MAX_PER_CLAIM), `One receipt cannot exceed RM ${MAX_PER_CLAIM.toFixed(2)}.`));
  if (supersedes_id) {
    const old = db.requests.find((r) => r.id === supersedes_id);
    need(old && old.requestor_id === current.id && old.status === STATUS.REJECTED, 'Only your own rejected request can be resent.');
    need(!db.requests.some((r) => r.supersedes_id === supersedes_id), 'This request was already resent.');
  }
  const id = 'r' + nextId++;
  const total = fromSen(lines.reduce((s, l) => s + toSen(l.amount), 0));
  const r = { id, pcrf_no: 'PCRF-' + String(nextPcrf++).padStart(5, '0'), request_date: today, requestor_id: current.id, requestor_name: formatPersonName(current.full_name), requestor_designation: current.designation, requestor_department: current.department,
    approver_id, approver_name: formatPersonName(ap.full_name), status: STATUS.AWAITING, total, created_at: now(), supersedes_id: supersedes_id || null, pcv_ref: null, ledger_entry_id: null };
  db.requests.push(r);
  lines.forEach((l, i) => db.lines.push({ id: id + 'l' + i, request_id: id, line_no: i + 1, receipt_date: l.receipt_date, receipt_no: l.receipt_no.trim(), purpose: l.purpose.trim(), amount: Number(l.amount), receipt_path: l.receipt_path }));
  db.sigs.push({ id: id + 's', request_id: id, role: 'requestor', signer_id: current.id, signer_name: r.requestor_name, designation: r.requestor_designation, signature_png: signature, signed_at: now() });
  mail(approver_id, `Please sign ${r.pcrf_no}: ${rm(total)} petty cash request from ${r.requestor_name}`, `${r.requestor_name} (${r.requestor_department}) asks you to approve ${r.pcrf_no} for ${rm(total)}. Open the request, check the receipts, then sign or reject it.`);
  return { request: clone(r), email: 'sent' };
}
export async function decideRequest({ id, decision, reason }) {
  await wait(500);
  const r = db.requests.find((x) => x.id === id); need(r, 'Request not found.');
  need(r.approver_id === current.id, 'Only the chosen approver can decide this request.');
  need(r.status === STATUS.AWAITING, `This request is already ${r.status.toLowerCase()}.`);
  if (decision === 'approve') {
    need(current.designation && current.department, 'You must add your designation and department in Profile first.');
    const signature = current.signature_png; need(signature, 'Create your signature in Profile first.');
    db.sigs.push({ id: id + 'a', request_id: id, role: 'approver', signer_id: current.id, signer_name: formatPersonName(current.full_name), designation: current.designation, signature_png: signature, signed_at: now() });
    r.status = STATUS.APPROVED; r.decided_at = now();
    const n = db.lines.filter((l) => l.request_id === id).length, folder = `Petty Cash/${r.request_date.slice(0, 7)}/${r.pcrf_no}`;
    Object.assign(r, { approval_pack_path: `packs/${id}-approval.pdf`, approval_pack_status: 'ok', approval_pack_link: `https://sharepoint.example/${folder}/${r.pcrf_no}_1-approval-pack.pdf` });
    out({ kind: 'file', title: `Approval pack filed in SharePoint (${r.pcrf_no})`, filedAs: `${folder}/${r.pcrf_no}_1-approval-pack.pdf`,
      pack: `One PDF to print: ${r.pcrf_no} (signed by ${r.requestor_name} and ${r.approver_name}) + ${n} receipt${n > 1 ? 's' : ''}` });
    mail(r.requestor_id, `${r.pcrf_no} approved`, `${r.approver_name} approved ${r.pcrf_no} (${rm(r.total)}). Open the request, download the approval pack (signed form and receipts), print it and give it to Finance to get the P.C.V. Then upload the P.C.V. in Tunai.`);
  } else {
    need((reason || '').trim().length >= 5, 'Give a reason (at least 5 characters).');
    r.status = STATUS.REJECTED; r.decided_at = now(); r.reject_reason = reason.trim();
    mail(r.requestor_id, `${r.pcrf_no} rejected`, `${r.approver_name} rejected ${r.pcrf_no}. Reason: ${r.reject_reason}. Fix it and send a new request. The rejected form is kept for the record.`);
  }
  return { request: clone(r), email: 'sent' };
}
export async function downloadPcrf() { throw new Error('PDF download is not available in test mode.'); }
export async function downloadApprovalPack(id) {
  await wait(300);
  const r = db.requests.find((x) => x.id === id); need(r && visible(r), 'Request not found.');
  need([STATUS.APPROVED, STATUS.PCV, STATUS.CLOSED].includes(r.status), 'The approval pack is made once the request is approved.');
  return { demo: true, pages: 1 + db.lines.filter((l) => l.request_id === id).length };
}
export async function refileApprovalPack(id) { await wait(300); const r = db.requests.find((x) => x.id === id); need(r, 'Request not found.'); r.approval_pack_status = 'ok'; }

export async function postPcv({ id, pcv_ref, pcv_date, pcv_amount }) {
  await wait(800);
  const r = db.requests.find((x) => x.id === id); need(r, 'Request not found.');
  need(r.requestor_id === current.id, 'Only the requestor can upload the PCV.');
  need(r.status === STATUS.APPROVED, `The PCV can only be added to an approved request (this one is ${r.status.toLowerCase()}).`);
  need((pcv_ref || '').trim(), 'Enter the P.C.V. number.');
  need(pcv_date && pcv_date <= today, 'Check the voucher date.');
  need(toSen(pcv_amount) === toSen(r.total), `The voucher amount (${rm(pcv_amount)}) must match the approved total (${rm(r.total)}).`);
  need(!db.entries.some((e) => e.pcv_ref === pcv_ref.trim() && e.entry_type === 'claim' && e.status !== 'Voided'), `P.C.V. ${pcv_ref.trim()} is already recorded.`);
  const before = summaryNow();
  need(r.total <= before.cashInHand, `The petty cash left (${rm(before.cashInHand)}) is less than this request. Ask Finance for a top-up.`);
  const lines = db.lines.filter((l) => l.request_id === id).sort((a, b) => a.line_no - b.line_no);
  const e = { id: 'e' + nextId++, entry_type: 'claim', entry_date: pcv_date, pcv_ref: pcv_ref.trim(), payee: r.requestor_name, receipt_no: lines.map((l) => l.receipt_no).join(', '), purpose: lines.map((l) => l.purpose).join('; '),
    approved_by: r.approver_name, amount: r.total, status: 'Posted', sync_status: 'synced', request_id: id, created_by: current.id, created_at: now() };
  db.entries.push(e);
  Object.assign(r, { status: STATUS.PCV, pcv_ref: e.pcv_ref, pcv_date, pcv_amount: Number(pcv_amount), pcv_posted_at: now(), ledger_entry_id: e.id, pack_path: `packs/${id}.pdf` });
  const after = summaryNow();
  const month = r.request_date.slice(0, 7), fileName = `${r.pcrf_no}_2-final-pack_PCV-${safeFilePart(e.pcv_ref)}.pdf`;
  out({ kind: 'excel', title: 'Row added to PCV Log (PETTY CASH BOOK-Hisam.xlsx)',
    rows: { Date: pcv_date, 'PCV Ref': e.pcv_ref, Payee: r.requestor_name, Debit: '', Credit: Number(r.total).toFixed(2), Status: 'Approved', 'Document Link': fileName, 'Uploaded By': current.full_name, 'Review Note': `${r.pcrf_no}: requested by ${r.requestor_name}, approved by ${r.approver_name}, PCV uploaded by ${current.full_name}.` },
    filedAs: `Petty Cash/${month}/${r.pcrf_no}/${fileName}`, pack: `Final pack, one PDF: ${r.pcrf_no} (signed) + PCV ${e.pcv_ref} + ${lines.length} receipt${lines.length > 1 ? 's' : ''}` });
  out({ kind: 'seha', title: `Petty cash ${r.pcrf_no} PCV ${e.pcv_ref}: ${rm(r.total)} (${r.requestor_name})`,
    rows: { Requestor: r.requestor_name, 'P.C.V.': e.pcv_ref, Purpose: e.purpose, Amount: rm(r.total), 'Approved by': r.approver_name, 'Balance before': rm(before.cashInHand), 'Balance now': `${rm(after.cashInHand)} of ${rm(after.float)} (${after.pctLeft}% left)`,
      Alert: after.low ? `⚠ Below the ${rm(after.lowThreshold)} alert level. Ask Finance for a top-up.` : 'None', Next: 'Cash is released by Finance. Waiting for the requestor to confirm receipt.' } });
  return { request: clone(r), balance: after, balanceBefore: before.cashInHand, sync: { excel: 'ok', seha: 'ok' } };
}
export async function acknowledgeCash(id) {
  await wait(400);
  const r = db.requests.find((x) => x.id === id); need(r, 'Request not found.');
  need(r.requestor_id === current.id, 'Only the requestor can confirm receiving the cash.');
  need(r.status === STATUS.PCV, `There is no cash to confirm on a ${r.status.toLowerCase()} request.`);
  r.status = STATUS.CLOSED; r.cash_ack_at = now();
  out({ kind: 'seha', title: `Petty cash ${r.pcrf_no} closed: ${r.requestor_name} received ${rm(r.total)}`, rows: { Type: 'Closed', 'P.C.V.': r.pcv_ref, 'Balance now': rm(summaryNow().cashInHand), Next: 'Nothing more to do.' } });
  return { request: clone(r), seha: 'ok' };
}
export async function retrySync() { await wait(300); }
export async function voidRequest(id, reason) {
  need(isMgr(), 'Only an Administrator can void a request.'); need((reason || '').trim().length >= 5, 'Give a reason (at least 5 characters).');
  const r = db.requests.find((x) => x.id === id); need(r, 'Request not found.');
  need(![STATUS.VOIDED, STATUS.REJECTED].includes(r.status), `A ${r.status.toLowerCase()} request does not need voiding.`);
  if (r.ledger_entry_id) { const e = db.entries.find((x) => x.id === r.ledger_entry_id); e.status = 'Voided'; e.void_reason = reason.trim();
    out({ kind: 'seha', title: `Voided: ${r.pcrf_no} (PCV ${r.pcv_ref})`, rows: { Reason: reason.trim(), 'Balance now': rm(summaryNow().cashInHand) } }); }
  r.status = STATUS.VOIDED; r.void_reason = reason.trim();
  return { request: clone(r) };
}

// ── the book ──
export async function listEntries() { await wait(80); need(isMgr() || (current?.can_approve && ['staff', 'admin'].includes(current.role)), 'Not allowed.'); return clone(db.entries).sort((a, b) => (b.entry_date + b.created_at).localeCompare(a.entry_date + a.created_at)); }
export async function getTotals() { return totalsOf(db.entries); }
export async function getSettings() { return clone(db.settings); }
export async function updateSettings(patch) { need(isMgr(), 'Only an Administrator can change settings.'); Object.assign(db.settings, patch); }
export async function voidEntry(id, reason) {
  need(isMgr(), 'Only an Administrator can void an entry.'); need(reason.trim().length >= 5, 'Give a reason (at least 5 characters).');
  const e = db.entries.find((x) => x.id === id);
  need(!e.request_id, 'This entry belongs to a request. Void the request instead.');
  e.status = 'Voided'; e.void_reason = reason;
  out({ kind: 'seha', title: `Voided: ${e.pcv_ref || e.payee}`, rows: { Reason: reason, 'Balance now': rm(summaryNow().cashInHand) } });
}
export async function addTopup({ entry_date, pcv_ref, amount, note }) {
  need(isMgr(), 'Only an Administrator can record a top-up.'); need(amount > 0, 'Enter an amount above RM 0.00.');
  db.entries.push({ id: 'e' + nextId++, entry_type: 'topup', entry_date, pcv_ref, payee: note || 'Petty Cash Replenishment', amount, status: 'Posted', sync_status: 'synced', created_by: current.id, created_at: now() });
  const s = summaryNow();
  out({ kind: 'seha', title: `Top-up recorded: ${rm(amount)}`, rows: { 'Balance now': `${rm(s.cashInHand)} of ${rm(s.float)}` } });
}

// demo-only helpers used by the Outbox page
export const getOutbox = () => clone(db.outbox);
export function demoReset() { location.reload(); }
export const getToday = () => today;
export const setToday = (d) => { today = d; };
