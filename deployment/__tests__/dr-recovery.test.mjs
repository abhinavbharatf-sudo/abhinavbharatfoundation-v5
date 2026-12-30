import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const DEPLOY_DIR = path.join(REPO_ROOT, 'deployment');
const GIT_BASH = fs.existsSync('C:\\Program Files\\Git\\bin\\bash.exe')
  ? 'C:\\Program Files\\Git\\bin\\bash.exe'
  : 'bash';

function runBash(scriptPath, args = [], env = {}) {
  return spawnSync(GIT_BASH, [scriptPath, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createSyntheticTar(tmpDir, name = 'main-backup-test.tar.gz') {
  const pkg = path.join(tmpDir, 'pkg');
  fs.mkdirSync(path.join(pkg, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(pkg, 'index.html'), '<html><body>ok</body></html>');
  fs.writeFileSync(path.join(pkg, 'assets', 'app.js'), 'console.log("ok");');
  const archive = path.join(tmpDir, name);
  const tarRes = spawnSync(GIT_BASH, ['-c', `tar --force-local -czf "${archive.replace(/\\/g, '/')}" -C "${pkg.replace(/\\/g, '/')}" .`], { encoding: 'utf8' });
  assert.equal(tarRes.status, 0, tarRes.stderr);
  const hash = sha256(archive);
  fs.writeFileSync(`${archive}.sha256`, `${hash}  ${name}\n`);
  return { archive, hash };
}

function toPosix(winPath) {
  return winPath.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`);
}

test('P0.1 Rollback: valid DRY_RUN passes with intact SHA-256 and index.html', () => {
  const tmp = makeTempDir('abf-rb-ok-');
  const { archive } = createSyntheticTar(tmp);
  const res = runBash(path.join(DEPLOY_DIR, 'rollback.sh'), ['main', toPosix(archive), '/home/abhinavb/public_html']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /\[DRY-RUN\] Verified rollback plan/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('P0.1 Rollback: rejects invalid SITE_KEY and cross-site DOCROOT mismatch', () => {
  const tmp = makeTempDir('abf-rb-mismatch-');
  const { archive } = createSyntheticTar(tmp);
  const badKey = runBash(path.join(DEPLOY_DIR, 'rollback.sh'), ['invalid', archive, '/home/abhinavb/public_html']);
  assert.notEqual(badKey.status, 0);
  const crossSite = runBash(path.join(DEPLOY_DIR, 'rollback.sh'), ['main', archive, '/home/abhinavb/careers.abfindiagov.org']);
  assert.notEqual(crossSite.status, 0);
  assert.match(crossSite.stderr, /does not match DOCROOT/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('P0.1 Rollback: rejects corrupted SHA-256 checksum and missing backup', () => {
  const tmp = makeTempDir('abf-rb-badsha-');
  const { archive } = createSyntheticTar(tmp);
  fs.writeFileSync(`${archive}.sha256`, `${'0'.repeat(64)}  main-backup-test.tar.gz\n`);
  const badSha = runBash(path.join(DEPLOY_DIR, 'rollback.sh'), ['main', archive, '/home/abhinavb/public_html']);
  assert.notEqual(badSha.status, 0);
  const missing = runBash(path.join(DEPLOY_DIR, 'rollback.sh'), ['main', path.join(tmp, 'nope.tar.gz'), '/home/abhinavb/public_html']);
  assert.notEqual(missing.status, 0);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('P0.1 Rollback: rejects missing .sha256 in live mode (DRY_RUN=false)', () => {
  const tmp = makeTempDir('abf-rb-nosha-');
  const { archive } = createSyntheticTar(tmp);
  fs.rmSync(`${archive}.sha256`);
  const res = runBash(path.join(DEPLOY_DIR, 'rollback.sh'), ['main', archive, '/home/abhinavb/public_html'], { DRY_RUN: 'false', CONFIRM_PROD_MUTATION: 'YES_I_APPROVE' });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /missing mandatory checksum file/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('P0.2 DB Backup/Restore: rejects unauthorized project ref & tampered archive', () => {
  const tmp = makeTempDir('abf-db-');
  const badRef = runBash(path.join(DEPLOY_DIR, 'backup-supabase-db.sh'), ['badref12345678901234', tmp], { SUPABASE_DB_URL: 'postgres://u:p@db.badref12345678901234.supabase.co:5432/postgres' });
  assert.notEqual(badRef.status, 0);
  assert.match(badRef.stderr, /unauthorized Supabase project ref/);

  const mismatch = runBash(path.join(DEPLOY_DIR, 'backup-supabase-db.sh'), ['vlpschmvotaunsxcunnn', tmp], { SUPABASE_DB_URL: 'postgres://u:p@db.ehqpudikkkedgmsvycks.supabase.co:5432/postgres' });
  assert.notEqual(mismatch.status, 0);
  assert.match(mismatch.stderr, /does not match target project ref/);

  const fakeDump = path.join(tmp, 'fake.dump');
  fs.writeFileSync(fakeDump, 'not-a-valid-dump');
  fs.writeFileSync(`${fakeDump}.sha256`, `${'f'.repeat(64)}  fake.dump\n`);
  const badRestore = runBash(path.join(DEPLOY_DIR, 'restore-supabase-db.sh'), [fakeDump, 'ISOLATED_RESTORE_DB_URL']);
  assert.notEqual(badRestore.status, 0);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('P0.3 Storage Backup/Restore: full synthetic export, verify, restore & tamper rejection', () => {
  const tmp = makeTempDir('abf-storage-');
  const srcDir = path.join(tmp, 'src-bucket');
  const backupDir = path.join(tmp, 'backup');
  const restoreDir = path.join(tmp, 'restored');
  fs.mkdirSync(path.join(srcDir, 'cand-001'), { recursive: true });
  fs.writeFileSync(path.join(srcDir, 'cand-001', 'id-proof.pdf'), '%PDF-1.4 synthetic-test-doc');
  fs.writeFileSync(path.join(srcDir, 'cand-001', 'meta.bin'), Buffer.from([1, 2, 3, 4]));

  const exp = spawnSync(process.execPath, [
    path.join(DEPLOY_DIR, 'backup-supabase-storage.mjs'),
    '--bucket', 'candidate-docs',
    '--source-dir', srcDir,
    '--out-dir', backupDir,
  ], { encoding: 'utf8' });
  assert.equal(exp.status, 0, exp.stderr);

  const manifestPath = path.join(backupDir, 'storage-candidate-docs-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.object_count, 2);

  const rst = spawnSync(process.execPath, [
    path.join(DEPLOY_DIR, 'restore-supabase-storage.mjs'),
    '--manifest', manifestPath,
    '--backup-dir', backupDir,
    '--target-dir', restoreDir,
  ], { encoding: 'utf8' });
  assert.equal(rst.status, 0, rst.stderr);
  assert.equal(
    sha256(path.join(restoreDir, 'candidate-docs', 'cand-001', 'id-proof.pdf')),
    sha256(path.join(srcDir, 'cand-001', 'id-proof.pdf')),
  );

  // Tamper 1 object (length change -> size mismatch) and confirm restore rejects atomically
  fs.writeFileSync(path.join(backupDir, 'objects', 'candidate-docs', 'cand-001', 'id-proof.pdf'), 'TAMPERED');
  const tamperSize = spawnSync(process.execPath, [
    path.join(DEPLOY_DIR, 'restore-supabase-storage.mjs'),
    '--manifest', manifestPath,
    '--backup-dir', backupDir,
    '--target-dir', path.join(tmp, 'restored-2'),
  ], { encoding: 'utf8' });
  assert.notEqual(tamperSize.status, 0);
  assert.match(tamperSize.stderr, /size mismatch|SHA-256 mismatch/i);

  // Tamper 1 object (same length -> SHA-256 mismatch) and confirm restore rejects atomically
  const origBytes = fs.readFileSync(path.join(srcDir, 'cand-001', 'id-proof.pdf'));
  const flipped = Buffer.from(origBytes);
  flipped[0] = flipped[0] ^ 0xff;
  fs.writeFileSync(path.join(backupDir, 'objects', 'candidate-docs', 'cand-001', 'id-proof.pdf'), flipped);
  const tamperSha = spawnSync(process.execPath, [
    path.join(DEPLOY_DIR, 'restore-supabase-storage.mjs'),
    '--manifest', manifestPath,
    '--backup-dir', backupDir,
    '--target-dir', path.join(tmp, 'restored-3'),
  ], { encoding: 'utf8' });
  assert.notEqual(tamperSha.status, 0);
  assert.match(tamperSha.stderr, /SHA-256 mismatch/i);

  fs.rmSync(tmp, { recursive: true, force: true });
});
