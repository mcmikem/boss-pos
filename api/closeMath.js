// Server twin of src/utils/closeMath.ts. Both implementations are pinned to the
// same vectors in src/utils/closeMathVectors.json so the till preview and the
// canonical server record can never disagree.

export const NOT_COUNTED_REASONS = ['owner_banked', 'drawer_locked', 'phone_shared', 'other'];

export const NOT_COUNTED_REASON_LABELS = {
  owner_banked: 'Owner banked the float',
  drawer_locked: 'Drawer was locked',
  phone_shared: 'Phone was shared',
  other: 'Other',
};

export function isNotCountedReason(value) {
  return typeof value === 'string' && NOT_COUNTED_REASONS.includes(value);
}

export function notCountedReasonLabel(value) {
  return NOT_COUNTED_REASON_LABELS[value] || '';
}

const MONEY_FIELDS = [
  'openingCapital',
  'collected',
  'phoneCollected',
  'drawerExpenses',
  'floatOut',
  'cashOut',
  'ownerOut',
  'managerOut',
  'bankOut',
  'closingCapital',
];

export function computeAreaCloseMath(input) {
  const source = input && typeof input === 'object' ? input : {};
  const rounded = {};
  for (const field of MONEY_FIELDS) {
    const raw = source[field];
    if (raw === undefined || raw === null) {
      rounded[field] = 0;
      continue;
    }
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return { ok: false, code: 'INVALID_CLOSE_INPUT', field, error: `${field} must be a finite number` };
    }
    if (raw < 0) {
      return { ok: false, code: 'INVALID_CLOSE_INPUT', field, error: `${field} cannot be negative` };
    }
    rounded[field] = Math.round(raw);
  }
  let countedCash = null;
  const rawCounted = source.countedCash;
  if (rawCounted !== undefined && rawCounted !== null) {
    if (typeof rawCounted !== 'number' || !Number.isFinite(rawCounted)) {
      return { ok: false, code: 'INVALID_CLOSE_INPUT', field: 'countedCash', error: 'countedCash must be a finite number' };
    }
    if (rawCounted < 0) {
      return { ok: false, code: 'INVALID_CLOSE_INPUT', field: 'countedCash', error: 'countedCash cannot be negative' };
    }
    countedCash = Math.round(rawCounted);
  }

  const cashSales = Math.max(0, rounded.collected - rounded.phoneCollected);
  const expectedInDrawer = rounded.openingCapital + cashSales - rounded.drawerExpenses;
  const movedOut = rounded.floatOut + rounded.cashOut + rounded.ownerOut + rounded.managerOut + rounded.bankOut;
  const assigned = movedOut + rounded.closingCapital;
  const unassigned = expectedInDrawer - assigned;
  const variance = countedCash == null ? null : countedCash - expectedInDrawer;

  let status = 'balanced';
  if (variance != null && variance > 0.5) status = 'variance';
  else if (variance != null && variance < -0.5) status = 'variance';
  else if (variance != null) status = 'balanced';
  else if (unassigned < -0.5) status = 'over-moved';
  else if (unassigned > 0.5) status = 'unassigned';

  return {
    ok: true,
    value: {
      openingCapital: rounded.openingCapital,
      collected: rounded.collected,
      phoneCollected: rounded.phoneCollected,
      cashSales,
      drawerExpenses: rounded.drawerExpenses,
      movedOut,
      assigned,
      expectedInDrawer,
      unassigned,
      closingCapital: rounded.closingCapital,
      countedCash,
      variance,
      status,
    },
  };
}

export function checkCloseGate(input = {}) {
  const counted = input.countedCash;
  if (counted != null && typeof counted === 'number' && Number.isFinite(counted) && counted >= 0) {
    return { ok: true, state: 'counted' };
  }
  if (input.notCountedReason !== undefined && input.notCountedReason !== null) {
    if (isNotCountedReason(input.notCountedReason)) return { ok: true, state: 'not_counted' };
    return { ok: false, code: 'REASON_REQUIRED', error: 'Choose a valid reason for closing without a count' };
  }
  return { ok: false, code: 'COUNT_REQUIRED', error: 'Enter the counted amount, or record why the drawer was not counted' };
}

