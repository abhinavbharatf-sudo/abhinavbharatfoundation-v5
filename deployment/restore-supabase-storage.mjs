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
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

const args = parseArgs(process.argv);
if (!args.manifest || !args['backup-dir'] || !args['target-dir']) {
  console.error('Usage: restore-supabase-storage.mjs --manifest <file> --backup-dir <dir> --target-dir <dir> [--dry-run]');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
if (!Array.isArray(manifest.objects) || !manifest.bucket) {
  console.error('ERROR: invalid storage backup manifest format');
  process.exit(1);
}

// Phase 1: Verify ALL objects BEFORE restoring ANY file (atomic safety)
const verified = [];
for (const obj of manifest.objects) {
  if (!obj.path || obj.path.includes('..') || path.isAbsolute(obj.path)) {
    console.error(`ERROR: unsafe object path rejected: ${obj.path}`);
    process.exit(1);
  }
  const src = path.join(args['backup-dir'], 'objects', manifest.bucket, obj.path);
  if (!fs.existsSync(src)) {
    console.error(`ERROR: missing backup object: ${obj.path}`);
    process.exit(1);
  }
  const actualHash = sha256File(src);
  if (actualHash !== obj.sha256) {
    console.error(`ERROR: SHA-256 mismatch for object '${obj.path}' (corrupted or tampered)`);
    process.exit(1);
  }
  verified.push({ obj, src });
}

if (args['dry-run']) {
  console.log(`[DRY-RUN] Verified ${verified.length} object(s) in manifest for bucket '${manifest.bucket}'`);
  process.exit(0);
}

// Phase 2: Copy verified objects into isolated destination
const destRoot = path.join(args['target-dir'], manifest.bucket);
fs.mkdirSync(destRoot, { recursive: true });
for (const { obj, src } of verified) {
  const dest = path.join(destRoot, obj.path);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}
console.log(`OK: restored ${verified.length} verified object(s) into ${destRoot}`);
