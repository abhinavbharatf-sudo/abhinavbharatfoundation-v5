#!/usr/bin/env node
/**
 * replicate-backup-offsite.mjs — Provider-neutral offsite backup replication.
 *
 * Security & Reliability Guarantees:
 * - No hardcoded cloud provider or credentials.
 * - Pre-replication and post-replication SHA-256 verification.
 * - Atomic temp (.partial) write so incomplete uploads never look complete.
 * - Replicates both archive AND .sha256 (+ optional .manifest.json).
 * - Fails closed on missing manifest, checksum mismatch, or unavailable destination.
 * - Never prints credentials, tokens, or private URLs.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[k] = true;
      } else {
        args[k] = next;
        i += 1;
      }
    }
  }
  return args;
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function parseChecksumFile(checksumPath) {
  const line = fs.readFileSync(checksumPath, 'utf8').trim().split(/\r?\n/)[0] || '';
  const match = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
  if (!match) {
    throw new Error(`Invalid SHA-256 checksum file format: ${path.basename(checksumPath)}`);
  }
  return match[1].toLowerCase();
}

function replicateLocalMirror({ archive, destDir, dryRun }) {
  const checksumPath = `${archive}.sha256`;
  const manifestPath = `${archive}.manifest.json`;

  if (!fs.existsSync(archive)) throw new Error(`Backup archive missing: ${archive}`);
  if (!fs.existsSync(checksumPath)) throw new Error(`Mandatory checksum manifest missing: ${checksumPath}`);
  if (!fs.existsSync(destDir)) throw new Error(`Offsite destination unavailable: ${destDir}`);

  const expectedHash = parseChecksumFile(checksumPath);
  const preHash = sha256File(archive);
  if (preHash !== expectedHash) {
    throw new Error(`Pre-replication SHA-256 mismatch for ${path.basename(archive)} (archive tampered or corrupt)`);
  }

  const baseName = path.basename(archive);
  if (dryRun) {
    console.log(JSON.stringify({ action: 'DRY_RUN_REPLICATE', archive: baseName, sha256: preHash, status: 'VERIFIED' }));
    return;
  }

  const tmpArchive = path.join(destDir, `${baseName}.partial`);
  const finalArchive = path.join(destDir, baseName);
  const finalChecksum = path.join(destDir, `${baseName}.sha256`);

  if (fs.existsSync(finalArchive)) {
    throw new Error(`Refusing to overwrite existing offsite backup: ${baseName}`);
  }

  try {
    fs.copyFileSync(archive, tmpArchive);
    const postHash = sha256File(tmpArchive);
    if (postHash !== preHash) {
      throw new Error(`Post-replication SHA-256 mismatch for ${baseName}`);
    }
    fs.renameSync(tmpArchive, finalArchive);
    fs.copyFileSync(checksumPath, finalChecksum);
    if (fs.existsSync(manifestPath)) {
      fs.copyFileSync(manifestPath, path.join(destDir, `${baseName}.manifest.json`));
    }
    const receipt = {
      archive: baseName,
      sha256: postHash,
      size_bytes: fs.statSync(finalArchive).size,
      replicated_at_utc: new Date().toISOString(),
      adapter: 'local-mirror',
      verified: true,
    };
    fs.writeFileSync(`${finalArchive}.offsite-receipt.json`, JSON.stringify(receipt, null, 2));
    console.log(JSON.stringify({ action: 'REPLICATED', ...receipt }));
  } catch (err) {
    if (fs.existsSync(tmpArchive)) fs.rmSync(tmpArchive, { force: true });
    throw err;
  }
}

const args = parseArgs(process.argv);
const provider = args.provider || process.env.OFFSITE_PROVIDER || '';
const archive = args.archive;
const destDir = args['dest-dir'] || process.env.OFFSITE_LOCAL_DIR || '';
const dryRun = Boolean(args['dry-run']);

try {
  if (!archive || !provider) {
    throw new Error('Usage: replicate-backup-offsite.mjs --archive <file> --provider <local-mirror|s3-compatible|rclone> [--dest-dir <dir>] [--dry-run]');
  }
  if (provider === 'local-mirror') {
    if (!destDir) throw new Error('--dest-dir (or OFFSITE_LOCAL_DIR) required for local-mirror adapter');
    replicateLocalMirror({ archive, destDir, dryRun });
  } else {
    // Provider-neutral remote adapter boundary (credentials via env only; never logged)
    const required = ['OFFSITE_BUCKET', 'OFFSITE_ENDPOINT', 'OFFSITE_ACCESS_KEY_ID', 'OFFSITE_SECRET_ACCESS_KEY'];
    const missing = required.filter((k) => !process.env[k]);
    if (missing.length > 0) {
      throw new Error(`Remote provider '${provider}' missing required env vars: ${missing.join(', ')}`);
    }
    throw new Error(`Remote adapter '${provider}' execution is gated pending owner-approved encrypted offsite destination`);
  }
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
