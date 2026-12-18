export const MAX_PER_CLAIM = 250;            // RM per transaction (receipt line), per the form's rules
export const MAX_LINES = 7;                  // rows on the Petty Cash Request Form
export const DEFAULT_FLOAT = 5000;           // RM
export const DEFAULT_LOW_BALANCE = 1000;     // RM, warn Seha + finance below this
export const ROLES = ['pending', 'staff', 'finance', 'admin'];
export const MANAGER_ROLES = ['finance', 'admin'];
// Finance and administrators manage the book. Approvers (Heads of Department) may also read it, but cannot change it.
export const canSeeBook = (u) => !!u && (MANAGER_ROLES.includes(u.role) || (!!u.can_approve && ['staff', 'finance', 'admin'].includes(u.role)));
export const ACCEPTED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/webp'];
export const MAX_FILE_MB = 10;
export const TZ = 'Asia/Kuala_Lumpur';
