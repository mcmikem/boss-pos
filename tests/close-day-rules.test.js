import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  computeAreaCloseMath,
  checkCloseGate,
  buildShopRollup,
  legacyCountedFromTotals,
  buildAreaSummaryRecord,
  buildCloseFingerprint,
  rollupAreaInputs,
  NOT_COUNTED_REASONS,
  isNotCountedReason,
} from '../api/closeMath.js';

const vectors = JSON.parse(readFileSync(fileURLToPath(new URL('../src/utils/closeMathVectors.json', import.meta.url)), 'utf8'));

test('server close math matches every shared vector', () => {
  for (const row of vectors.areaMath) {
    const result = computeAreaCloseMath(row.input);
    assert.equal(result.ok, true, row.name);
    assert.deepEqual(result.value, row.expected, row.name);
  }
});

test('server close math rejects invalid inputs', () => {
  for (const row of vectors.invalidInputs) {
    const input = { ...row.input };
    if (input.drawerExpenses === 'Infinity') input.drawerExpenses = Infinity;
    const result = computeAreaCloseMath(input);
    assert.equal(result.ok, false, row.name);
    assert.equal(result.code, 'INVALID_CLOSE_INPUT', row.name);
    assert.equal(result.field, row.field, row.name);
  }
});

test('gate vectors and manager-required exception contract', () => {
  for (const row of vectors.gates) {
    const result = checkCloseGate(row.input);
    assert.equal(result.ok, row.expected.ok, row.name);
    if (result.ok && row.expected.ok === true) assert.equal(result.state, row.expected.state, row.name);
    if (!result.ok && row.expected.ok === false) assert.equal(result.code, row.expected.code, row.name);
  }
  assert.deepEqual(NOT_COUNTED_REASONS, ['owner_banked', 'drawer_locked', 'phone_shared', 'other']);
  assert.equal(isNotCountedReason('phone_shared'), true);
  assert.equal(isNotCountedReason('lost'), false);
});

test('rollup vectors', () => {
  for (const row of vectors.rollups) {
    assert.deepEqual(buildShopRollup(row.areas), row.expected, row.name);
  }
});

test('legacy totals cannot prove a zero count', () => {
  assert.equal(legacyCountedFromTotals({ counted: 0 }), null);
  assert.equal(legacyCountedFromTotals({ counted: 14500 }), 14500);
  assert.equal(legacyCountedFromTotals({}), null);
  assert.equal(legacyCountedFromTotals(null), null);
});

test('canonical area summary is built from server math, never client totals', () => {
  const math = computeAreaCloseMath({
    openingCapital: 5000, collected: 12000, phoneCollected: 2000, drawerExpenses: 1000,
    ownerOut: 3000, closingCapital: 4000, countedCash: 13500,
  }).value;
  const record = buildAreaSummaryRecord({
    shopName: 'Yawe', businessDate: '2026-12-11', area: 'Eatery',
    math, closedByName: 'SANDRA', openedByName: 'DIANAH',
  });
  assert.match(record.headline, /Close 2026-12-11 — Yawe · Eatery: took 12,000/);
  assert.match(record.body, /Expected in drawer: 14,000/);
  assert.match(record.body, /Counted: 13,500 · Difference: −500/);
  assert.match(record.body, /Opened by DIANAH · closed by SANDRA/);
  assert.match(record.body, /Closed by SANDRA/);
  assert.equal(record.totals.expectedInDrawer, 14000);
  assert.equal(record.totals.variance, -500);
});

test('canonical not-counted summary names the reason and never claims a count', () => {
  const math = computeAreaCloseMath({
    openingCapital: 5000, collected: 12000, phoneCollected: 2000, drawerExpenses: 1000,
    ownerOut: 3000, closingCapital: 4000, countedCash: null,
  }).value;
  const record = buildAreaSummaryRecord({
    shopName: 'Yawe', businessDate: '2026-12-11', area: 'Eatery',
    math, notCountedReason: 'drawer_locked', notCountedNote: 'key with owner',
    closedByName: 'SANDRA',
  });
  assert.match(record.body, /Counted: not yet counted — Drawer was locked \(key with owner\)/);
  assert.equal(record.totals.counted, 0);
});

test('fingerprints differ when the assertion differs', () => {
  const base = { area: 'Eatery', businessDate: '2026-12-11', countedCash: 14000, expectedInDrawer: 14000, assigned: 7000, unassigned: 7000, variance: 0 };
  assert.equal(buildCloseFingerprint(base), buildCloseFingerprint({ ...base }));
  assert.notEqual(buildCloseFingerprint(base), buildCloseFingerprint({ ...base, countedCash: 13500, variance: -500 }));
  assert.notEqual(buildCloseFingerprint(base), buildCloseFingerprint({ ...base, area: 'Drinks' }));
});

test('derived rollup merges configured open areas with stored records', () => {
  const rows = [
    {
      area: 'Eatery', delivery_status: 'pending', counted_cash: 14500, not_counted_reason: null,
      totals: JSON.stringify({ expectedInDrawer: 14500, assigned: 7000, unassigned: 7500, variance: 0 }),
    },
    {
      area: 'Drinks', delivery_status: 'voided', counted_cash: null, not_counted_reason: null,
      totals: JSON.stringify({ expectedInDrawer: 999 }),
    },
  ];
  const inputs = rollupAreaInputs(['Eatery', 'Drinks', 'Salon'], rows);
  assert.deepEqual(inputs.map((i) => i.area), ['Eatery', 'Drinks', 'Salon']);
  const rollup = buildShopRollup(inputs);
  assert.equal(rollup.status, 'partial');
  assert.equal(rollup.closedCount, 1);
  assert.deepEqual(rollup.openAreas, ['Drinks', 'Salon']);
  assert.equal(rollup.expectedInDrawer, 14500);
  assert.equal(rollup.countedCash, null);
});

test('voided area records drop out of the derived rollup', () => {
  const inputs = rollupAreaInputs([], [
    { area: 'Eatery', delivery_status: 'voided', counted_cash: 100, not_counted_reason: null, totals: '{}' },
  ]);
  assert.deepEqual(inputs, []);
  assert.equal(buildShopRollup(inputs).status, 'open');
});