function num(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0;
}

function areaIsTerminal(area = {}) {
  if (area.countedCash != null && typeof area.countedCash === 'number' && Number.isFinite(area.countedCash)) return true;
  return isNotCountedReason(area.notCountedReason);
}

export function buildShopRollup(areas = []) {
  const list = Array.isArray(areas) ? areas : [];
  const totalCount = list.length;
  const openAreas = [];
  let closedCount = 0;
  let allCounted = totalCount > 0;
  for (const area of list) {
    if (areaIsTerminal(area)) closedCount += 1;
    else openAreas.push(String(area.area || ''));
    if (!(area.countedCash != null && typeof area.countedCash === 'number' && Number.isFinite(area.countedCash))) allCounted = false;
  }
  const status = totalCount === 0 || closedCount === 0 ? 'open' : closedCount === totalCount ? 'closed' : 'partial';
  const expectedInDrawer = num(list.reduce((sum, area) => sum + num(area.expectedInDrawer), 0));
  const assigned = num(list.reduce((sum, area) => sum + num(area.assigned), 0));
  const unassigned = num(list.reduce((sum, area) => sum + num(area.unassigned), 0));
  const countedCash = allCounted ? num(list.reduce((sum, area) => sum + num(area.countedCash), 0)) : null;
  const variance = allCounted ? num(list.reduce((sum, area) => sum + num(area.variance), 0)) : null;
  return { totalCount, closedCount, openAreas, status, expectedInDrawer, assigned, unassigned, countedCash, variance, allCounted };
}

