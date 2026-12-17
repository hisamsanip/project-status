// DEMO backend: everything lives in memory. Same functions as src/lib/backend.js.
import { summarize, totalsOf } from '../lib/balance.js';
import { MAX_PER_CLAIM, DEFAULT_FLOAT, DEFAULT_LOW_BALANCE } from '../lib/constants.js';
import { formatPersonName, safeFilePart, monthKey, todayISO, rm } from '../lib/format.js';
import { SAMPLES } from './sampleVouchers.js';
export const isDemo = true;

const USERS = {
  'staff@demo': { id: 'u-staff', full_name: 'Nur Afiqah binti Ibrahim', email: 'staff@demo', role: 'staff' },
  'finance@demo': { id: 'u-fin', full_name: 'Farah Nadia Zainol', email: 'finance@demo', role: 'finance' },
  'admin@demo': { id: 'u-admin', full_name: 'Hisam Sanip', email: 'admin@demo', role: 'admin' },
  'pending@demo': { id: 'u-pend', full_name: 'Aiman Hakim', email: 'pending@demo', role: 'pending' },
};
let current = null;
const listeners = new Set();
const notify = () => listeners.forEach((f) => f());
let today = todayISO();
let sampleIx = 0;
let nextId = 10;

const db = {
  settings: { id: 1, float_amount: DEFAULT_FLOAT, low_balance: DEFAULT_LOW_BALANCE },
  entries: [
    { id: 'e1', entry_type: 'opening', entry_date: '2026-11-30', pcv_ref: '', payee: 'Petty Cash Balance As of November 2026', amount: 284.5, status: 'Posted', sync_status: 'synced', created_by: 'u-admin', created_at: '2026-12-01T01:00:00Z' },
    { id: 'e2', entry_type: 'topup', entry_date: '2026-12-10', pcv_ref: 'MYIT2612078146742', payee: 'Petty Cash Disbursement - Hisam Sanip', amount: 4715.5, status: 'Posted', sync_status: 'synced', created_by: 'u-admin', created_at: '2026-12-10T02:00:00Z' },
    { id: 'e3', entry_type: 'claim', entry_date: '2026-12-14', pcv_ref: '92200026', payee: 'Hastika binti Sulaiman', purpose: 'Meeting refreshments', approved_by: 'Hisam Sanip', amount: 163.2, status: 'Posted', sync_status: 'synced', document_link: '#', created_by: 'u-staff', created_at: '2026-12-14T03:00:00Z' },
  ],
  people: Object.values(USERS),
  outbox: [],
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const need = (cond, msg) => { if (!cond) throw new Error(msg); };
const isMgr = () => current && ['finance', 'admin'].includes(current.role);

export async function getUser() { return current ? clone(current) : null; }
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }
export async function signIn(email) { await wait(200); const u = USERS[email.trim().toLowerCase()]; need(u, 'Demo accounts: staff@demo, finance@demo, admin@demo, pending@demo (any password).'); current = u; notify(); }
export async function signUp({ full_name, email }) { await wait(200); const u = { id: 'u' + nextId++, full_name, email, role: 'pending' }; USERS[email] = u; db.people.unshift(u);
  db.outbox.unshift({ kind: 'email', to: 'Administrators', subject: `Access request: ${full_name}`, body: `${full_name} (${email}) asked for access to Tunai.` }); current = u; notify(); }
export async function signOut() { current = null; notify(); }

export async function listEntries() {
  await wait(80);
  const all = clone(db.entries).sort((a, b) => (b.entry_date + b.created_at).localeCompare(a.entry_date + a.created_at));
  return isMgr() ? all : all.filter((e) => e.entry_type !== 'claim' || e.created_by === current.id);
}
export async function getTotals() { return totalsOf(db.entries); }
export async function getSettings() { return clone(db.settings); }
export async function updateSettings(patch) { need(isMgr(), 'Only Finance or an Administrator can change settings.'); Object.assign(db.settings, patch); }

export async function uploadVoucher(file) {
  await wait(250);
  return { path: 'demo/' + file.name, previewUrl: URL.createObjectURL(file), name: file.name, type: file.type };
}
export async function extractVoucher(path, fileName) {
  await wait(1400);
  const byName = /blur|bad|unread/i.test(fileName) ? 'fail' : null;
  if (byName) throw new Error('Could not read this file. Retype the details below, or upload a clearer photo.');
  const s = SAMPLES[sampleIx++ % SAMPLES.length];
  const prefix = (fileName.match(/^(\d{6,})_/) || [])[1];     // PCV ref from file name, like the workbook guide
  return { ...clone(s), pcv_ref: prefix || s.pcv_ref, claimant_hint: current?.full_name || '' };
}
function summaryNow() { return summarize(db.entries, db.settings); }

