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

const kampalaDay = (ms) => new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

export function pinFailure({ failures = 0, lastFailedAt = 0, now, every = 5, steps = PIN_LOCK_STEPS_MS, daily = false }) {
  const stale = !lastFailedAt || (daily ? kampalaDay(lastFailedAt) !== kampalaDay(now) : now - lastFailedAt > PIN_FORGET_AFTER_MS);
  const count = (stale ? 0 : failures) + 1;
  if (count % every !== 0) return { failures: count, lockedUntil: 0 };
  const step = Math.min(count / every - 1, steps.length - 1);
  return { failures: count, lockedUntil: now + steps[step] };
}

// Two counts guard each PIN door. The connection count is wiped by a right PIN,
// so honest typos never add up. The day count is not: a seller cannot guess the
// manager's PIN between uses of their own, or start again on another connection.
// It follows the signed-in person on a known phone. Phones nobody has signed in
// on share one count, so a stranger can lock out strangers, never the shop's
// own phones.
const DAY_STEPS_MS = [5 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000, 12 * 60 * 60 * 1000];
export function pinCounters(door, ipKey, auth) {
  const who = auth ? String(auth.staffId || 'till') : '';
  return [
    { key: door === 'staff' ? `staff:${ipKey}` : ipKey, every: 5, steps: PIN_LOCK_STEPS_MS, daily: false },
    who
      ? { key: `day:${door}:who:${who}`, every: 20, steps: DAY_STEPS_MS, daily: true }
      : { key: `day:${door}:new`, every: 10, steps: DAY_STEPS_MS.slice(0, 3), daily: true },
  ];
}

// What a seller's phone must never hold: what the shop pays for its goods.
// Recipe ingredient prices stay, because the cook writes down what she paid.
export function hideCosts(value) {
  if (Array.isArray(value)) return value.map(hideCosts);
  if (!value || typeof value !== 'object' || value instanceof Date) return value;
  if ('stockQty' in value && 'cost' in value) {
    const { cost: _cost, variants, ...rest } = value;
    return {
      ...rest,
      cost: 0,
      costHidden: true,
      ...(Array.isArray(variants) ? { variants: variants.map(({ cost: _c, ...v }) => v) } : {}),
    };
  }
  const out = {};
  for (const [key, inner] of Object.entries(value)) out[key] = hideCosts(inner);
  if ('unitPrice' in out && 'unitCost' in out) out.unitCost = 0;
  if ('lossAmount' in out && 'costEach' in out) { out.costEach = 0; out.lossAmount = 0; }
  return out;
}

// The real cost of a line, from the shop's own stock list.
export function lineCost(product, variantId, variants = []) {
  const variant = variantId ? variants.find((v) => v && v.id === variantId) : null;
  return Math.max(0, Number(variant?.cost ?? product?.cost) || 0);
}

// A manager's phone may still hold a copy saved while a seller was signed in.
// Its blank costs mean "not shown", never "free".
export function keepHiddenCosts(body, currentCost, currentVariants = []) {
  if (!body || body.costHidden !== true) return body;
  const { costHidden: _flag, ...rest } = body;
  if (!(Number(rest.cost) > 0)) rest.cost = currentCost;
  if (Array.isArray(rest.variants)) {
    rest.variants = rest.variants.map((v) => {
      const old = currentVariants.find((c) => c && c.id === v?.id);
      return v && v.cost == null && old?.cost != null ? { ...v, cost: old.cost } : v;
    });
  }
  return rest;
}

// How far back a seller's phone sees everyday sales and spending.
export const SELLER_HISTORY_MS = 31 * 24 * 60 * 60 * 1000;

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
  return kampalaDay(at) === kampalaDay(now);
}
