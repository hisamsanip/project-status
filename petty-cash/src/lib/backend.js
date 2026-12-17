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
  const p = must(await supabase.from('profiles').select('id,full_name,email,role').eq('id', session.user.id).single());
  return p;
}
export const onAuthChange = (cb) => supabase.auth.onAuthStateChange(() => cb()).data.subscription.unsubscribe;
export async function signIn(email, password) { must(await supabase.auth.signInWithPassword({ email, password })); }
export async function signUp({ email, password, full_name }) {
  must(await supabase.auth.signUp({ email, password, options: { data: { full_name } } }));
}
export const signOut = () => supabase.auth.signOut();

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

export async function uploadVoucher(file) {
  const { data: { user } } = await supabase.auth.getUser();
  const ext = (file.name.split('.').pop() || 'bin').toLowerCase();
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  must(await supabase.storage.from('vouchers').upload(path, file, { contentType: file.type }));
  return { path, previewUrl: URL.createObjectURL(file), name: file.name, type: file.type };
}
export const extractVoucher = (path, fileName) => fn('extract-voucher', { path, fileName });
export const submitClaim = (payload) => fn('submit-claim', { action: 'submit', ...payload });
export const retrySync = (id) => fn('submit-claim', { action: 'retry', id });
export async function documentUrl(path) {
  return must(await supabase.storage.from('vouchers').createSignedUrl(path, 600)).signedUrl;
}
// Void and top-up go through the server so Excel and Seha are updated in the same step.
export const voidEntry = (id, reason) => fn('submit-claim', { action: 'void', id, reason });
export const addTopup = ({ entry_date, pcv_ref, amount, note }) => fn('submit-claim', { action: 'topup', entry_date, pcv_ref, amount, note });
export async function listPeople() {
  return must(await supabase.from('profiles').select('id,full_name,email,role,created_at').order('created_at', { ascending: false }));
}
export async function setRole(id, role) { must(await supabase.from('profiles').update({ role }).eq('id', id)); }
export async function rejectPerson(id) { must(await supabase.rpc('reject_access_request', { p_id: id })); }
import { todayISO } from './format.js';
export const getToday = () => todayISO();
