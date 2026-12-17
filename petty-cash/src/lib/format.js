import { TZ } from './constants.js';
export const toSen = (v) => Math.round(Number(v) * 100);
export const fromSen = (s) => s / 100;
export const rm = (v) => 'RM ' + (Number(v) || 0).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit', timeZone: TZ }).replace(/ /g, '-');
};
// Each word capitalised; bin/binti/a/l/a/p stay lowercase (same rule as the PFMSB forms).
const LOWER = new Set(['bin', 'binti', 'bt', 'a/l', 'a/p', 'al', 'ap']);
export const formatPersonName = (s = '') =>
  s.trim().replace(/\s+/g, ' ').split(' ').map((w, i) => {
    const lw = w.toLowerCase();
    if (i > 0 && LOWER.has(lw)) return lw;
    return lw.charAt(0).toUpperCase() + lw.slice(1);
  }).join(' ');
export const safeFilePart = (s = '') => s.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-').slice(0, 30);
export const monthKey = (iso) => iso.slice(0, 7);
export const todayISO = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(now);
