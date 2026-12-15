// Automatic billing rails: plan inference and webhook signature rules.
// Pure helpers — no database, no credentials. The routes in api/index.js stay
// dormant (503) until the operator configures the rail secrets.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  PLANS,
  planByKey,
  planForAmount,
  verifyFlutterwaveSignature,
  verifyStripeSignature,
} from '../api/billingRails.js';

test('plan catalogue is the three published plans in UGX and USD', () => {
  assert.deepEqual(PLANS.map((p) => p.key), ['starter', 'growth', 'scale']);
  assert.deepEqual(PLANS.map((p) => p.priceUgx), [80000, 180000, 360000]);
  assert.deepEqual(PLANS.map((p) => p.price), [20, 45, 90]);
  assert.equal(planByKey('growth').name, 'Growth');
  assert.equal(planByKey('nope'), null);
});

test('planForAmount buys the highest plan the amount covers', () => {
  assert.equal(planForAmount(80000).key, 'starter');
  assert.equal(planForAmount(179999).key, 'starter');
  assert.equal(planForAmount(180000).key, 'growth');
  assert.equal(planForAmount(360000).key, 'scale');
  assert.equal(planForAmount(999999).key, 'scale');
  assert.equal(planForAmount(79999), null);
  assert.equal(planForAmount(0), null);
  assert.equal(planForAmount(-5), null);
  assert.equal(planForAmount('80k'), null);
});

test('planForAmount compares USD prices in USD mode', () => {
  assert.equal(planForAmount(20, 'USD').key, 'starter');
  assert.equal(planForAmount(44.99, 'USD').key, 'starter');
  assert.equal(planForAmount(45, 'USD').key, 'growth');
  assert.equal(planForAmount(19.99, 'USD'), null);
});

test('flutterwave verif-hash must equal the webhook secret', () => {
  assert.equal(verifyFlutterwaveSignature('s3cret-hash', 's3cret-hash'), true);
  assert.equal(verifyFlutterwaveSignature('wrong', 's3cret-hash'), false);
  assert.equal(verifyFlutterwaveSignature('s3cret-hash', ''), false);
  assert.equal(verifyFlutterwaveSignature('', 's3cret-hash'), false);
  assert.equal(verifyFlutterwaveSignature(null, 's3cret-hash'), false);
});

function stripeHeader(secret, rawBody, ts) {
  const sig = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');
  return `t=${ts},v1=${sig}`;
}

test('stripe signature verifies a genuine payload inside the tolerance window', () => {
  const secret = 'whsec_test';
  const body = JSON.stringify({ type: 'payment_intent.succeeded', data: { object: { id: 'pi_1' } } });
  const ts = 1_700_000_000;
  const header = stripeHeader(secret, body, ts);
  assert.equal(verifyStripeSignature(body, header, secret, ts + 60), true);
  // Buffer bodies (express.raw) verify the same way.
  assert.equal(verifyStripeSignature(Buffer.from(body), header, secret, ts), true);
});

test('stripe signature rejects tampering, wrong secret and stale timestamps', () => {
  const secret = 'whsec_test';
  const body = '{"type":"payment_intent.succeeded"}';
  const ts = 1_700_000_000;
  const header = stripeHeader(secret, body, ts);
  assert.equal(verifyStripeSignature('{"type":"tampered"}', header, secret, ts), false);
  assert.equal(verifyStripeSignature(body, header, 'whsec_other', ts), false);
  assert.equal(verifyStripeSignature(body, header, secret, ts + 301), false);
  assert.equal(verifyStripeSignature(body, header, secret, ts - 301), false);
  assert.equal(verifyStripeSignature(body, 'garbage', secret, ts), false);
  assert.equal(verifyStripeSignature(body, header, '', ts), false);
});
