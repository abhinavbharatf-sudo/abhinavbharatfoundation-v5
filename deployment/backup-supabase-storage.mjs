#!/usr/bin/env node
/**
 * backup-supabase-storage.mjs — Independent Storage bucket export & SHA-256 manifest.
 *
 * Modes:
 *   - Local synthetic/mock mode: --source-dir <dir> --out-dir <dir> --bucket <name>
 *   - Supabase Storage API mode: --project-ref <ref> --bucket <name> --out-dir <dir>
 *     (reads SUPABASE_SERVICE_ROLE_KEY from env; never logs credential values)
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

function walkFiles(dir, base = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, base));
    } else if (entry.isFile()) {
      results.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') });
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel));
}

function backupFromLocalDir(sourceDir, outDir, bucket) {
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Source directory not found: ${sourceDir}`);
  }
  const bucketOut = path.join(outDir, 'objects', bucket);
  fs.mkdirSync(bucketOut, { recursive: true });
  const files = walkFiles(sourceDir);
  const objects = [];

  for (const file of files) {
    if (file.rel.includes('..')) {
      throw new Error(`Unsafe path rejected: ${file.rel}`);
    }
    const dest = path.join(bucketOut, file.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file.full, dest);
    const stat = fs.statSync(dest);
    objects.push({
      bucket,
      path: file.rel,
      size_bytes: stat.size,
      sha256: sha256File(dest),
      content_type: file.rel.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream',
    });
  }

  const manifest = {
    mode: 'local-synthetic',
    bucket,
    created_at_utc: new Date().toISOString(),
    object_count: objects.length,
    objects,
  };
  const manifestPath = path.join(outDir, `storage-${bucket}-manifest.json`);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`OK: exported ${objects.length} object(s) from bucket '${bucket}' -> ${manifestPath}`);
}

const args = parseArgs(process.argv);
if (!args.bucket || !args['out-dir']) {
  console.error('Usage: backup-supabase-storage.mjs --bucket <name> --out-dir <dir> [--source-dir <dir>] [--project-ref <ref>]');
  process.exit(1);
}

if (args['source-dir']) {
  backupFromLocalDir(args['source-dir'], args['out-dir'], args.bucket);
} else {
  const ref = args['project-ref'];
  if (ref !== 'vlpschmvotaunsxcunnn' && ref !== 'ehqpudikkkedgmsvycks') {
    console.error('ERROR: --project-ref must be canonical Staging or Production ref');
    process.exit(1);
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('ERROR: SUPABASE_SERVICE_ROLE_KEY env var required for remote Supabase Storage backup (use --source-dir for isolated local tests)');
    process.exit(1);
  }
  console.error('ERROR: Remote Supabase Storage export intentionally gated — run with explicit owner authorization and off-site encrypted destination');
  process.exit(2);
}
