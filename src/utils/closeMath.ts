// Pure close-day math shared (as matching implementations) by the till and the
// server. No React, no storage, no copy: the client previews with this and the
// server recomputes the canonical record with api/closeMath.js from the same
// test vectors in closeMathVectors.json.
//
// The drawer equation mirrors computeDayCash in cashflow.ts exactly:
//   expectedInDrawer = openingCapital + cashSales - drawerExpenses
//   assigned          = movedOut + closingCapital
//   unassigned        = expectedInDrawer - assigned
//   variance          = countedCash - expectedInDrawer   (null until counted)

export type CloseScope = 'area' | 'shop';

export type NotCountedReason = 'owner_banked' | 'drawer_locked' | 'phone_shared' | 'other';

export const NOT_COUNTED_REASONS: NotCountedReason[] = [
  'owner_banked',
  'drawer_locked',
  'phone_shared',
  'other',
];

export function isNotCountedReason(value: unknown): value is NotCountedReason {
  return typeof value === 'string' && (NOT_COUNTED_REASONS as string[]).includes(value);
}

// Must match NOT_COUNTED_REASON_LABELS in api/closeMath.js — the server's
// canonical summary line is built from these words.
export const NOT_COUNTED_REASON_LABELS: Record<NotCountedReason, string> = {
  owner_banked: 'Owner banked the float',
  drawer_locked: 'Drawer was locked',
  phone_shared: 'Phone was shared',
  other: 'Other',
};

export function notCountedReasonLabel(value: unknown): string {
  return isNotCountedReason(value) ? NOT_COUNTED_REASON_LABELS[value] : '';
}

export interface CloseCashInput {
  openingCapital: number;
  collected: number;
  phoneCollected: number;
  drawerExpenses: number;
  floatOut: number;
  cashOut: number;
  ownerOut: number;
  managerOut: number;
  bankOut: number;
  closingCapital: number;
  countedCash: number | null;
}

export type CloseMathStatus = 'balanced' | 'unassigned' | 'over-moved' | 'variance';

export interface CloseMathResult {
  openingCapital: number;
  collected: number;
  phoneCollected: number;
  cashSales: number;
  drawerExpenses: number;
  movedOut: number;
  assigned: number;
  expectedInDrawer: number;
  unassigned: number;
  closingCapital: number;
  countedCash: number | null;
  variance: number | null;
  status: CloseMathStatus;
}

export type CloseMathValidation =
  | { ok: true; value: CloseMathResult }
  | { ok: false; code: 'INVALID_CLOSE_INPUT'; field: string; error: string };

