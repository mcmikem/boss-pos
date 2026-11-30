#!/usr/bin/env node
// Off-site backup freshness check. The server keeps its own snapshots, but a
// snapshot inside the same database cannot survive losing that database. This
// script answers the one question a shop owner actually needs answered:
// "is the newest OFF-SITE copy recent, and does it verify?"
//
// It is the companion to scripts/pull-backups.mjs: the pull writes
// fleet/backups/<slug>-<date>.json, this script inspects what is there.
//
// Usage:
//   node scripts/check-backup-freshness.mjs
//   node scripts/check-backup-freshness.mjs --dir fleet/backups --max-age-days 8
//   node scripts/check-backup-freshness.mjs --json --no-verify
//
// Exit 0 only when every expected shop has a copy newer than the limit and the
// newest copy still passes the restore-drill verification. Exit 1 otherwise,
// so CI/cron fails loudly instead of assuming the backup job ran.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyPayload } from './restore-drill.mjs';

const FILE_RE = /^(.+)-(\d{4}-\d{2}-\d{2})\.json$/;

export function slugFromBackupFile(name) {
  const m = FILE_RE.exec(String(name || ''));
  return m ? m[1] : null;
}

// Pure decision function, so tests can pin the behaviour without a clock or a
// filesystem. `files` is [{ name, mtimeMs }] and `shops` is [slug].
export function evaluateBackups({ shops = [], files = [], now = Date.now(), maxAgeMs = 8 * 24 * 60 * 60 * 1000 } = {}) {
  const expected = shops.length ? shops : Array.from(new Set(files.map(f => slugFromBackupFile(f.name)).filter(Boolean)));
  const byShop = new Map();
  for (const f of files) {
    const slug = slugFromBackupFile(f.name);
    if (!slug) continue;
    const prev = byShop.get(slug);
    if (!prev || Number(f.mtimeMs) > Number(prev.mtimeMs)) byShop.set(slug, f);
  }
  const rows = expected.map(slug => {
    const newest = byShop.get(slug) || null;
    if (!newest) return { slug, file: null, ageHours: null, stale: true, missing: true, problem: 'no_backup' };
    const ageMs = Math.max(0, Number(now) - Number(newest.mtimeMs));
    if (!Number.isFinite(ageMs)) {
      return { slug, file: newest.name, ageHours: null, stale: true, missing: false, problem: 'bad_timestamp' };
    }
    const stale = ageMs > maxAgeMs;
    return {
      slug,
      file: newest.name,
      ageHours: Math.round((ageMs / 3_600_000) * 10) / 10,
      stale,
      missing: false,
      problem: stale ? 'stale' : null,
    };
  });
  const bad = rows.filter(r => r.stale);
  return {
    ok: bad.length === 0,
    checkedAt: new Date(Number(now)).toISOString(),
    maxAgeHours: Math.round((maxAgeMs / 3_600_000) * 10) / 10,
    shops: rows,
    failing: bad.map(r => r.slug),
  };
}

function readRegistry(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed.filter(s => s && s.slug).map(s => s.slug) : [];
  } catch {
    return [];
  }
}

function argValue(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

async function main() {
  const dir = argValue('dir', 'fleet/backups');
  const registryFile = argValue('registry', 'fleet/registry.json');
  const maxAgeDays = Number(argValue('max-age-days', '8'));
  const verify = !process.argv.includes('--no-verify');
  const asJson = process.argv.includes('--json');
  const maxAgeMs = Math.max(1, maxAgeDays) * 24 * 60 * 60 * 1000;

  if (!fs.existsSync(dir)) {
    console.error(`No backup directory at ${dir} — run scripts/pull-backups.mjs first.`);
    process.exit(1);
  }
  const files = fs.readdirSync(dir)
    .filter(name => FILE_RE.test(name))
    .map(name => ({ name, mtimeMs: fs.statSync(path.join(dir, name)).mtimeMs }));
  const shops = readRegistry(registryFile);
  const report = evaluateBackups({ shops, files, maxAgeMs });

  // A copy can be recent and still worthless: verify the newest file per shop
  // with the same checks the restore drill uses. A failed verification counts
  // as stale, because it must not be mistaken for protection.
  if (verify) {
    for (const row of report.shops) {
      if (!row.file) continue;
      try {
        const payload = JSON.parse(fs.readFileSync(path.join(dir, row.file), 'utf8'));
        const verdict = verifyPayload(payload, {});
        if (!verdict.ok) {
          row.stale = true;
          row.problem = `invalid:${verdict.problems.map(p => p.code).join(',')}`;
        }
      } catch (err) {
        row.stale = true;
        row.problem = `unreadable:${String(err.message || err).slice(0, 80)}`;
      }
    }
    report.failing = report.shops.filter(r => r.stale).map(r => r.slug);
    report.ok = report.failing.length === 0;
  }

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Backup freshness — limit ${report.maxAgeHours}h`);
    for (const row of report.shops) {
      const age = row.ageHours == null ? 'missing' : `${row.ageHours}h old`;
      console.log(`  ${row.stale ? 'STALE ' : 'ok    '} ${row.slug}: ${age}${row.file ? ` (${row.file})` : ''}${row.problem && row.problem !== 'stale' && row.problem !== 'no_backup' ? ` — ${row.problem}` : ''}`);
    }
  }
  if (!report.ok) {
    console.error(`\nFAILED — no fresh verified off-site backup for: ${report.failing.join(', ')}`);
    process.exit(1);
  }
  console.log(`\nOK — ${report.shops.length} shop(s) have a fresh verified off-site backup.`);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  main().catch(err => { console.error(err); process.exit(1); });
}
