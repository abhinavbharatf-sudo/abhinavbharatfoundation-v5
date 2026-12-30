import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  assertSafeVaultPath,
  getVaultStatus,
  initializeVaultKey,
  loadVaultKey,
  unprotectWithDpapi,
} from '../windows-dpapi-vault.mjs';
import {
  CANONICAL_PROD_BUCKETS,
  summarizeOrchestrationStatus,
  checkEncryptionKeyAvailable,
} from '../local-dr-backup.mjs';

const DEPLOY_DIR = path.resolve(import.meta.dirname, '..');
const ENCRYPT_SCRIPT = path.join(DEPLOY_DIR, 'encrypt-backup.mjs');
const VAULT_SCRIPT = path.join(DEPLOY_DIR, 'windows-dpapi-vault.mjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('DPAPI vault: rejects paths inside backup root and inside repository', () => {
  const backupRoot = makeTempDir('abf-vault-broot-');
  try {
    assert.throws(() => assertSafeVaultPath(path.join(backupRoot, 'k.dpapi'), backupRoot), /BACKUP_ROOT/);
    assert.throws(() => assertSafeVaultPath(path.join(DEPLOY_DIR, 'k.dpapi'), backupRoot), /REPO/);
    const safe = assertSafeVaultPath(path.join(os.tmpdir(), 'abf-safe-vault-check.dpapi'), backupRoot);
    assert.ok(safe.endsWith('abf-safe-vault-check.dpapi'));
  } finally {
    fs.rmSync(backupRoot, { recursive: true, force: true });
  }
});

test('DPAPI vault: status returns missing (exit 2), init refuses overwrite & never displays key, round-trip encrypt/decrypt + wrong-key rejection', {
  skip: process.platform !== 'win32',
}, () => {
  const vaultDir = makeTempDir('abf-dpapi-vault-');
  const backupRoot = makeTempDir('abf-dpapi-broot-');
  const vaultPath = path.join(vaultDir, 'synthetic.dpapi');
  try {
    const statusMissing = spawnSync('node', [VAULT_SCRIPT, 'status', '--vault-path', vaultPath, '--backup-root', backupRoot], {
      encoding: 'utf8',
    });
    assert.equal(statusMissing.status, 2);
    assert.equal(JSON.parse(statusMissing.stdout).initialized, false);

    // Invalid key length must fail closed
    assert.throws(() => initializeVaultKey({ vaultPath, backupRoot, keyBase64: Buffer.from('short').toString('base64') }), /INVALID_AES_256_KEY_LENGTH/);

    // Initialize with synthetic 32-byte key
    const syntheticKey = crypto.randomBytes(32).toString('base64');
    const initRes = initializeVaultKey({ vaultPath, backupRoot, keyBase64: syntheticKey });
    assert.equal(initRes.status, 'INITIALIZED');
    assert.equal(initRes.key_displayed, false);
    assert.equal(JSON.stringify(initRes).includes(syntheticKey), false);

    // Raw blob on disk must NOT contain plaintext key
    const rawBlob = fs.readFileSync(vaultPath, 'utf8');
    assert.equal(rawBlob.includes(syntheticKey), false);

    // Refuse overwrite of existing key
    assert.throws(() => initializeVaultKey({ vaultPath, backupRoot }), /ALREADY_EXISTS/);

    // Status now initialized (exit 0) and local-dr-backup sees DPAPI vault
    const keyAvail = checkEncryptionKeyAvailable({ BACKUP_DPAPI_VAULT_PATH: vaultPath }, backupRoot);
    assert.equal(keyAvail.available, true);
    assert.equal(keyAvail.source, 'windows-dpapi-vault');

    // Load key in-memory & verify round-trip AES-256-GCM + wrong-key rejection
    const loadedKey = loadVaultKey({ vaultPath, backupRoot });
    assert.equal(loadedKey, syntheticKey);

    const plain = path.join(vaultDir, 'sample.bin');
    const enc = path.join(vaultDir, 'sample.bin.enc');
    const dec = path.join(vaultDir, 'sample.dec.bin');
    fs.writeFileSync(plain, 'SYNTHETIC_DPAPI_ROUNDTRIP_PAYLOAD');
    assert.equal(spawnSync('node', [ENCRYPT_SCRIPT, 'encrypt', '--input', plain, '--output', enc], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: loadedKey },
      encoding: 'utf8',
    }).status, 0);
    assert.equal(spawnSync('node', [ENCRYPT_SCRIPT, 'decrypt', '--input', enc, '--output', dec], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: loadedKey },
      encoding: 'utf8',
    }).status, 0);
    assert.equal(fs.readFileSync(dec, 'utf8'), 'SYNTHETIC_DPAPI_ROUNDTRIP_PAYLOAD');

    // Wrong key must fail closed
    const wrongDec = path.join(vaultDir, 'sample.wrong.bin');
    const wrongKey = crypto.randomBytes(32).toString('base64');
    assert.notEqual(spawnSync('node', [ENCRYPT_SCRIPT, 'decrypt', '--input', enc, '--output', wrongDec], {
      env: { ...process.env, BACKUP_ENCRYPTION_KEY: wrongKey },
      encoding: 'utf8',
    }).status, 0);

    // Corrupted DPAPI blob fails closed
    assert.throws(() => unprotectWithDpapi('AAAA' + rawBlob.trim().slice(4)), /DPAPI_OPERATION_FAILED/);

    // Verify status JSON doesn't leak key
    const st = getVaultStatus(vaultPath, backupRoot);
    assert.equal(st.initialized, true);
    assert.equal(JSON.stringify(st).includes(syntheticKey), false);
  } finally {
    fs.rmSync(vaultDir, { recursive: true, force: true });
    fs.rmSync(backupRoot, { recursive: true, force: true });
  }
});