// Legacy clients only ever sent `totals`. They coerced "not counted" to 0, so a
// legacy 0 can never prove a count happened; only a positive value is accepted.
export function legacyCountedFromTotals(totals) {
  if (!totals || typeof totals !== 'object') return null;
  const value = Number(totals.counted);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

const n = (v) => Math.round(Number(v) || 0).toLocaleString();

/**
 * Canonical area summary text built from server-recomputed math. The client's
 * body is ignored for scoped area closes so the owner can never be shown
 * numbers that differ from the stored record.
 */
export function buildAreaSummaryRecord({
  shopName = '',
  businessDate = '',
  area = '',
  math = {},
  notCountedReason = null,
  notCountedNote = '',
  closedByName = '',
  openedByName = '',
  context = {},
} = {}) {
  const who = [shopName, area].filter(Boolean).join(' · ') || area || 'Shop';
  const counted = math.countedCash ?? null;
  const variance = math.variance ?? null;
  let countedLine;
  if (counted == null) {
    const label = notCountedReasonLabel(notCountedReason) || 'not counted';
    const note = String(notCountedNote || '').trim().slice(0, 200);
    countedLine = `Counted: not yet counted — ${label}${note ? ` (${note})` : ''}`;
  } else {
    countedLine = `Counted: ${n(counted)} · Difference: ${variance === 0 ? '✓ 0' : `${variance > 0 ? '+' : '−'}${n(Math.abs(variance))}`}`;
  }
  const headline = `Close ${businessDate} — ${who}: took ${n(math.collected)}`;
  const lines = [
    `${who} · close of ${businessDate}`,
    `Took today: ${n(math.collected)} (cash ${n(math.cashSales)} · phone ${n(math.phoneCollected)})`,
    `Expected in drawer: ${n(math.expectedInDrawer)} (opening ${n(math.openingCapital)} − expenses ${n(math.drawerExpenses)})`,
    `Assigned: ${n(math.assigned)} · Not yet assigned: ${math.unassigned > 0.5 ? n(math.unassigned) : 'none'}`,
    countedLine,
  ];
  const creditGiven = Math.max(0, Math.round(Number(context.creditGivenOut) || 0));
  const creditCollected = Math.max(0, Math.round(Number(context.creditCollectedBack) || 0));
  if (creditGiven > 0 || creditCollected > 0) {
    lines.push(`Credit: ${n(creditGiven)} given out · ${n(creditCollected)} collected back`);
  }
  const handover = Math.max(0, Math.round(Number(context.awaitingHandover) || 0));
  if (handover > 0.5) lines.push(`Handed to a person, awaiting confirmation: ${n(handover)}`);
  if (openedByName && closedByName && String(openedByName) !== String(closedByName)) {
    lines.push(`Opened by ${openedByName} · closed by ${closedByName}`);
  }
  lines.push(`Closed by ${closedByName || 'the till'}`);
  const totals = {
    tookToday: Math.round(Number(math.collected) || 0),
    cashSales: Math.round(Number(math.cashSales) || 0),
    phoneSales: Math.round(Number(math.phoneCollected) || 0),
    openingFloat: Math.round(Number(math.openingCapital) || 0),
    drawerExpenses: Math.round(Number(math.drawerExpenses) || 0),
    expectedInDrawer: Math.round(Number(math.expectedInDrawer) || 0),
    assigned: Math.round(Number(math.assigned) || 0),
    unassigned: Math.round(Number(math.unassigned) || 0),
    counted: counted == null ? 0 : Math.round(counted),
    variance: variance == null ? 0 : Math.round(variance),
    ...(creditGiven > 0 || creditCollected > 0 ? { creditGivenOut: creditGiven, creditCollectedBack: creditCollected } : {}),
    ...(handover > 0.5 ? { awaitingHandover: handover } : {}),
  };
  return { headline, body: lines.join('\n'), totals };
}

/** Stable identity of what a close record asserts, for 409 IDEMPOTENCY_CONFLICT. */
export function buildCloseFingerprint(input = {}) {
  const sorted = {
    area: String(input.area || ''),
    businessDate: String(input.businessDate || ''),
    countedCash: input.countedCash == null ? null : Math.round(Number(input.countedCash) || 0),
    notCountedReason: input.notCountedReason || null,
    notCountedNote: String(input.notCountedNote || '').trim().slice(0, 200),
    expectedInDrawer: Math.round(Number(input.expectedInDrawer) || 0),
    assigned: Math.round(Number(input.assigned) || 0),
    unassigned: Math.round(Number(input.unassigned) || 0),
    variance: input.variance == null ? null : Math.round(Number(input.variance) || 0),
  };
  return JSON.stringify(sorted);
}

/** Build the derived rollup inputs from stored summary rows + configured areas. */
export function rollupAreaInputs(configuredAreas = [], rows = []) {
  const byArea = new Map();
  for (const row of rows) {
    if (!row) continue;
    if (String(row.delivery_status || '').toLowerCase() === 'voided') continue;
    const area = String(row.area || row.branch || '').trim();
    if (!area) continue;
    const totals = typeof row.totals === 'string' ? (() => { try { return JSON.parse(row.totals); } catch { return {}; } })() : (row.totals || {});
    const countedRaw = row.counted_cash != null ? Number(row.counted_cash) : legacyCountedFromTotals(totals);
    const countedCash = Number.isFinite(countedRaw) && countedRaw != null ? countedRaw : null;
    byArea.set(area, {
      area,
      countedCash,
      notCountedReason: row.not_counted_reason || null,
      expectedInDrawer: Number(totals.expectedInDrawer) || 0,
      assigned: Number(totals.assigned) || 0,
      unassigned: Number(totals.unassigned) || 0,
      variance: Number.isFinite(Number(totals.variance)) ? Number(totals.variance) : (countedCash != null ? null : null),
    });
  }
  const configured = Array.isArray(configuredAreas) ? configuredAreas.map((name) => String(name || '').trim()).filter(Boolean) : [];
  const names = configured.length ? Array.from(new Set([...configured, ...byArea.keys()])) : Array.from(byArea.keys());
  return names.map((area) => byArea.get(area) || { area });
}
