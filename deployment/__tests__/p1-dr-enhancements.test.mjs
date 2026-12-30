import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const REPLICATE_SCRIPT = path.join(REPO_ROOT, 'deployment', 'replicate-backup-offsite.mjs');
const PRUNE_SCRIPT = path.join(REPO_ROOT, 'deployment', 'prune-backups.mjs');
const DOCS_DIR = path.join(REPO_ROOT, 'documentation');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createBackup(dir, name, content, mtimeSecondsAgo = 0) {
  const archive = path.join(dir, name);
  const buf = Buffer.from(content);
  fs.writeFileSync(archive, buf);
  const hash = sha256(buf);
  fs.writeFileSync(`${archive}.sha256`, `${hash}  ${name}\n`);
  const t = new Date(Date.now() - mtimeSecondsAgo * 1000);
  fs.utimesSync(archive, t, t);
  return { archive, hash };
}

function runNode(script, args, env = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

test('replicate-backup-offsite: replicates archive, checksum, manifest, and receipt', () => {
  const tmp = makeTempDir('abf-p1-rep-ok-');
  const src = path.join(tmp, 'src');
  const dst = path.join(tmp, 'dst');
  fs.mkdirSync(src);
  fs.mkdirSync(dst);

  try {
    const { archive, hash } = createBackup(src, 'main-backup-20261230-010000-abc1234.tar.gz', 'synthetic-main-archive-data');
    fs.writeFileSync(`${archive}.manifest.json`, JSON.stringify({ scope: 'main', ok: true }));

    const res = runNode(REPLICATE_SCRIPT, ['--archive', archive, '--provider', 'local-mirror', '--dest-dir', dst]);
    assert.equal(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout.trim());
    assert.equal(out.action, 'REPLICATED');
    assert.equal(out.sha256, hash);
    assert.equal(out.verified, true);

    assert.equal(fs.existsSync(path.join(dst, path.basename(archive))), true);
    assert.equal(fs.existsSync(path.join(dst, `${path.basename(archive)}.sha256`)), true);
    assert.equal(fs.existsSync(path.join(dst, `${path.basename(archive)}.manifest.json`)), true);
    assert.equal(fs.existsSync(path.join(dst, `${path.basename(archive)}.partial`)), false);

    const receipt = JSON.parse(fs.readFileSync(path.join(dst, `${path.basename(archive)}.offsite-receipt.json`), 'utf8'));
    assert.equal(receipt.verified, true);
    assert.equal(receipt.sha256, hash);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('replicate-backup-offsite: dry-run verifies without writing to destination', () => {
  const tmp = makeTempDir('abf-p1-rep-dry-');
  const src = path.join(tmp, 'src');
  const dst = path.join(tmp, 'dst');
  fs.mkdirSync(src);
  fs.mkdirSync(dst);

  try {
    const { archive, hash } = createBackup(src, 'careers-backup-20261230-010000-abc1234.tar.gz', 'synthetic-careers');
    const res = runNode(REPLICATE_SCRIPT, ['--archive', archive, '--provider', 'local-mirror', '--dest-dir', dst, '--dry-run']);
    assert.equal(res.status, 0, res.stderr);
    const out = JSON.parse(res.stdout.trim());
    assert.equal(out.action, 'DRY_RUN_REPLICATE');
    assert.equal(out.sha256, hash);
    assert.deepEqual(fs.readdirSync(dst), []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('replicate-backup-offsite: fails closed on unavailable destination, tampered archive, missing manifest, and overwrite', () => {
  const tmp = makeTempDir('abf-p1-rep-fail-');
  const src = path.join(tmp, 'src');
  const dst = path.join(tmp, 'dst');
  fs.mkdirSync(src);
  fs.mkdirSync(dst);

  try {
    const { archive } = createBackup(src, 'main-backup-20261230-020000-def5678.tar.gz', 'clean-payload');

    // Unavailable destination
    const rMissingDst = runNode(REPLICATE_SCRIPT, ['--archive', archive, '--provider', 'local-mirror', '--dest-dir', path.join(tmp, 'nope')]);
    assert.notEqual(rMissingDst.status, 0);
    assert.match(rMissingDst.stderr, /unavailable/i);

    // Overwrite refusal
    assert.equal(runNode(REPLICATE_SCRIPT, ['--archive', archive, '--provider', 'local-mirror', '--dest-dir', dst]).status, 0);
    const rOverwrite = runNode(REPLICATE_SCRIPT, ['--archive', archive, '--provider', 'local-mirror', '--dest-dir', dst]);
    assert.notEqual(rOverwrite.status, 0);
    assert.match(rOverwrite.stderr, /Refusing to overwrite/i);

    // Tampered archive
    const badArchive = path.join(src, 'main-backup-20261230-030000-bad0000.tar.gz');
    createBackup(src, path.basename(badArchive), 'original');
    fs.writeFileSync(badArchive, 'tampered');
    const rTamper = runNode(REPLICATE_SCRIPT, ['--archive', badArchive, '--provider', 'local-mirror', '--dest-dir', dst]);
    assert.notEqual(rTamper.status, 0);
    assert.match(rTamper.stderr, /mismatch/i);

    // Missing checksum manifest
    const noManifest = path.join(src, 'main-backup-20261230-040000-nom0000.tar.gz');
    fs.writeFileSync(noManifest, 'no-sha-file');
    const rNoManifest = runNode(REPLICATE_SCRIPT, ['--archive', noManifest, '--provider', 'local-mirror', '--dest-dir', dst]);
    assert.notEqual(rNoManifest.status, 0);
    assert.match(rNoManifest.stderr, /manifest missing/i);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('replicate-backup-offsite: remote adapter fails closed when required env vars are missing', () => {
  const tmp = makeTempDir('abf-p1-rep-env-');
  try {
    const { archive } = createBackup(tmp, 'supabase-20261230-050000.dump', 'synthetic-dump');
    const res = runNode(REPLICATE_SCRIPT, ['--archive', archive, '--provider', 's3-compatible'], {
      OFFSITE_BUCKET: '',
      OFFSITE_ENDPOINT: '',
      OFFSITE_ACCESS_KEY_ID: '',
      OFFSITE_SECRET_ACCESS_KEY: '',
    });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /missing required env vars/i);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('prune-backups: dry-run preserves files, enforces minKeep, retains unverified/no-offsite, and --apply prunes only qualifying old backup', () => {
  const tmp = makeTempDir('abf-p1-prune-');
  const local = path.join(tmp, 'local');
  const offsite = path.join(tmp, 'offsite');
  fs.mkdirSync(local);
  fs.mkdirSync(offsite);

  try {
    // 4 verified backups (newest b4 .. oldest b1)
    const b1 = createBackup(local, 'main-backup-20261226-010000-1111111.tar.gz', 'backup-1', 400);
    const b2 = createBackup(local, 'main-backup-20261227-010000-2222222.tar.gz', 'backup-2', 300);
    const b3 = createBackup(local, 'main-backup-20261228-010000-3333333.tar.gz', 'backup-3', 200);
    const b4 = createBackup(local, 'main-backup-20261229-010000-4444444.tar.gz', 'backup-4', 100);
    for (const b of [b1, b2, b3, b4]) {
      assert.equal(runNode(REPLICATE_SCRIPT, ['--archive', b.archive, '--provider', 'local-mirror', '--dest-dir', offsite]).status, 0);
    }

    // 1 backup with missing .sha256 manifest (must RETAIN)
    const unverifiedName = 'main-backup-20261220-010000-nomanif.tar.gz';
    fs.writeFileSync(path.join(local, unverifiedName), 'unverified');

    // 1 backup with valid local .sha256 but NO offsite copy (must RETAIN)
    const localOnly = createBackup(local, 'main-backup-20261221-010000-localon.tar.gz', 'local-only', 600);

    // Dry run with minKeep=3
    const dryRes = runNode(PRUNE_SCRIPT, ['--backup-dir', local, '--offsite-dir', offsite, '--scope', 'main', '--min-keep', '3']);
    assert.equal(dryRes.status, 0, dryRes.stderr);
    const dryJson = JSON.parse(dryRes.stdout);
    assert.equal(dryJson.dry_run, true);

    const dryMap = new Map(dryJson.decisions.map((d) => [d.archive, d]));
    assert.equal(dryMap.get(path.basename(b1.archive)).decision, 'WOULD_PRUNE');
    assert.equal(dryMap.get(path.basename(b2.archive)).decision, 'RETAIN');
    assert.equal(dryMap.get(path.basename(b3.archive)).decision, 'RETAIN');
    assert.equal(dryMap.get(path.basename(b4.archive)).decision, 'RETAIN');
    assert.equal(dryMap.get(unverifiedName).decision, 'RETAIN');
    assert.equal(dryMap.get(path.basename(localOnly.archive)).decision, 'RETAIN');
    assert.equal(fs.existsSync(b1.archive), true);

    // Apply with minKeep=3: only b1 is deleted
    const applyRes = runNode(PRUNE_SCRIPT, ['--backup-dir', local, '--offsite-dir', offsite, '--scope', 'main', '--min-keep', '3', '--apply']);
    assert.equal(applyRes.status, 0, applyRes.stderr);
    const applyJson = JSON.parse(applyRes.stdout);
    const applyMap = new Map(applyJson.decisions.map((d) => [d.archive, d]));
    assert.equal(applyMap.get(path.basename(b1.archive)).decision, 'PRUNED');

    assert.equal(fs.existsSync(b1.archive), false);
    assert.equal(fs.existsSync(b2.archive), true);
    assert.equal(fs.existsSync(b3.archive), true);
    assert.equal(fs.existsSync(b4.archive), true);
    assert.equal(fs.existsSync(path.join(local, unverifiedName)), true);
    assert.equal(fs.existsSync(localOnly.archive), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('prune-backups: rejects minKeep < 1 and invalid scope', () => {
  const tmp = makeTempDir('abf-p1-prune-guard-');
  try {
    const rMinKeep = runNode(PRUNE_SCRIPT, ['--backup-dir', tmp, '--scope', 'main', '--min-keep', '0']);
    assert.notEqual(rMinKeep.status, 0);
    assert.match(rMinKeep.stderr, /minKeep must be an integer >= 1/i);

    const rScope = runNode(PRUNE_SCRIPT, ['--backup-dir', tmp, '--scope', 'invalid']);
    assert.notEqual(rScope.status, 0);
    assert.match(rScope.stderr, /Invalid scope/i);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('incident runbooks: exist, cover containment/rotation/verification/recovery, and contain no live secrets', () => {
  const runbooks = [
    'RUNBOOK_GITHUB_COMPROMISE.md',
    'RUNBOOK_HOSTINGRAJA_COMPROMISE.md',
    'RUNBOOK_SUPABASE_COMPROMISE.md',
  ];
  const secretPatterns = [
    /ghp_[A-Za-z0-9]{20,}/,
    /github_pat_[A-Za-z0-9_]{20,}/,
    /sb_secret_[A-Za-z0-9_-]{20,}/,
    /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/,
    /-----BEGIN (?:OPENSSH|RSA|EC) PRIVATE KEY-----/,
  ];

  for (const file of runbooks) {
    const full = path.join(DOCS_DIR, file);
    assert.equal(fs.existsSync(full), true, `Missing runbook: ${file}`);
    const content = fs.readFileSync(full, 'utf8');
    assert.ok(content.length > 200, `Runbook too short: ${file}`);
    assert.match(content, /contain|isolate/i, `${file} missing containment guidance`);
    assert.match(content, /rotat|revoke/i, `${file} missing credential rotation/revocation guidance`);
    assert.match(content, /verif/i, `${file} missing verification guidance`);
    assert.match(content, /recover|restore/i, `${file} missing recovery guidance`);
    for (const pat of secretPatterns) {
      assert.equal(pat.test(content), false, `Potential secret pattern detected in ${file}`);
    }
  }
});
