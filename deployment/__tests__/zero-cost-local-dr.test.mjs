import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync, execFileSync } from 'node:child_process';
import {
  PROD_REF,
  STAGING_REF,
  QUARANTINED_REF,
  CANONICAL_PROD_BUCKETS,
  ensureLocalLayout,
  checkDiskSpace,
  acquireLock,
  verifyProductionProjectRef,
  checkEncryptionKeyAvailable,
  buildPgEnvFromUrl,
  buildMinimalEncryptEnv,
} from '../local-dr-backup.mjs';
import { evaluateLocalRetention } from '../local-dr-retention.mjs';

const BACKUP_SCRIPT = path.resolve(import.meta.dirname, '..', 'local-dr-backup.mjs');
const ENCRYPT_SCRIPT = path.resolve(import.meta.dirname, '..', 'encrypt-backup.mjs');
const PG18_BIN = 'C:\\Program Files\\PostgreSQL\\18\\bin';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeSyntheticEncryptedEntry(dir, name, timestampIso, tamper = false) {
  const full = path.join(dir, name);
  const content = Buffer.from(`SYNTHETIC_ENCRYPTED_${name}_${timestampIso}`, 'utf8');
  fs.writeFileSync(full, content);
  const sha = crypto.createHash('sha256').update(content).digest('hex');
  fs.writeFileSync(`${full}.sha256`, `${tamper ? '0'.repeat(64) : sha}  ${name}\n`, 'utf8');
  fs.writeFileSync(`${full}.meta.json`, JSON.stringify({ timestamp: timestampIso, label: 'SYNTHETIC' }), 'utf8');
  return full;
}

test('zero-cost local DR: canonical 10 private buckets list is complete', () => {
  assert.equal(CANONICAL_PROD_BUCKETS.length, 10);
  for (const expected of [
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
  ]) {
    assert.ok(CANONICAL_PROD_BUCKETS.includes(expected), `missing bucket ${expected}`);
  }
});

test('zero-cost local DR: project identity guard blocks quarantined & staging refs', () => {
  assert.equal(verifyProductionProjectRef(QUARANTINED_REF).ok, false);
  assert.equal(verifyProductionProjectRef(QUARANTINED_REF).reason, 'QUARANTINED_PROJECT_BLOCKED');
  assert.equal(verifyProductionProjectRef(STAGING_REF).ok, false);
  assert.equal(verifyProductionProjectRef(STAGING_REF).reason, 'STAGING_PROJECT_REJECTED_IN_PROD_MODE');
  assert.equal(verifyProductionProjectRef(PROD_REF, `postgresql://postgres.${QUARANTINED_REF}@x/db`).ok, false);
  assert.equal(verifyProductionProjectRef(PROD_REF, `postgresql://postgres.${PROD_REF}@x/db`, `https://${PROD_REF}.supabase.co`).ok, true);
});

