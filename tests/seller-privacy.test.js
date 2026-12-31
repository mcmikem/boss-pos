import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { hideCosts, keepHiddenCosts, lineCost, pinCounters, pinFailure } from '../api/authz.js';

test('a seller never receives buying prices, but the cook keeps ingredient prices', () => {
  const recipe = { yield: 10, ingredients: [{ name: 'Flour', qty: 1, unitCost: 5000 }] };
  const sent = hideCosts({
    products: [{ id: 'p', price: 1000, cost: 700, stockQty: 3, recipe, variants: [{ id: 'v', price: 900, cost: 600 }] }],
    sales: [{ total: 1000, items: [{ productId: 'p', unitPrice: 1000, unitCost: 700, lineTotal: 1000 }] }],
    wastageLogs: [{ item: 'x', qty: 2, costEach: 700, lossAmount: 1400 }],
    productionRegisters: [{ item: 'y', qty: 2, costEach: 300, total: 600 }],
  });
  assert.deepEqual(sent.products[0], { id: 'p', price: 1000, stockQty: 3, recipe, cost: 0, costHidden: true, variants: [{ id: 'v', price: 900 }] });
  assert.deepEqual(sent.sales[0], { total: 1000, items: [{ productId: 'p', unitPrice: 1000, unitCost: 0, lineTotal: 1000 }] });
  assert.equal(sent.wastageLogs[0].lossAmount, 0);
  assert.equal(sent.productionRegisters[0].total, 600);
});

test('saving a copy with hidden costs never wipes the real ones', () => {
  const old = [{ id: 'v', cost: 600 }];
  const saved = keepHiddenCosts({ costHidden: true, cost: 0, variants: [{ id: 'v', price: 950 }] }, 700, old);
  assert.deepEqual(saved, { cost: 700, variants: [{ id: 'v', price: 950, cost: 600 }] });
  assert.equal(keepHiddenCosts({ costHidden: true, cost: 800 }, 700).cost, 800);
  assert.equal(keepHiddenCosts({ cost: 0 }, 700).cost, 0);
});

test('a sale line takes the size cost first, then the item cost', () => {
  assert.equal(lineCost({ cost: 700 }, 'v', [{ id: 'v', cost: 600 }]), 600);
  assert.equal(lineCost({ cost: 700 }, 'v', [{ id: 'v' }]), 700);
  assert.equal(lineCost({ cost: 700 }), 700);
});

test('the day count follows the person, and strangers cannot lock known phones', () => {
  const [home, asha] = pinCounters('staff', 'ip:1', { staffId: 'asha' });
  const [cafe, ashaElsewhere] = pinCounters('staff', 'ip:2', { staffId: 'asha' });
  const [, stranger] = pinCounters('staff', 'ip:3', null);
  assert.notEqual(home.key, cafe.key);
  assert.equal(asha.key, ashaElsewhere.key);
  assert.notEqual(stranger.key, asha.key);
  assert.equal(stranger.key, pinCounters('staff', 'ip:9', null)[1].key);
});

test('the day count starts again each Kampala day', () => {
  const counter = pinCounters('staff', 'ip:1', { staffId: 'a' })[1];
  const now = Date.parse('2026-05-10T10:00:00Z');
  assert.ok(pinFailure({ ...counter, failures: 19, lastFailedAt: now - 1000, now }).lockedUntil > now);
  assert.equal(pinFailure({ ...counter, failures: 19, lastFailedAt: Date.parse('2026-05-09T20:00:00Z'), now }).failures, 1);
});

test('the privacy wrapper is added after the ETag one', () => {
  const server = fs.readFileSync('api/index.js', 'utf8');
  assert.ok(server.indexOf('send(hideCosts(body))') > server.indexOf("res.setHeader('ETag', etag)"));
  assert.match(server, /app\.get\('\/api\/reconcile', requireManager/);
});
