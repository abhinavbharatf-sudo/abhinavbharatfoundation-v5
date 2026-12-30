#!/usr/bin/env node
/**
 * restore-supabase-storage.mjs — Verifies every object SHA-256 against manifest
 * BEFORE restoring into an isolated target directory. Rejects tampered/corrupted objects.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2);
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

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(64 * 1024);
  try {
    let bytesRead;
    while ((bytesRead = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
      hash.update(buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function isSafeBucketName(bucket) {
  return (
    typeof bucket === 'string' &&
    bucket.length > 0 &&
    !bucket.includes('..') &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(bucket)
  );
}

function isSafeRelativePath(rel) {
  if (typeof rel !== 'string' || rel.length === 0) return false;
  if (rel.includes('\0') || rel.includes('\\')) return false;
  if (path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel)) return false;
  return !rel.split('/').some((seg) => seg === '..' || seg === '.' || seg === '');
}

function resolveWithin(rootDir, relPath) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(resolvedRoot, relPath);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    throw new Error(`Unsafe path escapes root directory: ${relPath}`);
  }
  return resolvedTarget;
}

function ensureNotSymlinkIfExists(targetPath, label) {
  try {
    const stat = fs.lstatSync(targetPath);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing symlink at ${label}: ${targetPath}`);
    }
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }
}

function copyFileAtomic(src, dest) {
  const tmpDest = `${dest}.partial`;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  ensureNotSymlinkIfExists(dest, 'destination object');
  try {
    fs.copyFileSync(src, tmpDest);
    fs.renameSync(tmpDest, dest);
  } catch (err) {
    fs.rmSync(tmpDest, { force: true });
    throw err;
  }
}

function isValidOptionalString(val) {
  return val === undefined || val === null || typeof val === 'string';
}

function isValidOptionalMetadata(val) {
  return val === undefined || val === null || (typeof val === 'object' && !Array.isArray(val));
}

const args = parseArgs(process.argv);
if (
  typeof args.manifest !== 'string' ||
  typeof args['backup-dir'] !== 'string' ||
  typeof args['target-dir'] !== 'string'
) {
  console.error('Usage: restore-supabase-storage.mjs --manifest <file> --backup-dir <dir> --target-dir <dir> [--dry-run]');
  process.exit(1);
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
} catch {
  console.error('ERROR: failed to read or parse storage backup manifest JSON');
  process.exit(1);
}
if (!manifest || !Array.isArray(manifest.objects) || !isSafeBucketName(manifest.bucket)) {
  console.error('ERROR: invalid storage backup manifest format or unsafe bucket name');
  process.exit(1);
}
if (typeof manifest.object_count === 'number' && manifest.object_count !== manifest.objects.length) {
  console.error('ERROR: manifest object_count mismatch (corrupted or tampered)');
  process.exit(1);
}
if (typeof manifest.failed_count === 'number' && manifest.failed_count > 0) {
  console.error(`ERROR: manifest indicates incomplete backup (failed_count=${manifest.failed_count})`);
  process.exit(1);
}

// Phase 1: Verify ALL objects BEFORE restoring ANY file (atomic safety)
const srcRoot = path.join(args['backup-dir'], 'objects', manifest.bucket);
const destRoot = path.join(args['target-dir'], manifest.bucket);
ensureNotSymlinkIfExists(srcRoot, 'source bucket directory');
ensureNotSymlinkIfExists(destRoot, 'destination bucket directory');

const seenPaths = new Set();
const verified = [];
for (const obj of manifest.objects) {
  if (!obj || !isSafeRelativePath(obj.path)) {
    console.error(`ERROR: unsafe object path rejected: ${obj && obj.path}`);
    process.exit(1);
  }
  if (obj.bucket !== undefined && obj.bucket !== manifest.bucket) {
    console.error(`ERROR: object bucket mismatch for '${obj.path}'`);
    process.exit(1);
  }
  if (seenPaths.has(obj.path)) {
    console.error(`ERROR: duplicate object path rejected: ${obj.path}`);
    process.exit(1);
  }
  seenPaths.add(obj.path);
  if (typeof obj.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(obj.sha256)) {
    console.error(`ERROR: invalid SHA-256 format for object '${obj.path}'`);
    process.exit(1);
  }
  if (
    !isValidOptionalString(obj.content_type) ||
    !isValidOptionalString(obj.created_at) ||
    !isValidOptionalString(obj.updated_at) ||
    !isValidOptionalString(obj.last_accessed_at) ||
    !isValidOptionalString(obj.etag) ||
    !isValidOptionalMetadata(obj.metadata)
  ) {
    console.error(`ERROR: invalid metadata field type for object '${obj.path}'`);
    process.exit(1);
  }
  const src = resolveWithin(srcRoot, obj.path);
  const dest = resolveWithin(destRoot, obj.path);
  if (!fs.existsSync(src)) {
    console.error(`ERROR: missing backup object: ${obj.path}`);
    process.exit(1);
  }
  const stat = fs.lstatSync(src);
  if (!stat.isFile()) {
    console.error(`ERROR: backup object is not a regular file: ${obj.path}`);
    process.exit(1);
  }
  if (typeof obj.size_bytes === 'number' && stat.size !== obj.size_bytes) {
    console.error(`ERROR: size mismatch for object '${obj.path}' (corrupted or tampered)`);
    process.exit(1);
  }
  const actualHash = sha256File(src);
  if (actualHash !== obj.sha256.toLowerCase()) {
    console.error(`ERROR: SHA-256 mismatch for object '${obj.path}' (corrupted or tampered)`);
    process.exit(1);
  }
  ensureNotSymlinkIfExists(dest, 'destination object');
  verified.push({ obj, src, dest });
}

if (args['dry-run']) {
  console.log(`[DRY-RUN] Verified ${verified.length} object(s) in manifest for bucket '${manifest.bucket}'`);
  process.exit(0);
}

// Phase 2: Copy verified objects atomically into isolated destination
fs.mkdirSync(destRoot, { recursive: true });
for (const { src, dest } of verified) {
  copyFileAtomic(src, dest);
}
console.log(`OK: restored ${verified.length} verified object(s) into ${destRoot}`);
