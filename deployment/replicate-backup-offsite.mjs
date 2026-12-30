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

const ALLOWED_PROVIDERS = new Set(['local-mirror', 's3-compatible', 'rclone']);
const SAFE_ARCHIVE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(tar\.gz|dump)$/;
const HASH_CHUNK_BYTES = 1024 * 1024; // 1 MiB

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

function getStringArg(args, key) {
  const val = args[key];
  if (val === undefined) return '';
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`Flag --${key} requires a non-empty value`);
  }
  return val;
}

function existsNoFollow(targetPath) {
  try {
    fs.lstatSync(targetPath);
    return true;
  } catch (err) {
    if (err && err.code === 'ENOENT') return false;
    throw err;
  }
}

function assertRegularFileNoFollow(filePath, label) {
  if (!existsNoFollow(filePath)) {
    throw new Error(`${label} missing: ${filePath}`);
  }
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`${label} must be a regular non-symlink file: ${path.basename(filePath)}`);
  }
  return stat;
}

function assertRealDirNoFollow(dirPath, label) {
  if (!existsNoFollow(dirPath)) {
    throw new Error(`${label} unavailable: ${dirPath}`);
  }
  const stat = fs.lstatSync(dirPath);
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(`${label} must be a real non-symlink directory: ${dirPath}`);
  }
  return fs.realpathSync(dirPath);
}

function assertSafeArchiveName(baseName) {
  if (
    !baseName ||
    baseName.includes('\0') ||
    baseName.includes('..') ||
    baseName !== path.basename(baseName) ||
    !SAFE_ARCHIVE_NAME_RE.test(baseName)
  ) {
    throw new Error(`Invalid backup archive filename: ${baseName}`);
  }
}