test('zero-cost local DR: encryption key check rejects missing key and key inside backup root', () => {
  const root = makeTempDir('abf-key-check-');
  try {
    ensureLocalLayout(root);
    const missingVault = path.join(root, 'nonexistent.dpapi');
    assert.equal(checkEncryptionKeyAvailable({ BACKUP_DPAPI_VAULT_PATH: missingVault }, root).available, false);
    const badKeyPath = path.join(root, 'key.txt');
    fs.writeFileSync(badKeyPath, crypto.randomBytes(32).toString('base64'));
    const insideCheck = checkEncryptionKeyAvailable({ BACKUP_ENCRYPTION_KEY_FILE: badKeyPath }, root);
    assert.equal(insideCheck.available, false);
    assert.equal(insideCheck.key_inside_backup_root, true);

    const validEnv = checkEncryptionKeyAvailable({ BACKUP_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64') }, root);
    assert.equal(validEnv.available, true);
    assert.equal(validEnv.format_valid, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('zero-cost local DR: disk space check and exclusive lock guard work', () => {
  const root = makeTempDir('abf-lock-');
  try {
    ensureLocalLayout(root);
    assert.equal(checkDiskSpace(root, 0.01).ok, true);
    assert.equal(checkDiskSpace(root, 999999).ok, false);

    const release = acquireLock(root, 'test-1');
    assert.throws(() => acquireLock(root, 'test-2'));
    assert.throws(() => evaluateLocalRetention({ backupRoot: root, apply: false }), /LOCKED/);
    release();
    assert.doesNotThrow(() => evaluateLocalRetention({ backupRoot: root, apply: false }));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('zero-cost local DR: retention preserves staging, tampered, last-verified, and prunes only qualifying old backups', () => {
  const root = makeTempDir('abf-retention-');
  try {
    ensureLocalLayout(root);
    const dbDir = path.join(root, 'database');
    // Historical Staging backup must NEVER be pruned
    writeSyntheticEncryptedEntry(dbDir, 'staging_vlpschmvotaunsxcunnn_20250101.dump.enc', '2025-01-01T00:00:00Z');
    // Corrupted/tampered old backup must fail closed (RETAIN)
    writeSyntheticEncryptedEntry(dbDir, 'prod_ehqpudikkkedgmsvycks_20250102.dump.enc', '2025-01-02T00:00:00Z', true);
    // 12 weekly-spaced valid backups spanning 12 weeks -> dailyKeep=7, weeklyKeep=4
    for (let i = 0; i < 12; i += 1) {
      const d = new Date(Date.UTC(2026, 11, 30 - (i * 7)));
      const stamp = d.toISOString().slice(0, 10).replace(/-/g, '');
      writeSyntheticEncryptedEntry(dbDir, `prod_ehqpudikkkedgmsvycks_${stamp}T010000Z.dump.enc`, d.toISOString());
    }

    const dry = evaluateLocalRetention({ backupRoot: root, scope: 'database', dailyKeep: 7, weeklyKeep: 4, apply: false });
    assert.equal(dry.mode, 'DRY_RUN');
    assert.equal(dry.summary.pruned, 0);
    assert.ok(dry.summary.would_prune > 0);
    assert.equal(
      dry.decisions.find((d) => d.file.includes('staging_')).reason,
      'HISTORICAL_OR_STAGING_PROTECTED'
    );
    assert.equal(
      dry.decisions.find((d) => d.file.includes('20250102')).reason,
      'SHA256_MISMATCH_FAIL_CLOSED'
    );

    const applied = evaluateLocalRetention({ backupRoot: root, scope: 'database', dailyKeep: 7, weeklyKeep: 4, apply: true });
    assert.equal(applied.mode, 'APPLY');
    assert.ok(applied.summary.pruned > 0);
    assert.ok(fs.existsSync(path.join(dbDir, 'staging_vlpschmvotaunsxcunnn_20250101.dump.enc')));
    assert.ok(fs.existsSync(path.join(dbDir, 'prod_ehqpudikkkedgmsvycks_20250102.dump.enc')));
    assert.ok(fs.existsSync(path.join(dbDir, 'prod_ehqpudikkkedgmsvycks_20261230T010000Z.dump.enc')));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('zero-cost local DR: live-prod mode fails closed (exit 2) when credentials and key are absent', () => {
  const root = makeTempDir('abf-live-failclosed-');
  try {
    const cleanEnv = { ...process.env };
    delete cleanEnv.SUPABASE_DB_URL;
    delete cleanEnv.SUPABASE_URL;
    delete cleanEnv.SUPABASE_SERVICE_ROLE_KEY;
    delete cleanEnv.BACKUP_ENCRYPTION_KEY;
    delete cleanEnv.BACKUP_ENCRYPTION_KEY_FILE;
    delete cleanEnv.PROD_DATABASE_URL;
    cleanEnv.BACKUP_DPAPI_VAULT_PATH = path.join(root, 'nonexistent.dpapi');

    const r = spawnSync('node', [BACKUP_SCRIPT, '--mode', 'live-prod', '--backup-root', root], {
      env: cleanEnv,
      encoding: 'utf8',
    });
    assert.equal(r.status, 2);
    const out = JSON.parse(r.stdout);
    assert.equal(out.status, 'BLOCKED');
    assert.ok(out.blockers.includes('ENCRYPTION_KEY_NOT_INITIALIZED'));
    assert.ok(out.blockers.includes('MISSING_SUPABASE_DB_URL'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('zero-cost local DR: synthetic-test mode passes end-to-end (DB encrypt/decrypt + 10 buckets + retention dry-run)', () => {
  const root = makeTempDir('abf-synthetic-e2e-');
  try {
    const r = spawnSync('node', [BACKUP_SCRIPT, '--mode', 'synthetic-test', '--backup-root', root, '--min-free-gb', '0.01'], {
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr || r.stdout);
    const out = JSON.parse(r.stdout);
    assert.equal(out.status, 'SYNTHETIC_PASS');
    assert.equal(out.label, 'SYNTHETIC');
    assert.equal(out.cost_inr, 0);
    assert.equal(out.steps.database_backup.decrypt_roundtrip_match, true);
    assert.equal(out.steps.storage_backup.bucket_count, 10);
    assert.equal(out.steps.retention_dry_run.mode, 'DRY_RUN');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('security hardening: PG env builder keeps credentials off argv & encrypt env strips DB/Storage secrets', () => {
  const dummyPass = 'SyntheticPass!123';
  const dummyUrl = `postgresql://readonly_role:${encodeURIComponent(dummyPass)}@db.ehqpudikkkedgmsvycks.supabase.co:5432/postgres?sslmode=verify-full`;
  const pgEnv = buildPgEnvFromUrl(dummyUrl, { PATH: 'C:\\bin' });
  assert.equal(pgEnv.PGHOST, 'db.ehqpudikkkedgmsvycks.supabase.co');
  assert.equal(pgEnv.PGPORT, '5432');
  assert.equal(pgEnv.PGUSER, 'readonly_role');
  assert.equal(pgEnv.PGPASSWORD, dummyPass);
  assert.equal(pgEnv.PGDATABASE, 'postgres');
  assert.equal(pgEnv.PGSSLMODE, 'verify-full');
  assert.equal('SUPABASE_DB_URL' in pgEnv, false);

  const encEnv = buildMinimalEncryptEnv({
    PATH: 'C:\\bin',
    SUPABASE_DB_URL: dummyUrl,
    SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-role',
    PROD_DATABASE_URL: 'synthetic-legacy',
    BACKUP_ENCRYPTION_KEY: 'synthetic-key',
  });
  assert.equal('SUPABASE_DB_URL' in encEnv, false);
  assert.equal('SUPABASE_SERVICE_ROLE_KEY' in encEnv, false);
  assert.equal('PROD_DATABASE_URL' in encEnv, false);
  assert.equal(encEnv.BACKUP_ENCRYPTION_KEY, 'synthetic-key');
});

test('zero-cost local DR: SYNTHETIC isolated PostgreSQL 18.4 dump -> AES-256-GCM encrypt -> decrypt -> restore -> verify', {
  skip: !fs.existsSync(path.join(PG18_BIN, 'initdb.exe')),
}, () => {
  const work = makeTempDir('abf-pg18-local-dr-');
  const dataDir = path.join(work, 'pgdata');
  const port = 55433;
  const pgCtl = path.join(PG18_BIN, 'pg_ctl.exe');
  const initdb = path.join(PG18_BIN, 'initdb.exe');
  const psql = path.join(PG18_BIN, 'psql.exe');
  const pgDump = path.join(PG18_BIN, 'pg_dump.exe');
  const pgRestore = path.join(PG18_BIN, 'pg_restore.exe');
  const logFile = path.join(work, 'pg.log');
  let started = false;

  try {
    execFileSync(initdb, ['-D', dataDir, '-U', 'postgres', '--auth=trust', '--encoding=UTF8'], { stdio: 'ignore' });
    execFileSync(pgCtl, ['-D', dataDir, '-l', logFile, '-w', '-o', `-p ${port} -h 127.0.0.1`, 'start'], { stdio: 'ignore' });
    started = true;

    const connBase = ['-h', '127.0.0.1', '-p', String(port), '-U', 'postgres'];
    execFileSync(psql, [...connBase, '-d', 'postgres', '-c', 'CREATE DATABASE src_dr_test;'], { stdio: 'pipe' });
    execFileSync(psql, [...connBase, '-d', 'postgres', '-c', 'CREATE DATABASE dst_dr_test;'], { stdio: 'pipe' });
    execFileSync(psql, [...connBase, '-d', 'src_dr_test', '-c', `
      CREATE TABLE dr_orgs (id SERIAL PRIMARY KEY, code TEXT UNIQUE NOT NULL);
      CREATE TABLE dr_records (id SERIAL PRIMARY KEY, org_id INT NOT NULL REFERENCES dr_orgs(id), payload TEXT NOT NULL);
      INSERT INTO dr_orgs (code) VALUES ('ABF-MAIN'), ('ABF-CAREERS');
      INSERT INTO dr_records (org_id, payload) VALUES (1, 'synthetic-a'), (2, 'synthetic-b');
    `], { stdio: 'pipe' });

    const rawDump = path.join(work, 'src_dr_test.dump');
    execFileSync(pgDump, [...connBase, '-d', 'src_dr_test', '--format=custom', `--file=${rawDump}`], { stdio: 'pipe' });
    const toc = execFileSync(pgRestore, ['--list', rawDump], { encoding: 'utf8' });
    assert.ok(toc.includes('dr_orgs') && toc.includes('dr_records'));

    const key = crypto.randomBytes(32).toString('base64');
    const encDump = path.join(work, 'src_dr_test.dump.enc');
    const decDump = path.join(work, 'src_dr_test.decrypted.dump');
    assert.equal(spawnSync('node', [ENCRYPT_SCRIPT, 'encrypt', '--input', rawDump, '--output', encDump], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: key },
      encoding: 'utf8',
    }).status, 0);
    assert.equal(spawnSync('node', [ENCRYPT_SCRIPT, 'decrypt', '--input', encDump, '--output', decDump], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: key },
      encoding: 'utf8',
    }).status, 0);
    assert.equal(
      crypto.createHash('sha256').update(fs.readFileSync(rawDump)).digest('hex'),
      crypto.createHash('sha256').update(fs.readFileSync(decDump)).digest('hex')
    );

    execFileSync(pgRestore, [...connBase, '-d', 'dst_dr_test', '--no-owner', '--no-privileges', decDump], { stdio: 'pipe' });
    const srcCount = execFileSync(psql, [...connBase, '-d', 'src_dr_test', '-tAc', 'SELECT count(*) FROM dr_records;'], { encoding: 'utf8' }).trim();
    const dstCount = execFileSync(psql, [...connBase, '-d', 'dst_dr_test', '-tAc', 'SELECT count(*) FROM dr_records;'], { encoding: 'utf8' }).trim();
    assert.equal(srcCount, '2');
    assert.equal(dstCount, '2');

    const fkCheck = execFileSync(psql, [...connBase, '-d', 'dst_dr_test', '-tAc', 'SELECT count(*) FROM dr_records r LEFT JOIN dr_orgs o ON r.org_id = o.id WHERE o.id IS NULL;'], { encoding: 'utf8' }).trim();
    assert.equal(fkCheck, '0');
  } finally {
    if (started) {
      try {
        execFileSync(pgCtl, ['-D', dataDir, '-m', 'fast', '-w', 'stop'], { stdio: 'ignore' });
      } catch {
        // best effort
      }
    }
    fs.rmSync(work, { recursive: true, force: true });
  }
});