const MONEY_FIELDS: Array<keyof Omit<CloseCashInput, 'countedCash'>> = [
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

function moneyValue(input: Partial<CloseCashInput>, field: keyof Omit<CloseCashInput, 'countedCash'>): { value: number } | { error: string; field: string } {
  const raw = (input as Record<string, unknown>)[field];
  if (raw === undefined || raw === null) return { value: 0 };
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return { error: `${field} must be a finite number`, field };
  if (raw < 0) return { error: `${field} cannot be negative`, field };
  return { value: Math.round(raw) };
}

export function computeAreaCloseMath(input: Partial<CloseCashInput> | null | undefined): CloseMathValidation {
  const source = input && typeof input === 'object' ? input : {};
  const rounded: Record<string, number> = {};
  for (const field of MONEY_FIELDS) {
    const read = moneyValue(source, field);
    if ('error' in read) return { ok: false, code: 'INVALID_CLOSE_INPUT', field: read.field, error: read.error };
    rounded[field] = read.value;
  }
  const rawCounted = (source as Record<string, unknown>).countedCash;
  let countedCash: number | null = null;
  if (rawCounted !== undefined && rawCounted !== null) {
    if (typeof rawCounted !== 'number' || !Number.isFinite(rawCounted)) {
      return { ok: false, code: 'INVALID_CLOSE_INPUT', field: 'countedCash', error: 'countedCash must be a finite number' };
    }
    if (rawCounted < 0) {
      return { ok: false, code: 'INVALID_CLOSE_INPUT', field: 'countedCash', error: 'countedCash cannot be negative' };
    }
    countedCash = Math.round(rawCounted);
  }

  const openingCapital = rounded.openingCapital;
  const collected = rounded.collected;
  const phoneCollected = rounded.phoneCollected;
  const drawerExpenses = rounded.drawerExpenses;
  const cashSales = Math.max(0, collected - phoneCollected);
  const expectedInDrawer = openingCapital + cashSales - drawerExpenses;
  const movedOut = rounded.floatOut + rounded.cashOut + rounded.ownerOut + rounded.managerOut + rounded.bankOut;
  const assigned = movedOut + rounded.closingCapital;
  const unassigned = expectedInDrawer - assigned;
  const variance = countedCash == null ? null : countedCash - expectedInDrawer;

  let status: CloseMathStatus = 'balanced';
  if (variance != null && variance > 0.5) status = 'variance';
  else if (variance != null && variance < -0.5) status = 'variance';
  else if (variance != null) status = 'balanced';
  else if (unassigned < -0.5) status = 'over-moved';
  else if (unassigned > 0.5) status = 'unassigned';

  return {
    ok: true,
    value: {
      openingCapital,
      collected,
      phoneCollected,
      cashSales,
      drawerExpenses,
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

export type CloseGateCheck =
  | { ok: true; state: 'counted' | 'not_counted' }
  | { ok: false; code: 'COUNT_REQUIRED' | 'REASON_REQUIRED'; error: string };

/** A close is accepted only with a count or with an explicit not-counted reason. */
export function checkCloseGate(input: { countedCash?: number | null; notCountedReason?: string | null }): CloseGateCheck {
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

export interface ShopRollupArea {
  area: string;
  countedCash?: number | null;
  notCountedReason?: string | null;
  expectedInDrawer?: number;
  assigned?: number;
  unassigned?: number;
  variance?: number | null;
}

export interface ShopRollupMath {
  totalCount: number;
  closedCount: number;
  openAreas: string[];
  status: 'open' | 'partial' | 'closed';
  expectedInDrawer: number;
  assigned: number;
  unassigned: number;
  countedCash: number | null;
  variance: number | null;
  allCounted: boolean;
}

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0);

function areaIsTerminal(area: ShopRollupArea): boolean {
  if (area.countedCash != null && typeof area.countedCash === 'number' && Number.isFinite(area.countedCash)) return true;
  return isNotCountedReason(area.notCountedReason);
}

/** Shop rollup derived from area records; never a second write or local store. */
export function buildShopRollup(areas: ShopRollupArea[]): ShopRollupMath {
  const list = Array.isArray(areas) ? areas : [];
  const totalCount = list.length;
  const openAreas: string[] = [];
  let closedCount = 0;
  let allCounted = totalCount > 0;
  for (const area of list) {
    if (areaIsTerminal(area)) closedCount += 1;
    else openAreas.push(String(area.area || ''));
    if (!(area.countedCash != null && typeof area.countedCash === 'number' && Number.isFinite(area.countedCash))) allCounted = false;
  }
  const status: ShopRollupMath['status'] = totalCount === 0 || closedCount === 0 ? 'open' : closedCount === totalCount ? 'closed' : 'partial';
  const expectedInDrawer = num(list.reduce((sum, area) => sum + num(area.expectedInDrawer), 0));
  const assigned = num(list.reduce((sum, area) => sum + num(area.assigned), 0));
  const unassigned = num(list.reduce((sum, area) => sum + num(area.unassigned), 0));
  const countedCash = allCounted ? num(list.reduce((sum, area) => sum + num(area.countedCash), 0)) : null;
  const variance = allCounted ? num(list.reduce((sum, area) => sum + num(area.variance), 0)) : null;
  return { totalCount, closedCount, openAreas, status, expectedInDrawer, assigned, unassigned, countedCash, variance, allCounted };
}