test('Orchestration status: COMPLETE only when DB + all 10 buckets succeed; PARTIAL/BLOCKED otherwise', () => {
  const allOk = CANONICAL_PROD_BUCKETS.map((b) => ({ bucket: b, status: 'OK' }));
  assert.equal(summarizeOrchestrationStatus({ dbOk: true, bucketResults: allOk }).status, 'COMPLETE');

  const oneFailed = allOk.map((b, i) => (i === 3 ? { ...b, status: 'FAILED' } : b));
  const partial = summarizeOrchestrationStatus({ dbOk: true, bucketResults: oneFailed });
  assert.equal(partial.status, 'PARTIAL');
  assert.equal(partial.failed_buckets, 1);

  assert.equal(summarizeOrchestrationStatus({ dbOk: true, bucketResults: allOk.slice(0, 9) }).status, 'PARTIAL');
  assert.equal(summarizeOrchestrationStatus({ dbOk: false, bucketResults: [] }).status, 'BLOCKED');
  assert.equal(summarizeOrchestrationStatus({ dbOk: false, bucketResults: allOk }).status, 'PARTIAL');
});

test('Bash DB scripts: zero password URL on CLI argv, tracing disabled, cleanup traps, Staging & Quarantined blocked', () => {
  const backupSh = fs.readFileSync(path.join(DEPLOY_DIR, 'backup-supabase-db.sh'), 'utf8');
  const restoreSh = fs.readFileSync(path.join(DEPLOY_DIR, 'restore-supabase-db.sh'), 'utf8');

  for (const [name, content] of [['backup-supabase-db.sh', backupSh], ['restore-supabase-db.sh', restoreSh]]) {
    assert.ok(content.includes('set +x'), `${name} must disable shell tracing`);
    assert.ok(content.includes('parse_pg_uri'), `${name} must parse URI into libpq env vars`);
    assert.ok(content.includes('trap cleanup EXIT INT TERM'), `${name} must trap EXIT INT TERM`);
    assert.ok(content.includes('PGPASSWORD'), `${name} must export PGPASSWORD in subshell`);
    assert.ok(content.includes('dmtetjahbxedugszztla'), `${name} must block quarantined ref`);
  }

  // Ensure raw URL vars are NOT passed on pg_dump / pg_restore argv
  assert.equal(/pg_dump[^\n]*"\$DB_URL"/.test(backupSh), false);
  assert.equal(/pg_restore[^\n]*"\$TARGET_URL"/.test(restoreSh), false);
  assert.equal(/--dbname="\$TARGET_URL"/.test(restoreSh), false);
  // Ensure Staging restore is unconditionally blocked
  assert.ok(restoreSh.includes('vlpschmvotaunsxcunnn'));
});
