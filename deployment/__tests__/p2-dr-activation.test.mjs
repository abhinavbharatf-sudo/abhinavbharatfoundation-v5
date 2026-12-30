import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const ENCRYPT_SCRIPT = path.join(REPO_ROOT, 'deployment', 'encrypt-backup.mjs');
const REPLICATE_SCRIPT = path.join(REPO_ROOT, 'deployment', 'replicate-backup-offsite.mjs');
const STORAGE_BACKUP_SCRIPT = path.join(REPO_ROOT, 'deployment', 'backup-supabase-storage.mjs');
const STORAGE_RESTORE_SCRIPT = path.join(REPO_ROOT, 'deployment', 'restore-supabase-storage.mjs');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function runNode(script, args, env = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

function runNodeAsync(script, args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, ...args], {
      env: { ...process.env, ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

test('P2 E2E: encrypt (AES-256-GCM) -> replicate .enc + .meta.json (local-mirror) -> decrypt -> exact hash match', () => {
  const tmp = makeTempDir('abf-p2-e2e-');
  const src = path.join(tmp, 'src');
  const encDir = path.join(tmp, 'enc');
  const offsite = path.join(tmp, 'offsite');
  const dec = path.join(tmp, 'dec');
  for (const d of [src, encDir, offsite, dec]) fs.mkdirSync(d);

  try {
    const plain = path.join(src, 'supabase-prod-synth.dump');
    const data = crypto.randomBytes(128 * 1024);
    fs.writeFileSync(plain, data);

    const key = crypto.randomBytes(32).toString('base64');
    const env = { BACKUP_ENCRYPTION_KEY: key };
    const encFile = path.join(encDir, 'supabase-prod-synth.dump.enc');

    const encRes = runNode(ENCRYPT_SCRIPT, ['encrypt', '--input', plain, '--output', encFile, '--key-id', 'k-2026-12'], env);
    assert.equal(encRes.status, 0, encRes.stderr);
    assert.equal(fs.existsSync(`${encFile}.sha256`), true);
    assert.equal(fs.existsSync(`${encFile}.meta.json`), true);
    assert.equal(encRes.stdout.includes(key), false);

    const repRes = runNode(REPLICATE_SCRIPT, ['--archive', encFile, '--provider', 'local-mirror', '--dest-dir', offsite]);
    assert.equal(repRes.status, 0, repRes.stderr);
    assert.equal(fs.existsSync(path.join(offsite, 'supabase-prod-synth.dump.enc')), true);
    assert.equal(fs.existsSync(path.join(offsite, 'supabase-prod-synth.dump.enc.sha256')), true);
    assert.equal(fs.existsSync(path.join(offsite, 'supabase-prod-synth.dump.enc.meta.json')), true);
    assert.equal(fs.existsSync(path.join(offsite, 'supabase-prod-synth.dump.enc.offsite-receipt.json')), true);

    const restored = path.join(dec, 'restored.dump');
    const decRes = runNode(ENCRYPT_SCRIPT, ['decrypt', '--input', path.join(offsite, 'supabase-prod-synth.dump.enc'), '--output', restored], env);
    assert.equal(decRes.status, 0, decRes.stderr);
    assert.equal(sha256(fs.readFileSync(restored)), sha256(data));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('P2 E2E: s3-compatible SigV4 adapter uploads .enc + .meta.json to loopback mock with HEAD overwrite guard', async () => {
  const store = new Map();
  const seenAuthHeaders = [];
  const server = http.createServer((req, res) => {
    seenAuthHeaders.push(req.headers.authorization || '');
    const key = req.url;
    if (req.method === 'HEAD') {
      if (!store.has(key)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      const entry = store.get(key);
      res.statusCode = 200;
      res.setHeader('content-length', String(entry.length));
      res.setHeader('etag', `"${sha256(entry).slice(0, 16)}"`);
      res.end();
      return;
    }
    if (req.method === 'PUT') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        store.set(key, Buffer.concat(chunks));
        res.statusCode = 200;
        res.end();
      });
      return;
    }
    res.statusCode = 405;
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const tmp = makeTempDir('abf-p2-s3-');

  try {
    const plain = path.join(tmp, 'main-backup-20261230-010000-abc1234.tar.gz');
    fs.writeFileSync(plain, 'synthetic-s3-payload');
    const encFile = `${plain}.enc`;
    const key = crypto.randomBytes(32).toString('base64');

    const encRes = runNode(ENCRYPT_SCRIPT, ['encrypt', '--input', plain, '--output', encFile], { BACKUP_ENCRYPTION_KEY: key });
    assert.equal(encRes.status, 0, encRes.stderr);

    const s3Env = {
      OFFSITE_BUCKET: 'abf-backups-test',
      OFFSITE_ENDPOINT: `http://127.0.0.1:${port}`,
      OFFSITE_ACCESS_KEY_ID: 'TESTACCESSKEY',
      OFFSITE_SECRET_ACCESS_KEY: 'TESTSECRETKEY123456',
      OFFSITE_REGION: 'auto',
      OFFSITE_PREFIX: 'prod',
      OFFSITE_ALLOW_INSECURE_TEST: '1',
    };

    const repRes = await runNodeAsync(REPLICATE_SCRIPT, ['--archive', encFile, '--provider', 's3-compatible'], s3Env);
    assert.equal(repRes.status, 0, repRes.stderr);
    assert.equal(repRes.stdout.includes('TESTSECRETKEY123456'), false);
    assert.equal(seenAuthHeaders.some((h) => h.startsWith('AWS4-HMAC-SHA256 ')), true);
    assert.equal(store.has('/abf-backups-test/prod/main-backup-20261230-010000-abc1234.tar.gz.enc'), true);
    assert.equal(store.has('/abf-backups-test/prod/main-backup-20261230-010000-abc1234.tar.gz.enc.meta.json'), true);
    assert.equal(store.has('/abf-backups-test/prod/main-backup-20261230-010000-abc1234.tar.gz.enc.offsite-receipt.json'), true);

    // Second upload must refuse overwrite
    const rep2 = await runNodeAsync(REPLICATE_SCRIPT, ['--archive', encFile, '--provider', 's3-compatible'], s3Env);
    assert.notEqual(rep2.status, 0);
    assert.match(rep2.stderr, /Refusing to overwrite/i);
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('P2 E2E: remote Supabase Storage export mock (read-only) + restore-supabase-storage verification', async () => {
  const payload = Buffer.from('%PDF-1.4 synthetic-candidate-doc');
  let hits = 0;
  const server = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/storage/v1/bucket') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify([{ id: 'candidate-docs', name: 'candidate-docs', public: false }]));
      return;
    }
    if (req.method === 'POST' && req.url === '/storage/v1/object/list/candidate-docs') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify([
        { name: 'doc1.pdf', id: '1', metadata: { size: payload.length, mimetype: 'application/pdf' } },
      ]));
      return;
    }
    if (req.method === 'GET' && req.url === '/storage/v1/object/candidate-docs/doc1.pdf') {
      hits += 1;
      if (hits === 1) {
        res.statusCode = 503;
        res.end('transient');
        return;
      }
      res.setHeader('content-type', 'application/pdf');
      res.setHeader('content-length', String(payload.length));
      res.end(payload);
      return;
    }
    res.statusCode = 404;
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const tmp = makeTempDir('abf-p2-stor-');

  try {
    const outDir = path.join(tmp, 'backup');
    const restoreDir = path.join(tmp, 'restore');
    const expRes = await runNodeAsync(STORAGE_BACKUP_SCRIPT, [
      '--mode', 'remote',
      '--project-ref', 'ehqpudikkkedgmsvycks',
      '--env', 'prod',
      '--api-base', `http://127.0.0.1:${port}`,
      '--out-dir', outDir,
    ], {
      SUPABASE_SERVICE_ROLE_KEY: 'synthetic-test-key',
      STORAGE_ALLOW_INSECURE_TEST: '1',
    });
    assert.equal(expRes.status, 0, expRes.stderr);
    assert.equal(expRes.stdout.includes('synthetic-test-key'), false);

    const manifestPath = path.join(outDir, 'storage-candidate-docs-manifest.json');
    assert.equal(fs.existsSync(manifestPath), true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(manifest.object_count, 1);
    assert.equal(manifest.failed_count, 0);

    const rstRes = runNode(STORAGE_RESTORE_SCRIPT, [
      '--manifest', manifestPath,
      '--backup-dir', outDir,
      '--target-dir', restoreDir,
    ]);
    assert.equal(rstRes.status, 0, rstRes.stderr);
    assert.equal(sha256(fs.readFileSync(path.join(restoreDir, 'candidate-docs', 'doc1.pdf'))), sha256(payload));
  } finally {
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
