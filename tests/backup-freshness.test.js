import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateBackups, slugFromBackupFile } from '../scripts/check-backup-freshness.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('a weekly job pulls, verifies and keeps the off-site copy', () => {
  const wf = readFileSync(resolve(root, '.github/workflows/backup.yml'), 'utf8');
  // The schedule is what turns "we have a script" into protection.
  assert.match(wf, /schedule:/);
  assert.match(wf, /node scripts\/pull-backups\.mjs/);
  // A pull is not proof: the freshness gate must run and fail the job.
  assert.match(wf, /node scripts\/check-backup-freshness\.mjs --max-age-days/);
  // The copies and the report must survive a red run, or the operator has
  // nothing to inspect exactly when they need it.
  assert.match(wf, /if: always\(\)/);
  assert.match(wf, /upload-artifact@v4/);
  assert.match(wf, /path: fleet\/backups\//);
  // The registry holds every shop's CRON_SECRET; never leave it in the runner.
  assert.match(wf, /rm -f fleet\/registry\.json/);
});

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 30, 12, 0, 0);

test('slug is read from the dated backup filename the puller writes', () => {
  assert.equal(slugFromBackupFile('katwe-hardware-2026-11-30.json'), 'katwe-hardware');
  assert.equal(slugFromBackupFile('notes.json'), null);
  assert.equal(slugFromBackupFile('shop-2026-13-99.json'), 'shop');
});

test('fresh copy for every expected shop passes', () => {
  const report = evaluateBackups({
    shops: ['katwe', 'kikuubo'],
    files: [
      { name: 'katwe-2026-11-30.json', mtimeMs: NOW - 2 * DAY },
      { name: 'kikuubo-2026-11-29.json', mtimeMs: NOW - 1 * DAY },
    ],
    now: NOW,
  });
  assert.equal(report.ok, true);
  assert.deepEqual(report.failing, []);
  assert.equal(report.shops.find(s => s.slug === 'katwe').ageHours, 48);
});

test('a shop with no off-site copy fails even when the folder has other shops', () => {
  const report = evaluateBackups({
    shops: ['katwe', 'kikuubo'],
    files: [{ name: 'katwe-2026-11-30.json', mtimeMs: NOW - 1000 }],
    now: NOW,
  });
  assert.equal(report.ok, false);
  assert.deepEqual(report.failing, ['kikuubo']);
  assert.equal(report.shops.find(s => s.slug === 'kikuubo').missing, true);
});

test('a copy older than the limit fails, and the newest copy is the one judged', () => {
  const report = evaluateBackups({
    shops: ['katwe'],
    files: [
      { name: 'katwe-2026-11-20.json', mtimeMs: NOW - 10 * DAY },
      { name: 'katwe-2026-11-29.json', mtimeMs: NOW - 1 * DAY },
    ],
    now: NOW,
  });
  assert.equal(report.ok, true);
  assert.equal(report.shops[0].file, 'katwe-2026-11-29.json');

  const old = evaluateBackups({
    shops: ['katwe'],
    files: [{ name: 'katwe-2026-11-20.json', mtimeMs: NOW - 10 * DAY }],
    now: NOW,
  });
  assert.equal(old.ok, false);
  assert.deepEqual(old.failing, ['katwe']);
});

test('without a registry the folder contents define the expected shops', () => {
  const report = evaluateBackups({
    files: [
      { name: 'katwe-2026-11-30.json', mtimeMs: NOW - 1000 },
      { name: 'kikuubo-2026-11-01.json', mtimeMs: NOW - 29 * DAY },
      { name: 'README.txt', mtimeMs: NOW },
    ],
    now: NOW,
  });
  assert.deepEqual(report.shops.map(s => s.slug).sort(), ['katwe', 'kikuubo']);
  assert.deepEqual(report.failing, ['kikuubo']);
});

test('an unparseable clock never makes an ancient file look fresh', () => {
  const report = evaluateBackups({
    shops: ['katwe'],
    files: [{ name: 'katwe-2026-11-01.json', mtimeMs: 'not-a-number' }],
    now: NOW,
  });
  // NaN age must fail closed rather than pass silently.
  assert.equal(report.ok, false);
});
