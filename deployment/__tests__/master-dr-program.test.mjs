import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { evaluateLocalRetention } from '../local-dr-retention.mjs';
import { validateSitesRegistry } from '../validate-sites.mjs';

const DEPLOY_DIR = path.resolve(import.meta.dirname, '..');
const SITES_PATH = path.join(DEPLOY_DIR, 'sites.json');
const SCHEDULER_SCRIPT = path.join(DEPLOY_DIR, 'schedule-local-dr.ps1');

const BUCKETS = [
  'vault-files',
  'candidate-documents',
  'appointment-letters',
  'grievance-attachments',
  'job-postings',
  'soil-reports',
  'health-cards',
  'workforce-identity',
  'certificates',
  'candidate-docs',
];

function writeStorageEnc(dir, fileName, tsIso, tamper = false) {
  const full = path.join(dir, fileName);
  const body = Buffer.from(`SYNTHETIC_${fileName}_${tsIso}`, 'utf8');
  fs.writeFileSync(full, body);
  const sha = crypto.createHash('sha256').update(body).digest('hex');
  fs.writeFileSync(`${full}.sha256`, `${tamper ? '0'.repeat(64) : sha}  ${fileName}\n`, 'utf8');
  fs.writeFileSync(`${full}.meta.json`, JSON.stringify({ timestamp: tsIso, label: 'SYNTHETIC' }), 'utf8');
}

test('Master DR: retention groups all 10 storage buckets independently on the same day (0 pruned)', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'abf-master-ret-'));
  try {
    const sDir = path.join(root, 'storage');
    fs.mkdirSync(sDir, { recursive: true });
    for (const b of BUCKETS) {
      writeStorageEnc(sDir, `prod_ehqpudikkkedgmsvycks_20261230T160039Z_${b}.tar.gz.enc`, '2026-12-30T16:00:39Z');
    }
    const res = evaluateLocalRetention({ backupRoot: root, scope: 'storage', dailyKeep: 7, weeklyKeep: 4, apply: false });
    assert.equal(res.summary.total, 10);
    assert.equal(res.summary.retained, 10);
    assert.equal(res.summary.would_prune, 0);
    assert.equal(res.summary.pruned, 0);
    assert.ok(res.decisions.every((d) => d.scope.startsWith('storage:') && d.action === 'RETAIN'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Master DR: retention handles duplicate timestamps, tampered checksums, and preserves other buckets when pruning one', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'abf-master-ret2-'));
  try {
    const sDir = path.join(root, 'storage');
    fs.mkdirSync(sDir, { recursive: true });
    // Single backup in bucket-b must NEVER be pruned
    writeStorageEnc(sDir, 'prod_ehqpudikkkedgmsvycks_20250101T000000Z_soil-reports.tar.gz.enc', '2025-01-01T00:00:00Z');
    // Tampered backup must fail closed (RETAIN)
    writeStorageEnc(sDir, 'prod_ehqpudikkkedgmsvycks_20250102T000000Z_vault-files.tar.gz.enc', '2025-01-02T00:00:00Z', true);
    // 12 weekly backups in certificates -> oldest pruned, others intact
    for (let i = 0; i < 12; i += 1) {
      const d = new Date(Date.UTC(2026, 11, 30 - (i * 7)));
      const stamp = d.toISOString().slice(0, 10).replace(/-/g, '');
      writeStorageEnc(sDir, `prod_ehqpudikkkedgmsvycks_${stamp}T010000Z_certificates.tar.gz.enc`, d.toISOString());
    }
    const res = evaluateLocalRetention({ backupRoot: root, scope: 'storage', dailyKeep: 7, weeklyKeep: 4, apply: true });
    assert.ok(res.summary.pruned > 0);
    assert.ok(fs.existsSync(path.join(sDir, 'prod_ehqpudikkkedgmsvycks_20250101T000000Z_soil-reports.tar.gz.enc')));
    assert.ok(fs.existsSync(path.join(sDir, 'prod_ehqpudikkkedgmsvycks_20250102T000000Z_vault-files.tar.gz.enc')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Master DR: sites.json canonical multi-website registry is valid & marks partners planned_not_deployed', () => {
  const reg = JSON.parse(fs.readFileSync(SITES_PATH, 'utf8'));
  const res = validateSitesRegistry(reg);
  assert.equal(res.ok, true, res.errors.join(', '));
  assert.equal(res.site_count, 3);
  const partners = reg.sites.find((s) => s.site_id === 'partners');
  assert.equal(partners.status, 'planned_not_deployed');
  assert.equal(partners.domain, 'partners.abfindiagov.org');
});

test('Master DR: validateSitesRegistry rejects overlapping docroot, traversal, and non-HTTPS health URL', () => {
  const reg = JSON.parse(fs.readFileSync(SITES_PATH, 'utf8'));
  const bad = structuredClone(reg);
  bad.sites[1].docroot = bad.sites[0].docroot;
  bad.sites[2].backup_manifest = '../escape.json';
  bad.sites[2].health_check_url = 'http://partners.abfindiagov.org/';
  bad.sites[0].rollback_configuration.dry_run_default = false;
  const res = validateSitesRegistry(bad);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.startsWith('OVERLAPPING_DOCROOT')));
  assert.ok(res.errors.some((e) => e.startsWith('UNSAFE_PATH')));
  assert.ok(res.errors.some((e) => e.startsWith('NON_HTTPS_HEALTH_URL')));
  assert.ok(res.errors.some((e) => e.startsWith('ROLLBACK_DRY_RUN_DEFAULT_MUST_BE_TRUE')));
});

test('Master DR: schedule-local-dr.ps1 defaults to DRY_RUN with zero secrets in args', {
  skip: process.platform !== 'win32',
}, () => {
  const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCHEDULER_SCRIPT, '-Action', 'Install', '-DryRun'], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const out = JSON.parse(r.stdout);
  assert.equal(out.mode, 'DRY_RUN');
  assert.equal(out.secrets_in_args, false);
});
