// Payment-rail helpers for subscription billing: plan catalogue, amount→plan
// inference, and webhook signature verification for the automatic rails
// (Flutterwave, Stripe). Pure and dependency-free so the rules can be tested
// without a database or live credentials; api/index.js wires them to routes
// that stay dormant (503) until the operator configures the rail secrets.
//
// The manual rail (billing_claims approved by the operator) needs none of
// this — a human decision is its verification.

import { createHmac, timingSafeEqual } from 'node:crypto';

// Single source of truth for plans. /api/plans serves this list; the till's
// preset amounts mirror priceUgx.
export const PLANS = [
  { key: 'starter', name: 'Starter', price: 20, priceUgx: 80000, features: ['offline mode', '1 till', 'daily close + credit book'] },
  { key: 'growth', name: 'Growth', price: 45, priceUgx: 180000, features: ['everything in Starter', 'up to 3 tills', 'recipes + production plans', 'priority support'] },
  { key: 'scale', name: 'Scale', price: 90, priceUgx: 360000, features: ['unlimited tills', 'multi-branch', 'full API access', 'dedicated support'] },
];

export function planByKey(key) {
  return PLANS.find((p) => p.key === key) || null;
}

/**
 * The plan a payment buys: the highest plan whose price the amount covers.
 * Underpaying the cheapest plan buys nothing (null) — a partial payment must
 * never silently activate a lesser plan the shop did not choose.
 * currency 'UGX' compares against priceUgx, 'USD' against price.
 */
export function planForAmount(amount, currency = 'UGX') {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  const field = currency === 'USD' ? 'price' : 'priceUgx';
  let best = null;
  for (const plan of PLANS) {
    if (num >= plan[field] && (!best || plan[field] > best[field])) best = plan;
  }
  return best;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

/**
 * Flutterwave webhooks carry a `verif-hash` header that must equal the
 * webhook secret hash configured in the dashboard (FLUTTERWAVE_WEBHOOK_SECRET).
 */
export function verifyFlutterwaveSignature(signatureHeader, secret) {
  if (!secret || !signatureHeader) return false;
  return safeEqual(signatureHeader, secret);
}

const STRIPE_TOLERANCE_SECONDS = 300;

/**
 * Stripe signature: header `t=<ts>,v1=<hex>` where v1 is HMAC-SHA256 of
 * `${ts}.${rawBody}` keyed by the webhook signing secret. Timestamps outside
 * the tolerance window are rejected so a captured signature cannot be
 * replayed later.
 */
export function verifyStripeSignature(rawBody, signatureHeader, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret || !signatureHeader || rawBody == null) return false;
  const parts = String(signatureHeader).split(',').map((p) => p.trim());
  let timestamp = null;
  const signatures = [];
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq);
    const value = part.slice(eq + 1);
    if (key === 't') timestamp = Number(value);
    else if (key === 'v1') signatures.push(value);
  }
  if (!Number.isFinite(timestamp) || signatures.length === 0) return false;
  if (Math.abs(nowSeconds - timestamp) > STRIPE_TOLERANCE_SECONDS) return false;
  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest('hex');
  return signatures.some((sig) => safeEqual(sig, expected));
}