export async function submitClaim(p) {
  await wait(700);
  need(current, 'Please sign in.');
  need(p.amount > 0 && p.amount <= MAX_PER_CLAIM, `A single claim cannot exceed RM ${MAX_PER_CLAIM.toFixed(2)}.`);
  need(p.claimant.trim().toLowerCase() !== p.approved_by.trim().toLowerCase(), 'The claimant cannot be the same person as the approver.');
  need(!db.entries.some((e) => e.pcv_ref === p.pcv_ref && e.entry_type === 'claim' && e.status !== 'Voided'), `P.C.V. ${p.pcv_ref} is already recorded.`);
  const before = summaryNow();
  need(p.amount <= before.cashInHand, 'The amount is more than the petty cash left.');
  const claimant = formatPersonName(p.claimant);
  const folder = `Petty Cash/Processed/${monthKey(p.voucher_date)}`;
  const fileName = `${p.pcv_ref}_${p.voucher_date}_${safeFilePart(claimant)}.${(p.file_name.split('.').pop() || 'pdf').toLowerCase()}`;
  const entry = { id: 'e' + nextId++, entry_type: 'claim', entry_date: p.voucher_date, pcv_ref: p.pcv_ref, payee: claimant, merchant: p.merchant, receipt_no: p.receipt_no, purpose: p.purpose, approved_by: formatPersonName(p.approved_by), amount: p.amount, status: 'Posted', sync_status: 'synced', document_path: p.path, document_link: `https://prma.sharepoint.com/sites/FMD/…/${folder}/${fileName}`, created_by: current.id, created_at: new Date().toISOString() };
  db.entries.push(entry);
  const after = summaryNow();
  db.outbox.unshift({ kind: 'excel', at: new Date().toISOString(), title: 'Row added to PCV Log (PETTY CASH BOOK-Hisam.xlsx)',
    rows: { Date: entry.entry_date, 'PCV Ref': entry.pcv_ref, Payee: claimant, Debit: '', Credit: p.amount.toFixed(2), Status: 'Approved', 'Document Link': fileName, 'Uploaded By': current.full_name, 'Review Note': `Reviewed by uploader. Approved by ${entry.approved_by}.` },
    filedAs: `${folder}/${fileName}` });
  const lowLine = after.low ? `⚠ Below the ${rm(after.lowThreshold)} alert level. Ask Finance for a top-up.` : '';
  db.outbox.unshift({ kind: 'seha', at: new Date().toISOString(), title: `Petty cash claim ${entry.pcv_ref}: ${rm(p.amount)} (${claimant})`,
    rows: { Claimant: claimant, 'P.C.V.': entry.pcv_ref, Purpose: p.purpose, Amount: rm(p.amount), 'Approved by': entry.approved_by, 'Balance before': rm(before.cashInHand), 'Balance now': `${rm(after.cashInHand)} of ${rm(after.float)} (${after.pctLeft}% left)`, Alert: lowLine || 'None' } });
  return { entry: clone(entry), balance: after, balanceBefore: before.cashInHand, sync: { excel: 'ok', seha: 'ok' } };
}
export async function retrySync() { await wait(300); }
export async function documentUrl() { return null; }
export async function voidEntry(id, reason) {
  need(isMgr(), 'Only Finance or an Administrator can void an entry.'); need(reason.trim().length >= 5, 'Give a reason (at least 5 characters).');
  const e = db.entries.find((x) => x.id === id); e.status = 'Voided'; e.void_reason = reason;
  db.outbox.unshift({ kind: 'seha', at: new Date().toISOString(), title: `Voided: ${e.pcv_ref || e.payee}`, rows: { Reason: reason, 'Balance now': rm(summaryNow().cashInHand) } });
}
export async function addTopup({ entry_date, pcv_ref, amount, note }) {
  need(isMgr(), 'Only Finance or an Administrator can record a top-up.'); need(amount > 0, 'Enter an amount above RM 0.00.');
  db.entries.push({ id: 'e' + nextId++, entry_type: 'topup', entry_date, pcv_ref, payee: note || 'Petty Cash Replenishment', amount, status: 'Posted', sync_status: 'synced', created_by: current.id, created_at: new Date().toISOString() });
  const s = summaryNow();
  db.outbox.unshift({ kind: 'seha', at: new Date().toISOString(), title: `Top-up recorded: ${rm(amount)}`, rows: { 'Balance now': `${rm(s.cashInHand)} of ${rm(s.float)}` } });
}
export async function listPeople() { need(isMgr(), 'Not allowed.'); return clone(db.people); }
export async function setRole(id, role) { need(current?.role === 'admin', 'Only an Administrator can change roles.'); db.people.find((p) => p.id === id).role = role; }
export async function rejectPerson(id) { need(current?.role === 'admin', 'Only an Administrator can reject.'); db.people = db.people.filter((p) => p.id !== id); }

// demo-only helpers used by the Outbox page
export const getOutbox = () => clone(db.outbox);
export function demoReset() { location.reload(); }
export const getToday = () => today;
export const setToday = (d) => { today = d; };
