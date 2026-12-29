import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pinFailure, lockMessage, ownEntryToday, PIN_LOCK_STEPS_MS } from '../api/authz.js';

test('every fifth wrong PIN locks for longer', () => {
  let state = { failures: 0, lockedUntil: 0 };
  let now = 1_000_000;
  const locks = [];
  for (let i = 0; i < 25; i += 1) {
    state = pinFailure({ failures: state.failures, lastFailedAt: i ? now : 0, now: (now += 1000) });
    if (state.lockedUntil) locks.push(state.lockedUntil - now);
  }
  assert.deepEqual(locks, [...PIN_LOCK_STEPS_MS, PIN_LOCK_STEPS_MS.at(-1)]);
});

test('a quiet day forgets old mistakes', () => {
  const now = Date.now();
  assert.deepEqual(pinFailure({ failures: 19, lastFailedAt: now - 25 * 3600 * 1000, now }), { failures: 1, lockedUntil: 0 });
  assert.match(lockMessage(30000), /^Too many attempts\. Try again in 30 seconds/);
});

test('a seller may delete only their own entry from today', () => {
  const now = Date.parse('2026-05-10T10:00:00Z');
  const base = { entryActorIds: ['a'], actorId: 'a', createdAt: '2026-05-10T05:00:00Z', now };
  assert.equal(ownEntryToday(base), true);
  assert.equal(ownEntryToday({ ...base, actorId: 'b' }), false);
  assert.equal(ownEntryToday({ ...base, actorId: '' }), false);
  assert.equal(ownEntryToday({ ...base, createdAt: '2026-05-09T05:00:00Z' }), false);
  // 22:00 UTC is already tomorrow in Kampala.
  assert.equal(ownEntryToday({ ...base, createdAt: '2026-05-09T22:00:00Z' }), true);
});
