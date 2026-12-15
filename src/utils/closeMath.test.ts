import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  computeAreaCloseMath,
  checkCloseGate,
  buildShopRollup,
  NOT_COUNTED_REASONS,
  NOT_COUNTED_REASON_LABELS,
  notCountedReasonLabel,
  isNotCountedReason,
  type CloseCashInput,
  type ShopRollupArea,
} from './closeMath';
// The server twin: its labels build the canonical summary line the owner
// reads, so the two lists must never drift apart.
import {
  NOT_COUNTED_REASONS as SERVER_REASONS,
  NOT_COUNTED_REASON_LABELS as SERVER_LABELS,
  notCountedReasonLabel as serverNotCountedReasonLabel,
} from '../../api/closeMath.js';
import { computeDayCash } from './cashflow';

interface Vectors {
  areaMath: Array<{ name: string; input: CloseCashInput; expected: Record<string, unknown> }>;
  invalidInputs: Array<{ name: string; field: string; input: Record<string, unknown> }>;
  gates: Array<{ name: string; input: { countedCash?: number | null; notCountedReason?: string | null }; expected: Record<string, unknown> }>;
  rollups: Array<{ name: string; areas: ShopRollupArea[]; expected: Record<string, unknown> }>;
}

const vectors = JSON.parse(
  readFileSync(new URL('./closeMathVectors.json', import.meta.url), 'utf8'),
) as Vectors;

describe('closeMath shared vectors', () => {
  it('computes every area case', () => {
    for (const row of vectors.areaMath) {
      const result = computeAreaCloseMath(row.input);
      expect(result.ok, row.name).toBe(true);
      if (result.ok) expect(result.value, row.name).toEqual(row.expected);
    }
  });

  it('rejects invalid inputs', () => {
    for (const row of vectors.invalidInputs) {
      const input = { ...row.input };
      if (input.drawerExpenses === 'Infinity') input.drawerExpenses = Infinity;
      const result = computeAreaCloseMath(input as Partial<CloseCashInput>);
      expect(result.ok, row.name).toBe(false);
      if (!result.ok) {
        expect(result.code, row.name).toBe('INVALID_CLOSE_INPUT');
        expect(result.field, row.name).toBe(row.field);
      }
    }
  });

  it('agrees with the existing drawer equation in cashflow.ts', () => {
    for (const row of vectors.areaMath) {
      const result = computeAreaCloseMath(row.input);
      expect(result.ok, row.name).toBe(true);
      if (!result.ok) continue;
      const existing = computeDayCash({
        category: 'Eatery',
        dayKey: '2026-12-11',
        openingCapital: row.input.openingCapital,
        closingCapital: row.input.closingCapital,
        collected: row.input.collected,
        phoneCollected: row.input.phoneCollected,
        drawerExpenses: row.input.drawerExpenses,
        floatOut: row.input.floatOut,
        cashOut: row.input.cashOut,
        ownerOut: row.input.ownerOut,
        managerOut: row.input.managerOut,
        bankOut: row.input.bankOut,
        countedCash: row.input.countedCash,
      });
      expect(result.value.expectedInDrawer, row.name).toBe(existing.expectedInDrawer);
      expect(result.value.assigned, row.name).toBe(existing.assigned);
      expect(result.value.unassigned, row.name).toBe(existing.unassigned);
      expect(result.value.variance, row.name).toBe(existing.variance);
      expect(result.value.status, row.name).toBe(existing.status);
    }
  });

  it('gate vectors', () => {
    for (const row of vectors.gates) {
      const result = checkCloseGate(row.input);
      expect(result.ok, row.name).toBe(row.expected.ok);
      if (result.ok && row.expected.ok === true) expect(result.state, row.name).toBe(row.expected.state);
      if (!result.ok && row.expected.ok === false) expect(result.code, row.name).toBe(row.expected.code);
    }
  });

  it('rollup vectors', () => {
    for (const row of vectors.rollups) {
      expect(buildShopRollup(row.areas), row.name).toEqual(row.expected);
    }
  });

  it('reason list stays the four documented reasons', () => {
    expect(NOT_COUNTED_REASONS).toEqual(['owner_banked', 'drawer_locked', 'phone_shared', 'other']);
    expect(isNotCountedReason('other')).toBe(true);
    expect(isNotCountedReason('cash gone')).toBe(false);
  });

  it('reasons and labels match the server twin exactly', () => {
    expect(NOT_COUNTED_REASONS).toEqual(SERVER_REASONS);
    expect(NOT_COUNTED_REASON_LABELS).toEqual(SERVER_LABELS);
    for (const reason of NOT_COUNTED_REASONS) {
      expect(notCountedReasonLabel(reason), reason).toBe(serverNotCountedReasonLabel(reason));
    }
    expect(notCountedReasonLabel('cash gone')).toBe('');
  });
});