function assertContainedPath(realDir, targetPath) {
  const resolved = path.resolve(targetPath);
  const prefix = realDir.endsWith(path.sep) ? realDir : `${realDir}${path.sep}`;
  if (!resolved.startsWith(prefix)) {
    throw new Error(`Refusing path outside destination directory: ${path.basename(targetPath)}`);
  }
  return resolved;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(HASH_CHUNK_BYTES);
  const fd = fs.openSync(filePath, 'r');
  try {
    while (true) {
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
      if (bytesRead === 0) break;
      hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
    }
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function copyFileExclusiveChunked(srcPath, tmpPath, mode = 0o600) {
  const buf = Buffer.allocUnsafe(HASH_CHUNK_BYTES);
  const srcFd = fs.openSync(srcPath, 'r');
  let dstFd = null;
  try {
    dstFd = fs.openSync(tmpPath, 'wx', mode);
    while (true) {
      const bytesRead = fs.readSync(srcFd, buf, 0, buf.length, null);
      if (bytesRead === 0) break;
      let offset = 0;
      while (offset < bytesRead) {
        offset += fs.writeSync(dstFd, buf, offset, bytesRead - offset);
      }
    }
    fs.fsyncSync(dstFd);
  } finally {
    if (dstFd !== null) fs.closeSync(dstFd);
    fs.closeSync(srcFd);
  }
}

function writeFileExclusiveSynced(tmpPath, content, mode = 0o600) {
  const fd = fs.openSync(tmpPath, 'wx', mode);
  try {
    fs.writeFileSync(fd, content, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

function commitNoOverwrite(tmpPath, finalPath) {
  // linkSync atomically fails with EEXIST if finalPath already exists (even under race)
  fs.linkSync(tmpPath, finalPath);
  fs.unlinkSync(tmpPath);
}

function parseChecksumFile(checksumPath, expectedBaseName) {
  const raw = fs.readFileSync(checksumPath, 'utf8');
  const line = raw.trim().split(/\r?\n/)[0] || '';
  const match = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
  if (!match) {
    throw new Error(`Invalid SHA-256 checksum file format: ${path.basename(checksumPath)}`);
  }
  const recordedName = match[2].trim();
  if (recordedName.includes('..') || path.basename(recordedName) !== expectedBaseName) {
    throw new Error(`SHA-256 manifest filename mismatch for ${expectedBaseName}`);
  }
  return match[1].toLowerCase();
}

function acquireLock(lockPath) {
  let fd;
  try {
    fd = fs.openSync(lockPath, 'wx', 0o600);
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      throw new Error(`Replication already in progress (lock exists): ${path.basename(lockPath)}`);
    }
    throw err;
  }
  try {
    fs.writeFileSync(fd, `${process.pid} ${new Date().toISOString()}\n`, 'utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function replicateLocalMirror({ archive, destDir, dryRun }) {
  const archiveStat = assertRegularFileNoFollow(archive, 'Backup archive');
  if (archiveStat.size === 0) {
    throw new Error(`Backup archive is empty (0 bytes): ${path.basename(archive)}`);
  }

  const baseName = path.basename(archive);
  assertSafeArchiveName(baseName);

  const realArchiveDir = fs.realpathSync(path.dirname(path.resolve(archive)));
  const checksumPath = `${archive}.sha256`;
  const manifestPath = `${archive}.manifest.json`;

  assertRegularFileNoFollow(checksumPath, 'Mandatory checksum manifest');
  const hasManifest = existsNoFollow(manifestPath);
  if (hasManifest) {
    assertRegularFileNoFollow(manifestPath, 'Backup manifest');
  }

  const realDestDir = assertRealDirNoFollow(destDir, 'Offsite destination');
  if (realArchiveDir === realDestDir) {
    throw new Error('Refusing to replicate backup onto its own source directory');
  }

  const expectedHash = parseChecksumFile(checksumPath, baseName);
  const preHash = sha256File(archive);
  if (preHash !== expectedHash) {
    throw new Error(`Pre-replication SHA-256 mismatch for ${baseName} (archive tampered or corrupt)`);
  }

  if (dryRun) {
    console.log(JSON.stringify({ action: 'DRY_RUN_REPLICATE', archive: baseName, sha256: preHash, status: 'VERIFIED' }));
    return;
  }

  const nonce = `${process.pid}.${crypto.randomBytes(6).toString('hex')}`;
  const lockPath = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.replicate.lock`));
  const tmpArchive = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.${nonce}.partial`));
  const tmpChecksum = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.sha256.${nonce}.partial`));
  const tmpManifest = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.manifest.json.${nonce}.partial`));
  const tmpReceipt = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.offsite-receipt.json.${nonce}.partial`));

  const finalArchive = assertContainedPath(realDestDir, path.join(realDestDir, baseName));
  const finalChecksum = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.sha256`));
  const finalManifest = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.manifest.json`));
  const finalReceipt = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.offsite-receipt.json`));

  const tempFiles = [tmpArchive, tmpChecksum, tmpManifest, tmpReceipt];
  const committedFiles = [];

  acquireLock(lockPath);
  try {
    for (const target of [finalArchive, finalChecksum, finalManifest, finalReceipt]) {
      if (existsNoFollow(target)) {
        throw new Error(`Refusing to overwrite existing offsite backup artifact: ${path.basename(target)}`);
      }
    }

    copyFileExclusiveChunked(archive, tmpArchive, 0o600);
    const postHash = sha256File(tmpArchive);
    if (postHash !== preHash) {
      throw new Error(`Post-replication SHA-256 mismatch for ${baseName}`);
    }

    copyFileExclusiveChunked(checksumPath, tmpChecksum, 0o600);
    if (hasManifest) {
      copyFileExclusiveChunked(manifestPath, tmpManifest, 0o600);
    }

    const receipt = {
      archive: baseName,
      sha256: postHash,
      size_bytes: fs.lstatSync(tmpArchive).size,
      replicated_at_utc: new Date().toISOString(),
      adapter: 'local-mirror',
      verified: true,
    };
    writeFileExclusiveSynced(tmpReceipt, JSON.stringify(receipt, null, 2), 0o600);

    commitNoOverwrite(tmpArchive, finalArchive);
    committedFiles.push(finalArchive);
    commitNoOverwrite(tmpChecksum, finalChecksum);
    committedFiles.push(finalChecksum);
    if (hasManifest) {
      commitNoOverwrite(tmpManifest, finalManifest);
      committedFiles.push(finalManifest);
    }
    commitNoOverwrite(tmpReceipt, finalReceipt);
    committedFiles.push(finalReceipt);

    console.log(JSON.stringify({ action: 'REPLICATED', ...receipt }));
  } catch (err) {
    for (const f of committedFiles) {
      fs.rmSync(f, { force: true });
    }
    throw err;
  } finally {
    for (const tmp of tempFiles) {
      fs.rmSync(tmp, { force: true });
    }
    fs.rmSync(lockPath, { force: true });
  }
}

const args = parseArgs(process.argv);
const provider = getStringArg(args, 'provider') || (process.env.OFFSITE_PROVIDER || '').trim();
const archive = getStringArg(args, 'archive');
const destDir = getStringArg(args, 'dest-dir') || (process.env.OFFSITE_LOCAL_DIR || '').trim();
const dryRun = Boolean(args['dry-run']);

try {
  if (!archive || !provider) {
    throw new Error('Usage: replicate-backup-offsite.mjs --archive <file> --provider <local-mirror|s3-compatible|rclone> [--dest-dir <dir>] [--dry-run]');
  }
  if (!ALLOWED_PROVIDERS.has(provider)) {
    throw new Error(`Unsupported offsite provider '${provider}' (allowed: local-mirror, s3-compatible, rclone)`);
  }
  if (provider === 'local-mirror') {
    if (!destDir) throw new Error('--dest-dir (or OFFSITE_LOCAL_DIR) required for local-mirror adapter');
    replicateLocalMirror({ archive, destDir, dryRun });
  } else {
    // Provider-neutral remote adapter boundary (credentials via env only; never logged)
    const required = ['OFFSITE_BUCKET', 'OFFSITE_ENDPOINT', 'OFFSITE_ACCESS_KEY_ID', 'OFFSITE_SECRET_ACCESS_KEY'];
    const missing = required.filter((k) => !(process.env[k] || '').trim());
    if (missing.length > 0) {
      throw new Error(`Remote provider '${provider}' missing required env vars: ${missing.join(', ')}`);
    }
    throw new Error(`Remote adapter '${provider}' execution is gated pending owner-approved encrypted offsite destination`);
  }
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
