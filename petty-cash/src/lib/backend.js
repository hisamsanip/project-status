// LIVE backend (Supabase). The demo build swaps this whole file for src/demo/backend.js,
// so both must expose exactly the same functions.
import { createClient } from '@supabase/supabase-js';
const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
export const isDemo = false;

const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const fn = async (name, body) => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep message */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
};

export async function getUser() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  return must(await supabase.from('profiles').select('id,full_name,email,role,designation,department,can_approve,signature_png').eq('id', session.user.id).single());
}
export const onAuthChange = (cb) => supabase.auth.onAuthStateChange(() => cb()).data.subscription.unsubscribe;
export async function signIn(email, password) { must(await supabase.auth.signInWithPassword({ email, password })); }
export async function signUp({ email, password, full_name }) {
  must(await supabase.auth.signUp({ email, password, options: { data: { full_name } } }));
}
export const signOut = () => supabase.auth.signOut();
export async function updateProfile({ designation, department, signature }) {
  must(await supabase.rpc('update_my_profile', { p_designation: designation ?? '', p_department: department ?? '', p_signature: signature ?? null }));
}

// ── files (receipts and the Finance PCV) ──
export async function uploadFile(file) {
  const { data: { user } } = await supabase.auth.getUser();
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  must(await supabase.storage.from('vouchers').upload(path, file, { contentType: file.type }));
  return { path, previewUrl: URL.createObjectURL(file), name: file.name, type: file.type };
}
export const extractReceipt = (path, fileName) => fn('extract-voucher', { path, fileName, kind: 'receipt' });
export const extractPcv = (path, fileName) => fn('extract-voucher', { path, fileName, kind: 'pcv' });
export async function fileUrl(path) { return must(await supabase.storage.from('vouchers').createSignedUrl(path, 600)).signedUrl; }

// ── requests (PCRF) ──
export async function listRequests() {
  return must(await supabase.from('petty_cash_requests').select('*').order('created_at', { ascending: false }));
}
export async function getRequest(id) {
  const request = must(await supabase.from('petty_cash_requests').select('*').eq('id', id).single());
  const [lines, sigs, entry] = await Promise.all([
    supabase.from('petty_cash_request_lines').select('*').eq('request_id', id).order('line_no').then(must),
    supabase.from('pcrf_signatures').select('*').eq('request_id', id).then(must),
    request.ledger_entry_id ? supabase.from('petty_cash_entries').select('id,sync_status,sync_error,document_link,status').eq('id', request.ledger_entry_id).maybeSingle().then(must) : Promise.resolve(null),
  ]);
  return { request, lines, sigs, entry };
}
export async function listApprovers() { return must(await supabase.rpc('list_approvers')); }
// The signature is never sent from the browser: the server signs with the one saved on the person's profile.
export const createRequest = ({ lines, approver_id, supersedes_id }) => fn('pcrf', { action: 'create', lines, approver_id, supersedes_id });
export const decideRequest = ({ id, decision, reason }) => fn('pcrf', { action: 'decide', id, decision, reason });
export async function downloadPcrf(id) {
  const { pdf, file_name } = await fn('pcrf', { action: 'pdf', id });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))], { type: 'application/pdf' })); a.download = file_name; a.click();
}
// The approval pack: signed PCRF + receipts as one PDF, to print and give to Finance.
export async function downloadApprovalPack(id) {
  const { pdf, file_name } = await fn('pcrf', { action: 'pack', id });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))], { type: 'application/pdf' })); a.download = file_name; a.click();
  return { pages: null };
}
export const refileApprovalPack = (id) => fn('pcrf', { action: 'refile_pack', id });
export const postPcv = ({ id, pcv_ref, pcv_date, pcv_amount, path }) => fn('pcv', { action: 'post', id, pcv_ref, pcv_date, pcv_amount, path });
export const acknowledgeCash = (id) => fn('pcv', { action: 'ack', id });
export const retrySync = (id) => fn('pcv', { action: 'retry', id });
export const voidRequest = (id, reason) => fn('pcv', { action: 'void_request', id, reason });

// ── the book (managers) ──
export async function listEntries() {
  return must(await supabase.from('petty_cash_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }));
}
export async function getTotals() {
  const r = must(await supabase.rpc('petty_cash_totals'));
  const t = Array.isArray(r) ? r[0] : r;
  return { debit: Number(t.debit), credit: Number(t.credit), claimCount: Number(t.claim_count) };
}
export async function getSettings() { return must(await supabase.from('petty_cash_settings').select('*').eq('id', 1).single()); }
export async function updateSettings(patch) { must(await supabase.from('petty_cash_settings').update(patch).eq('id', 1)); }
// Void and top-up go through the server so Excel and Seha are updated in the same step.
export const voidEntry = (id, reason) => fn('pcv', { action: 'void_entry', id, reason });
export const addTopup = ({ entry_date, pcv_ref, amount, note }) => fn('pcv', { action: 'topup', entry_date, pcv_ref, amount, note });

// ── people ──
export async function listPeople() {
  return must(await supabase.from('profiles').select('id,full_name,email,role,designation,department,can_approve,created_at').order('created_at', { ascending: false }));
}
export async function setRole(id, role) { must(await supabase.from('profiles').update({ role }).eq('id', id)); }
export async function updatePerson(id, patch) { must(await supabase.from('profiles').update(patch).eq('id', id)); }
export async function rejectPerson(id) { must(await supabase.rpc('reject_access_request', { p_id: id })); }
import { todayISO } from './format.js';
export const getToday = () => todayISO();
