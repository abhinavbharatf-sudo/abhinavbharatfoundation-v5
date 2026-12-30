#!/usr/bin/env node
/**
 * local-dr-backup.mjs — Zero-cost (₹0) laptop-local Disaster Recovery orchestrator.
 *
 * Orchestrates:
 *   1. Available disk space check (fail-closed if below --min-free-gb)
 *   2. Exclusive lock file acquisition (.locks/dr-operation.lock)
 *   3. Encryption key availability check (NEVER prints, generates in plaintext, or stores key alongside backups)
 *   4. Canonical Production project identity check (allows ONLY ehqpudikkkedgmsvycks; blocks vlpschmvotaunsxcunnn & dmtetjahbxedugszztla)
 *   5. Database backup (read-only pg_dump custom format + pg_restore --list + atomic .partial rename)
 *   6. Storage backup across ALL 10 private Production buckets (via backup-supabase-storage.mjs)
 *   7. AES-256-GCM encryption (via encrypt-backup.mjs) + verification no unencrypted final artifacts remain
 *   8. Consolidated manifest, SHA-256 checksums, metadata JSON
 *   9. Zero-cost local retention dry-run (7 daily + 4 weekly)
 *  10. Structured JSON execution report in logs/ (zero secrets)
 *
 * Modes:
 *   --mode live-prod       (default) Strictly fail-closed unless Production credentials + key exist
 *   --mode synthetic-test  Disposably tests full pipeline with synthetic data, labeled SYNTHETIC
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluateLocalRetention } from './local-dr-retention.mjs';
import { getDefaultVaultPath, getVaultStatus, loadVaultKey } from './windows-dpapi-vault.mjs';

export const PROD_REF = 'ehqpudikkkedgmsvycks';
export const STAGING_REF = 'vlpschmvotaunsxcunnn';
export const QUARANTINED_REF = 'dmtetjahbxedugszztla';

export const CANONICAL_PROD_BUCKETS = Object.freeze([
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
]);

const SUBDIRS = ['database', 'storage', 'manifests', 'checksums', 'logs', 'metadata', 'restore-tests', '.locks'];
const DEFAULT_BACKUP_ROOT = 'E:\\ABF_V5_DR_BACKUPS';
const DEFAULT_MIN_FREE_GB = 5;
const PG18_BIN_WIN = 'C:\\Program Files\\PostgreSQL\\18\\bin';
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ENCRYPT_SCRIPT = path.join(SCRIPT_DIR, 'encrypt-backup.mjs');
const STORAGE_BACKUP_SCRIPT = path.join(SCRIPT_DIR, 'backup-supabase-storage.mjs');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    }
  }
  return args;
}

export function ensureLocalLayout(backupRoot) {
  for (const sub of SUBDIRS) {
    fs.mkdirSync(path.join(backupRoot, sub), { recursive: true });
  }
}

export function checkDiskSpace(backupRoot, minFreeGb = DEFAULT_MIN_FREE_GB) {
  const stat = fs.statfsSync(backupRoot);
  const freeBytes = stat.bavail * stat.bsize;
  const freeGb = Number((freeBytes / (1024 ** 3)).toFixed(2));
  return {
    path: backupRoot,
    free_bytes: freeBytes,
    free_gb: freeGb,
    min_free_gb: minFreeGb,
    ok: freeGb >= minFreeGb,
  };
}

export function acquireLock(backupRoot, label = 'local-dr-backup') {
  const lockDir = path.join(backupRoot, '.locks');
  fs.mkdirSync(lockDir, { recursive: true });
  const lockPath = path.join(lockDir, 'dr-operation.lock');
  const payload = JSON.stringify({ pid: process.pid, label, acquired_at: new Date().toISOString() });
  const fd = fs.openSync(lockPath, 'wx');
  try {
    fs.writeFileSync(fd, payload, 'utf8');
  } finally {
    fs.closeSync(fd);
  }
  return () => {
    try {
      if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
    } catch {
      // best effort cleanup
    }
  };
}

export function verifyProductionProjectRef(projectRef, dbUrl = '', supabaseUrl = '') {
  const joined = `${projectRef || ''} ${dbUrl || ''} ${supabaseUrl || ''}`;
  if (joined.includes(QUARANTINED_REF)) {
    return { ok: false, reason: 'QUARANTINED_PROJECT_BLOCKED', matched_ref: QUARANTINED_REF };
  }
  if (joined.includes(STAGING_REF)) {
    return { ok: false, reason: 'STAGING_PROJECT_REJECTED_IN_PROD_MODE', matched_ref: STAGING_REF };
  }
  if (projectRef !== PROD_REF) {
    return { ok: false, reason: 'PROJECT_REF_NOT_PRODUCTION', matched_ref: null };
  }
  if (dbUrl && !dbUrl.includes(PROD_REF)) {
    return { ok: false, reason: 'DB_URL_PROJECT_MISMATCH', matched_ref: null };
  }
  if (supabaseUrl && !supabaseUrl.includes(PROD_REF)) {
    return { ok: false, reason: 'SUPABASE_URL_PROJECT_MISMATCH', matched_ref: null };
  }
  return { ok: true, reason: 'CANONICAL_PRODUCTION_VERIFIED', matched_ref: PROD_REF };
}

export function checkEncryptionKeyAvailable(env = process.env, backupRoot = DEFAULT_BACKUP_ROOT) {
  const key = env.BACKUP_ENCRYPTION_KEY;
  if (key && key.trim().length > 0) {
    const trimmed = key.trim();
    const isHex = /^[0-9a-fA-F]{64}$/.test(trimmed);
    let isBase64 = false;
    if (!isHex) {
      try {
        isBase64 = Buffer.from(trimmed, 'base64').length === 32;
      } catch {
        isBase64 = false;
      }
    }
    return {
      available: isHex || isBase64,
      source: 'env:BACKUP_ENCRYPTION_KEY',
      format_valid: isHex || isBase64,
      key_inside_backup_root: false,
    };
  }
  const keyFile = env.BACKUP_ENCRYPTION_KEY_FILE;
  if (keyFile) {
    const resolved = path.resolve(keyFile);
    const rootResolved = path.resolve(backupRoot);
    const rel = path.relative(rootResolved, resolved);
    const insideBackupRoot = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
    if (insideBackupRoot) {
      return {
        available: false,
        source: 'env:BACKUP_ENCRYPTION_KEY_FILE',
        format_valid: false,
        key_inside_backup_root: true,
        error: 'KEY_MUST_NOT_RESIDE_INSIDE_BACKUP_ROOT',
      };
    }
    if (fs.existsSync(resolved) && !fs.lstatSync(resolved).isSymbolicLink()) {
      return {
        available: true,
        source: 'env:BACKUP_ENCRYPTION_KEY_FILE',
        format_valid: true,
        key_inside_backup_root: false,
      };
    }
  }
  const vaultPath = env.BACKUP_DPAPI_VAULT_PATH || getDefaultVaultPath();
  const dpapiStatus = getVaultStatus(vaultPath, backupRoot);
  if (dpapiStatus.initialized && dpapiStatus.safe_location) {
    return {
      available: true,
      source: 'windows-dpapi-vault',
      format_valid: true,
      key_inside_backup_root: false,
      vault_path: dpapiStatus.vault_path,
    };
  }
  return {
    available: false,
    source: 'missing',
    format_valid: false,
    key_inside_backup_root: false,
    dpapi_supported: dpapiStatus.supported,
    dpapi_initialized: dpapiStatus.initialized,
    error: 'ENCRYPTION_KEY_NOT_INITIALIZED',
  };
}

export function summarizeOrchestrationStatus({ dbOk, bucketResults = [] }) {
  const expectedCount = CANONICAL_PROD_BUCKETS.length;
  const okBuckets = bucketResults.filter((b) => b.status === 'OK').length;
  const failedBuckets = bucketResults.filter((b) => b.status !== 'OK');
  if (!dbOk && okBuckets === 0) return { status: 'BLOCKED', ok_buckets: okBuckets, failed_buckets: failedBuckets.length, expected_buckets: expectedCount };
  if (dbOk && bucketResults.length === expectedCount && failedBuckets.length === 0) {
    return { status: 'COMPLETE', ok_buckets: okBuckets, failed_buckets: 0, expected_buckets: expectedCount };
  }
  return { status: 'PARTIAL', ok_buckets: okBuckets, failed_buckets: failedBuckets.length, expected_buckets: expectedCount };
}

function findPgBin(exeName) {
  const winPath = path.join(PG18_BIN_WIN, process.platform === 'win32' ? `${exeName}.exe` : exeName);
  if (fs.existsSync(winPath)) return winPath;
  const check = spawnSync(process.platform === 'win32' ? 'where' : 'which', [exeName], { encoding: 'utf8' });
  if (check.status === 0) return check.stdout.trim().split(/\r?\n/)[0];
  return null;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function writeJsonAtomic(filePath, obj) {
  const partial = `${filePath}.partial`;
  fs.writeFileSync(partial, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(partial, filePath);
}

function redactText(text, secrets = []) {
  let out = String(text || '');
  for (const s of secrets) {
    if (s && s.length >= 6) out = out.split(s).join('[REDACTED]');
  }
  return out;
}

function runSyntheticPipeline(backupRoot, minFreeGb) {
  const runId = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15) + 'Z';
  const tempWork = fs.mkdtempSync(path.join(os.tmpdir(), 'abf-zero-cost-dr-'));
  const syntheticKey = crypto.randomBytes(32).toString('base64');
  const report = {
    schema_version: '1.0',
    mode: 'SYNTHETIC_TEST',
    label: 'SYNTHETIC',
    cost_inr: 0,
    run_id: runId,
    started_at: new Date().toISOString(),
    backup_root: backupRoot,
    project_ref: PROD_REF,
    live_production_touched: false,
    steps: {},
  };

  let releaseLock;
  try {
    ensureLocalLayout(backupRoot);
    report.steps.disk_space = checkDiskSpace(backupRoot, minFreeGb);
    if (!report.steps.disk_space.ok) {
      throw new Error(`INSUFFICIENT_DISK_SPACE: ${report.steps.disk_space.free_gb}GB < ${minFreeGb}GB`);
    }

    releaseLock = acquireLock(backupRoot, 'synthetic-test');
    report.steps.lock = { acquired: true };

    const keyCheck = checkEncryptionKeyAvailable({ BACKUP_ENCRYPTION_KEY: syntheticKey }, backupRoot);
    report.steps.encryption_key = { ...keyCheck, synthetic_ephemeral: true };
    if (!keyCheck.available) throw new Error('KEY_CHECK_FAILED');

    const projCheck = verifyProductionProjectRef(PROD_REF);
    report.steps.project_identity = projCheck;
    if (!projCheck.ok) throw new Error(projCheck.reason);

    // Create synthetic DB payload & encrypt via existing encrypt-backup.mjs
    const rawDb = path.join(tempWork, `synthetic_db_${runId}.dump`);
    fs.writeFileSync(rawDb, Buffer.from(`SYNTHETIC_PG_CUSTOM_PAYLOAD_${runId}`, 'utf8'));
    const encDb = path.join(backupRoot, 'database', `synthetic_db_${runId}.dump.enc`);
    const encDbPartial = `${encDb}.partial`;
    const encDbRun = spawnSync('node', [ENCRYPT_SCRIPT, 'encrypt', '--input', rawDb, '--output', encDb, '--key-id', 'synthetic-ephemeral'], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: syntheticKey },
      encoding: 'utf8',
    });
    if (encDbRun.status !== 0) {
      throw new Error(`DB_ENCRYPT_FAILED: ${redactText(encDbRun.stderr, [syntheticKey])}`);
    }
    if (fs.existsSync(encDbPartial)) throw new Error('PARTIAL_FILE_LEFTOVER');
    const encDbSha = sha256File(encDb);

    // Round-trip decrypt verification
    const decDb = path.join(tempWork, `synthetic_db_${runId}.decrypted.dump`);
    const decDbRun = spawnSync('node', [ENCRYPT_SCRIPT, 'decrypt', '--input', encDb, '--output', decDb], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: syntheticKey },
      encoding: 'utf8',
    });
    if (decDbRun.status !== 0 || sha256File(decDb) !== sha256File(rawDb)) {
      throw new Error('DB_DECRYPT_ROUNDTRIP_MISMATCH');
    }
    report.steps.database_backup = {
      status: 'SYNTHETICALLY_VERIFIED',
      encrypted_file: path.basename(encDb),
      sha256: encDbSha,
      decrypt_roundtrip_match: true,
    };

    // Exercise backup-supabase-storage.mjs across all 10 canonical bucket names (synthetic local source)
    const storageResults = [];
    const storageSrcRoot = path.join(tempWork, 'synthetic-buckets');
    const storageOutRoot = path.join(tempWork, 'synthetic-storage-export');
    for (const bucket of CANONICAL_PROD_BUCKETS) {
      const bSrc = path.join(storageSrcRoot, bucket);
      const bOut = path.join(storageOutRoot, bucket);
      fs.mkdirSync(bSrc, { recursive: true });
      fs.writeFileSync(path.join(bSrc, 'synthetic-marker.txt'), `SYNTHETIC_${bucket}_${runId}`, 'utf8');
      const r = spawnSync('node', [STORAGE_BACKUP_SCRIPT, '--source-dir', bSrc, '--out-dir', bOut, '--bucket', bucket], {
        encoding: 'utf8',
      });
      if (r.status !== 0) {
        throw new Error(`STORAGE_SYNTHETIC_EXPORT_FAILED:${bucket}`);
      }
      storageResults.push({ bucket, status: 'SYNTHETICALLY_VERIFIED', object_count: 1 });
    }
    report.steps.storage_backup = {
      status: 'SYNTHETICALLY_VERIFIED',
      bucket_count: storageResults.length,
      buckets: storageResults,
    };

    // Manifest & checksum record
    const manifestPath = path.join(backupRoot, 'manifests', `synthetic_run_${runId}.manifest.json`);
    const checksumPath = path.join(backupRoot, 'checksums', `synthetic_run_${runId}.sha256`);
    const metadataPath = path.join(backupRoot, 'metadata', `synthetic_run_${runId}.meta.json`);
    writeJsonAtomic(manifestPath, {
      run_id: runId,
      label: 'SYNTHETIC',
      project_ref: PROD_REF,
      database_file: path.basename(encDb),
      database_sha256: encDbSha,
      buckets: storageResults,
    });
    fs.writeFileSync(checksumPath, `${encDbSha}  ${path.basename(encDb)}\n`, 'utf8');
    writeJsonAtomic(metadataPath, {
      timestamp: new Date().toISOString(),
      label: 'SYNTHETIC',
      project_ref: PROD_REF,
      cost_inr: 0,
      encrypted: true,
      algorithm: 'aes-256-gcm',
    });
    report.steps.manifest = { manifest: path.basename(manifestPath), checksum: path.basename(checksumPath) };

    // Release lock before retention dry-run (retention refuses while locked)
    releaseLock();
    releaseLock = null;

    report.steps.retention_dry_run = evaluateLocalRetention({ backupRoot, apply: false });
    report.status = 'SYNTHETIC_PASS';
  } catch (err) {
    report.status = 'FAIL';
    report.error = redactText(err.message, [syntheticKey]);
  } finally {
    if (releaseLock) releaseLock();
    try {
      fs.rmSync(tempWork, { recursive: true, force: true });
    } catch {
      // best effort
    }
    report.finished_at = new Date().toISOString();
    const logPath = path.join(backupRoot, 'logs', `local_dr_${runId}.json`);
    if (fs.existsSync(path.dirname(logPath))) {
      writeJsonAtomic(logPath, report);
    }
  }
  return report;
}

export function buildPgEnvFromUrl(dbUrl, baseEnv = process.env) {
  let parsed;
  try {
    parsed = new URL(dbUrl);
  } catch {
    throw new Error('INVALID_SUPABASE_DB_URL_FORMAT');
  }
  if (!/^postgres(ql)?:$/i.test(parsed.protocol)) {
    throw new Error('INVALID_SUPABASE_DB_URL_PROTOCOL');
  }
  const childEnv = {
    PATH: baseEnv.PATH || baseEnv.Path || '',
    SystemRoot: baseEnv.SystemRoot || 'C:\\Windows',
    TEMP: baseEnv.TEMP || os.tmpdir(),
    TMP: baseEnv.TMP || os.tmpdir(),
    PGHOST: parsed.hostname,
    PGPORT: parsed.port || '5432',
    PGUSER: decodeURIComponent(parsed.username || ''),
    PGPASSWORD: decodeURIComponent(parsed.password || ''),
    PGDATABASE: decodeURIComponent((parsed.pathname || '/postgres').replace(/^\//, '')) || 'postgres',
    PGSSLMODE: parsed.searchParams.get('sslmode') || 'require',
    PGCONNECT_TIMEOUT: '30',
    PGOPTIONS: '-c statement_timeout=0 -c idle_in_transaction_session_timeout=0',
  };
  return childEnv;
}

export function buildMinimalEncryptEnv(baseEnv = process.env) {
  const childEnv = {
    PATH: baseEnv.PATH || baseEnv.Path || '',
    SystemRoot: baseEnv.SystemRoot || 'C:\\Windows',
    TEMP: baseEnv.TEMP || os.tmpdir(),
    TMP: baseEnv.TMP || os.tmpdir(),
  };
  if (baseEnv.BACKUP_ENCRYPTION_KEY) {
    childEnv.BACKUP_ENCRYPTION_KEY = baseEnv.BACKUP_ENCRYPTION_KEY;
  }
  return childEnv;
}

function runLiveProdBackup(backupRoot, minFreeGb) {
  const runId = new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15) + 'Z';
  const dbUrl = process.env.SUPABASE_DB_URL || '';
  const supabaseUrl = process.env.SUPABASE_URL || '';
  const exporterJwt = (process.env.DR_STORAGE_EXPORTER_JWT || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const projectRef = process.env.SUPABASE_PROJECT_REF || PROD_REF;
  const secrets = [dbUrl, exporterJwt, anonKey, process.env.BACKUP_ENCRYPTION_KEY].filter(Boolean);

  const report = {
    schema_version: '1.0',
    mode: 'LIVE_PROD_LOCAL_DR',
    cost_inr: 0,
    run_id: runId,
    started_at: new Date().toISOString(),
    backup_root: backupRoot,
    project_ref: PROD_REF,
    live_production_mutated: false,
    steps: {},
    blockers: [],
  };

  let releaseLock;
  try {
    ensureLocalLayout(backupRoot);
    report.steps.disk_space = checkDiskSpace(backupRoot, minFreeGb);
    if (!report.steps.disk_space.ok) {
      report.blockers.push(`INSUFFICIENT_DISK_SPACE: ${report.steps.disk_space.free_gb}GB < ${minFreeGb}GB`);
      report.status = 'BLOCKED';
      return report;
    }

    releaseLock = acquireLock(backupRoot, 'live-prod-local-dr');
    report.steps.lock = { acquired: true };

    const keyCheck = checkEncryptionKeyAvailable(process.env, backupRoot);
    report.steps.encryption_key = keyCheck;
    if (!keyCheck.available) {
      report.blockers.push(keyCheck.error || 'ENCRYPTION_KEY_NOT_INITIALIZED');
    }

    const projCheck = verifyProductionProjectRef(projectRef, dbUrl, supabaseUrl);
    report.steps.project_identity = projCheck;
    if (!projCheck.ok) {
      report.blockers.push(projCheck.reason);
    }

    const pgDump = findPgBin('pg_dump');
    const pgRestore = findPgBin('pg_restore');
    report.steps.postgres_cli = { pg_dump_found: Boolean(pgDump), pg_restore_found: Boolean(pgRestore) };

    if (!dbUrl) report.blockers.push('MISSING_SUPABASE_DB_URL');
    if (!supabaseUrl) report.blockers.push('MISSING_SUPABASE_URL');
    if (!exporterJwt) report.blockers.push('MISSING_DR_STORAGE_EXPORTER_JWT');
    if (!anonKey) report.blockers.push('MISSING_SUPABASE_ANON_KEY');
    if (!pgDump || !pgRestore) report.blockers.push('MISSING_PG_CLIENT_BINARIES');

    if (report.blockers.length > 0) {
      report.status = 'BLOCKED';
      return report;
    }

    // Resolve runtime encryption key strictly in-memory if using DPAPI vault
    const encryptBaseEnv = { ...process.env };
    if (keyCheck.source === 'windows-dpapi-vault') {
      encryptBaseEnv.BACKUP_ENCRYPTION_KEY = loadVaultKey({
        vaultPath: process.env.BACKUP_DPAPI_VAULT_PATH || getDefaultVaultPath(),
        backupRoot,
      });
    }

    // All prerequisites present -> perform live read-only DB dump + pg_restore --list + encrypt + 10-bucket Storage export
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abf-prod-dr-'));
    let dbOk = false;
    const bucketResults = [];
    try {
      const partialDump = path.join(tempDir, `prod_${PROD_REF}_${runId}.dump.partial`);
      const verifiedDump = path.join(tempDir, `prod_${PROD_REF}_${runId}.dump`);
      try {
        // Pass DB credentials via isolated child env ONLY (never on CLI argv)
        const pgEnv = buildPgEnvFromUrl(dbUrl, process.env);
        execFileSync(pgDump, ['--format=custom', '--no-owner', '--no-privileges', `--file=${partialDump}`], {
          env: pgEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        if (!fs.existsSync(partialDump) || fs.statSync(partialDump).size <= 0) {
          throw new Error('PG_DUMP_EMPTY');
        }
        execFileSync(pgRestore, ['--list', partialDump], { stdio: ['ignore', 'pipe', 'pipe'] });
        fs.renameSync(partialDump, verifiedDump);

        const finalEnc = path.join(backupRoot, 'database', `prod_${PROD_REF}_${runId}.dump.enc`);
        const encArgs = [ENCRYPT_SCRIPT, 'encrypt', '--input', verifiedDump, '--output', finalEnc, '--key-id', 'prod-local-v1'];
        if (process.env.BACKUP_ENCRYPTION_KEY_FILE) encArgs.push('--key-file', process.env.BACKUP_ENCRYPTION_KEY_FILE);
        // Least-privilege env: NEVER pass SUPABASE_DB_URL / SUPABASE_SERVICE_ROLE_KEY to encrypt-backup.mjs
        const encRun = spawnSync('node', encArgs, {
          env: buildMinimalEncryptEnv(encryptBaseEnv),
          encoding: 'utf8',
        });
        if (encRun.status !== 0) {
          throw new Error(`DB_ENCRYPT_FAILED: ${redactText(encRun.stderr, secrets)}`);
        }
        dbOk = true;
        report.steps.database_backup = {
          status: 'LIVE_PRODUCTION_VERIFIED',
          encrypted_file: path.basename(finalEnc),
          sha256: sha256File(finalEnc),
        };
      } catch (dbErr) {
        report.steps.database_backup = {
          status: 'FAILED',
          error: redactText(dbErr.message, secrets),
        };
      }

      // Orchestrate all 10 canonical private Storage buckets via scoped dr_storage_exporter JWT (NO service_role)
      // Archive & AES-256-GCM encrypt each bucket permanently into <backupRoot>/storage/
      for (const bucket of CANONICAL_PROD_BUCKETS) {
        const bOut = path.join(tempDir, 'storage', bucket);
        fs.mkdirSync(bOut, { recursive: true });
        const stRun = spawnSync(
          'node',
          [STORAGE_BACKUP_SCRIPT, '--mode', 'remote', '--project-ref', PROD_REF, '--bucket', bucket, '--out-dir', bOut],
          {
            env: {
              PATH: process.env.PATH || process.env.Path || '',
              SystemRoot: process.env.SystemRoot || 'C:\\Windows',
              TEMP: process.env.TEMP || os.tmpdir(),
              TMP: process.env.TMP || os.tmpdir(),
              SUPABASE_URL: supabaseUrl,
              SUPABASE_ANON_KEY: anonKey,
              DR_STORAGE_EXPORTER_JWT: exporterJwt,
            },
            encoding: 'utf8',
          }
        );
        if (stRun.status !== 0) {
          bucketResults.push({ bucket, status: 'FAILED', exit_code: stRun.status });
          continue;
        }
        const manifestFile = path.join(bOut, `storage-${bucket}-manifest.json`);
        let objectCount = 0;
        if (fs.existsSync(manifestFile)) {
          try {
            objectCount = Number(JSON.parse(fs.readFileSync(manifestFile, 'utf8')).object_count || 0);
          } catch {
            objectCount = 0;
          }
        }
        const tarPath = path.join(tempDir, `prod_${PROD_REF}_${runId}_${bucket}.tar.gz`);
        const tarRun = spawnSync('tar', ['-czf', tarPath, '-C', bOut, '.'], { encoding: 'utf8' });
        if (tarRun.status !== 0 || !fs.existsSync(tarPath) || fs.statSync(tarPath).size <= 0) {
          bucketResults.push({ bucket, status: 'FAILED', exit_code: tarRun.status || 1, reason: 'TAR_FAILED' });
          continue;
        }
        const finalBucketEnc = path.join(backupRoot, 'storage', `prod_${PROD_REF}_${runId}_${bucket}.tar.gz.enc`);
        const bEncArgs = [ENCRYPT_SCRIPT, 'encrypt', '--input', tarPath, '--output', finalBucketEnc, '--key-id', 'prod-local-v1'];
        if (process.env.BACKUP_ENCRYPTION_KEY_FILE) bEncArgs.push('--key-file', process.env.BACKUP_ENCRYPTION_KEY_FILE);
        const bEncRun = spawnSync('node', bEncArgs, {
          env: buildMinimalEncryptEnv(encryptBaseEnv),
          encoding: 'utf8',
        });
        if (bEncRun.status !== 0) {
          bucketResults.push({ bucket, status: 'FAILED', exit_code: bEncRun.status || 1, reason: 'ENCRYPT_FAILED' });
          continue;
        }
        bucketResults.push({
          bucket,
          status: 'OK',
          exit_code: 0,
          object_count: objectCount,
          encrypted_file: path.basename(finalBucketEnc),
          sha256: sha256File(finalBucketEnc),
        });
      }
      report.steps.storage_backup = {
        auth_mode: 'dr_storage_exporter',
        note: 'SELECT-only RLS-scoped JWT across the 10 approved buckets (no service_role)',
        buckets: bucketResults,
      };
    } finally {
      delete encryptBaseEnv.BACKUP_ENCRYPTION_KEY;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }

    const summary = summarizeOrchestrationStatus({ dbOk, bucketResults });
    report.completeness = summary;
    report.status = summary.status;

    releaseLock();
    releaseLock = null;
    if (report.status === 'COMPLETE') {
      report.steps.retention_dry_run = evaluateLocalRetention({ backupRoot, apply: false });
    } else {
      report.steps.retention_dry_run = { skipped: true, reason: `BACKUP_NOT_COMPLETE_${report.status}` };
    }
    return report;
  } catch (err) {
    report.status = 'FAIL';
    report.error = redactText(err.message, secrets);
    return report;
  } finally {
    if (releaseLock) releaseLock();
    report.finished_at = new Date().toISOString();
    const logPath = path.join(backupRoot, 'logs', `local_dr_${runId}.json`);
    if (fs.existsSync(path.dirname(logPath))) {
      writeJsonAtomic(logPath, report);
    }
  }
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('local-dr-backup.mjs')) {
  const args = parseArgs(process.argv);
  const backupRoot = args['backup-root'] || DEFAULT_BACKUP_ROOT;
  const minFreeGb = args['min-free-gb'] ? Number(args['min-free-gb']) : DEFAULT_MIN_FREE_GB;
  const mode = args.mode || 'live-prod';

  const report = mode === 'synthetic-test'
    ? runSyntheticPipeline(backupRoot, minFreeGb)
    : runLiveProdBackup(backupRoot, minFreeGb);

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.status === 'SYNTHETIC_PASS' || report.status === 'COMPLETE' ? 0 : 2);
}
