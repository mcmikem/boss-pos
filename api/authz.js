export const TILL_ROLE = 'till';
export const MANAGER_ROLE = 'manager';
export const CASHIER_ROLE = 'cashier';
export const MANAGER_REQUIRED_CODE = 'MANAGER_REQUIRED';

export function managerAllowed(auth, staffCount) {
  if (!auth || typeof auth !== 'object') return false;
  if (auth.role === MANAGER_ROLE) return true;
  if (auth.role === CASHIER_ROLE) return false;
  return (staffCount || 0) === 0;
}

// How long a seller may undo their own just-rung sale without a manager.
export const SELF_UNDO_WINDOW_MS = 60 * 1000;

// Undo of your own just-rung sale, for a seller who is not a manager. Kept as a
// pure decision so the boundaries are pinned by tests rather than by prose: the
// SAME person, inside the window, a live sale, refund only. Anything else is a
// manager's job — widening this is a one-line change someone must notice.
export function selfUndoAllowed({ saleStaffId, saleActorId, actorId, ageMs, refunded, voided, windowMs = SELF_UNDO_WINDOW_MS } = {}) {
  if (!actorId) return false;
  if (refunded || voided) return false;
  const mine = String(saleStaffId || '') === String(actorId) || String(saleActorId || '') === String(actorId);
  if (!mine) return false;
  if (!Number.isFinite(ageMs) || ageMs < 0) return false;
  return ageMs <= windowMs;
}


// Wrong PINs: every fifth miss in a row locks for longer. A 4-digit PIN has only
// 10,000 values, so a flat short wait let someone try them all in a day.
export const PIN_LOCK_STEPS_MS = [30 * 1000, 5 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000];
export const PIN_FORGET_AFTER_MS = 24 * 60 * 60 * 1000;

export function pinFailure({ failures = 0, lastFailedAt = 0, now, every = 5 }) {
  const stale = !lastFailedAt || now - lastFailedAt > PIN_FORGET_AFTER_MS;
  const count = (stale ? 0 : failures) + 1;
  if (count % every !== 0) return { failures: count, lockedUntil: 0 };
  const step = Math.min(count / every - 1, PIN_LOCK_STEPS_MS.length - 1);
  return { failures: count, lockedUntil: now + PIN_LOCK_STEPS_MS[step] };
}

export function lockMessage(ms) {
  const minutes = Math.ceil(ms / 60000);
  const wait = ms <= 60000 ? `${Math.ceil(ms / 1000)} seconds` : minutes < 60 ? `${minutes} minutes` : `${Math.ceil(minutes / 60)} hours`;
  return `Too many attempts. Try again in ${wait}.`;
}

// A seller may remove their own mistake on the day they made it. Anything else
// is the manager's. Days are Kampala days (UTC+3).
export function ownEntryToday({ entryActorIds = [], actorId, createdAt, now = Date.now() }) {
  if (!actorId || !entryActorIds.some((id) => String(id || '') === String(actorId))) return false;
  const at = Date.parse(String(createdAt || ''));
  if (!Number.isFinite(at)) return false;
  const day = (ms) => new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return day(at) === day(now);
}
