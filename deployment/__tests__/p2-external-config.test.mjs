#!/usr/bin/env node
/**
 * p2-external-config.test.mjs — Synthetic preflight validation tests
 * for deployment/check-backup-config.mjs.
 *
 * Uses strictly synthetic sentinel values; never connects to any live service
 * and never prints real credentials.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CHECKER_PATH = path.resolve(__dirname, '..', 'check-backup-config.mjs');

const PROD_REF = 'ehqpudikkkedgmsvycks';
const STAGING_REF = 'vlpschmvotaunsxcunnn';
const QUARANTINED_REF = 'dmtetjahbxedugszztla';
const WRONG_REF = 'zzzzwrongprojectref1';

const SENTINEL_DB_PASS = 'SENTINEL_DB_PASS_99887766';
const SENTINEL_SERVICE_KEY = 'SENTINEL_SERVICE_ROLE_KEY_AABBCCDD';
const SENTINEL_R2_ACCESS = 'SENTINEL_R2_ACCESS_KEY_11223344';
const SENTINEL_R2_SECRET = 'SENTINEL_R2_SECRET_KEY_55667788';
const SENTINEL_ENC_KEY_HEX = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function validEnv() {
  return {
    SUPABASE_DB_URL: `postgresql://postgres.${PROD_REF}:${SENTINEL_DB_PASS}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
    SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
    SUPABASE_SERVICE_ROLE_KEY: SENTINEL_SERVICE_KEY,
    OFFSITE_BUCKET: 'maha-agri-prod-backups',
    OFFSITE_ENDPOINT: 'https://abcdef123456.r2.cloudflarestorage.com',
    OFFSITE_ACCESS_KEY_ID: SENTINEL_R2_ACCESS,
    OFFSITE_SECRET_ACCESS_KEY: SENTINEL_R2_SECRET,
    OFFSITE_REGION: 'auto',
    OFFSITE_PREFIX: 'prod/db',
    BACKUP_ENCRYPTION_KEY: SENTINEL_ENC_KEY_HEX,
  };
}

function runCheckerWithEnvFile(envObj, extraArgs = ['--json']) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'p2-cfg-test-'));
  const envFile = path.join(tmpDir, 'synthetic.env');
  try {
    const content = Object.entries(envObj)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${v}`)
      .join('\n');
    fs.writeFileSync(envFile, `${content}\n`, 'utf8');

    const res = spawnSync(process.execPath, [CHECKER_PATH, '--env-file', envFile, ...extraArgs], {
      encoding: 'utf8',
    });

    let parsed = null;
    if (extraArgs.includes('--json') && res.stdout.trim()) {
      parsed = JSON.parse(res.stdout);
    }

    return {
      status: res.status,
      stdout: res.stdout || '',
      stderr: res.stderr || '',
      json: parsed,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('1. Wrong Production project rejection', () => {
  const env = validEnv();
  env.SUPABASE_DB_URL = `postgresql://postgres.${WRONG_REF}:${SENTINEL_DB_PASS}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
  env.SUPABASE_URL = `https://${WRONG_REF}.supabase.co`;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.supabase.allowlist_check, 'FAIL');
  assert.ok(res.json.errors.some((e) => e.includes('NON_PRODUCTION_PROJECT_REJECTED')));
});

test('2. Quarantined project rejection (dmtetjahbxedugszztla)', () => {
  const env = validEnv();
  env.SUPABASE_DB_URL = `postgresql://postgres.${QUARANTINED_REF}:${SENTINEL_DB_PASS}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
  env.SUPABASE_URL = `https://${QUARANTINED_REF}.supabase.co`;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.supabase.quarantined_rejection, 'FAIL');
  assert.equal(res.json.supabase.allowlist_check, 'FAIL');
  assert.ok(res.json.errors.some((e) => e.includes('QUARANTINED_PROJECT_REJECTED')));
});

test('3. Staging project rejection (vlpschmvotaunsxcunnn)', () => {
  const env = validEnv();
  env.SUPABASE_DB_URL = `postgresql://postgres.${STAGING_REF}:${SENTINEL_DB_PASS}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
  env.SUPABASE_URL = `https://${STAGING_REF}.supabase.co`;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.supabase.allowlist_check, 'FAIL');
  assert.ok(res.json.errors.some((e) => e.includes('STAGING_PROJECT_REJECTED')));
});

test('4. Missing Production DB credential', () => {
  const env = validEnv();
  delete env.SUPABASE_DB_URL;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.variables.SUPABASE_DB_URL.configured, 'NO');
  assert.equal(res.json.variables.SUPABASE_DB_URL.scope, 'missing');
  assert.equal(res.json.variables.SUPABASE_DB_URL.secret_present, 'NO');
  assert.ok(res.json.errors.some((e) => e.includes('MISSING_SUPABASE_DB_URL')));
});

test('5. Missing Storage credential', () => {
  const env = validEnv();
  delete env.SUPABASE_SERVICE_ROLE_KEY;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.variables.SUPABASE_SERVICE_ROLE_KEY.configured, 'NO');
  assert.equal(res.json.variables.SUPABASE_SERVICE_ROLE_KEY.secret_present, 'NO');
  assert.ok(res.json.errors.some((e) => e.includes('MISSING_SUPABASE_SERVICE_ROLE_KEY')));
});

test('6. Missing R2 credentials', () => {
  const env = validEnv();
  delete env.OFFSITE_ACCESS_KEY_ID;
  delete env.OFFSITE_SECRET_ACCESS_KEY;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.r2.credentials_present, 'NO');
  assert.ok(res.json.errors.some((e) => e.includes('MISSING_OFFSITE_CREDENTIALS')));
});

test('7. Missing encryption key', () => {
  const env = validEnv();
  delete env.BACKUP_ENCRYPTION_KEY;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.encryption.key_available, 'NO');
  assert.equal(res.json.encryption.key_format_valid, 'NO');
  assert.ok(res.json.errors.some((e) => e.includes('MISSING_BACKUP_ENCRYPTION_KEY')));
});

test('8. Incorrect endpoint (plaintext http://, bad host, embedded creds)', () => {
  const badEndpoints = [
    'http://abcdef123456.r2.cloudflarestorage.com',
    'https://localhost:9000',
    'https://user:SENTINEL_ENDPOINT_CREDS@abcdef123456.r2.cloudflarestorage.com',
  ];

  for (const bad of badEndpoints) {
    const env = validEnv();
    env.OFFSITE_ENDPOINT = bad;
    const res = runCheckerWithEnvFile(env);
    assert.equal(res.status, 1);
    assert.equal(res.json.r2.endpoint_format_valid, 'NO');
    assert.ok(res.json.errors.some((e) => e.includes('INVALID_OFFSITE_ENDPOINT')));
    assert.equal(res.stdout.includes('SENTINEL_ENDPOINT_CREDS'), false);
    assert.equal(res.stderr.includes('SENTINEL_ENDPOINT_CREDS'), false);
  }
});

test('9. Secret redaction in logs (sentinel secrets NEVER appear in stdout/stderr)', () => {
  const sentinels = [
    SENTINEL_DB_PASS,
    SENTINEL_SERVICE_KEY,
    SENTINEL_R2_ACCESS,
    SENTINEL_R2_SECRET,
    SENTINEL_ENC_KEY_HEX,
    'SENTINEL_LEGACY_PROD_DB_SECRET_XYZ',
  ];

  // Valid run (JSON + text)
  const validWithLegacy = {
    ...validEnv(),
    PROD_DATABASE_URL: `postgresql://postgres.${QUARANTINED_REF}:SENTINEL_LEGACY_PROD_DB_SECRET_XYZ@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
  };
  for (const args of [['--json'], []]) {
    const res = runCheckerWithEnvFile(validWithLegacy, args);
    const combined = `${res.stdout}\n${res.stderr}`;
    for (const s of sentinels) {
      assert.equal(combined.includes(s), false, `Sentinel leaked in output for args=${args.join(',')}`);
    }
    assert.ok(combined.includes('LEGACY_PROD_DATABASE_URL_QUARANTINED'));
  }

  // Failing run with invalid key format + bad endpoint containing secret
  const failing = {
    ...validEnv(),
    BACKUP_ENCRYPTION_KEY: 'SENTINEL_BAD_ENC_KEY_NEVER_LOG',
    OFFSITE_ENDPOINT: 'https://user:SENTINEL_BAD_EP_PASS@bad.r2.cloudflarestorage.com',
  };
  const failRes = runCheckerWithEnvFile(failing, ['--json']);
  assert.equal(failRes.status, 1);
  const failCombined = `${failRes.stdout}\n${failRes.stderr}`;
  assert.equal(failCombined.includes('SENTINEL_BAD_ENC_KEY_NEVER_LOG'), false);
  assert.equal(failCombined.includes('SENTINEL_BAD_EP_PASS'), false);
});

test('10. Valid synthetic configuration (PASS, exit 0)', () => {
  const env = validEnv();
  const res = runCheckerWithEnvFile(env);

  assert.equal(res.status, 0);
  assert.equal(res.json.status, 'PASS');
  assert.equal(res.json.source, 'env_file');
  assert.equal(res.json.supabase.project_ref_masked, 'ehqp...ycks');
  assert.equal(res.json.supabase.allowlist_check, 'PASS');
  assert.equal(res.json.supabase.quarantined_rejection, 'PASS');
  assert.equal(res.json.supabase.cross_project_check, 'PASS');
  assert.equal(res.json.r2.endpoint_format_valid, 'YES');
  assert.equal(res.json.r2.bucket_configured, 'YES');
  assert.equal(res.json.r2.credentials_present, 'YES');
  assert.equal(res.json.encryption.key_available, 'YES');
  assert.equal(res.json.encryption.key_format_valid, 'YES');
  assert.equal(res.json.errors.length, 0);
});

test('11. Cross-project configuration rejection (SUPABASE_DB_URL vs SUPABASE_URL mismatch)', () => {
  const env = validEnv();
  env.SUPABASE_DB_URL = `postgresql://postgres.${PROD_REF}:${SENTINEL_DB_PASS}@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
  env.SUPABASE_URL = `https://${STAGING_REF}.supabase.co`;

  const res = runCheckerWithEnvFile(env);
  assert.equal(res.status, 1);
  assert.equal(res.json.status, 'FAIL');
  assert.equal(res.json.supabase.cross_project_check, 'FAIL');
  assert.equal(res.json.supabase.allowlist_check, 'FAIL');
  assert.ok(res.json.errors.some((e) => e.includes('CROSS_PROJECT_MISMATCH')));
});
