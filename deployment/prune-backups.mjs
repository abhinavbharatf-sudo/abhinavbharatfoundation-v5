#!/usr/bin/env node
/**
 * prune-backups.mjs — Fail-closed backup retention & safe pruning engine.
 *
 * Defaults to DRY_RUN=true. A backup qualifies for pruning ONLY when ALL 5 hold:
 *   1. Verified offsite copy receipt exists & matches SHA-256.
 *   2. Local .sha256 manifest exists & matches archive SHA-256.
 *   3. Archive is non-empty and passes integrity verification.
 *   4. Metadata/filename parses to a valid scope (main | careers | supabase).
 *   5. Minimum known-good backup count (minKeep) remains strictly satisfied.
 *
 * Never deletes the last verified backup. Logs every decision as JSON.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const VALID_SCOPES = new Set(['main', 'careers', 'supabase']);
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

function isRegularFileNoFollow(filePath) {
  if (!existsNoFollow(filePath)) return false;
  const stat = fs.lstatSync(filePath);
  return !stat.isSymbolicLink() && stat.isFile();
}

function assertRealDirNoFollow(dirPath, label) {
  if (!existsNoFollow(dirPath)) {
    throw new Error(`${label} not found: ${dirPath}`);
  }
  const stat = fs.lstatSync(dirPath);
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(`${label} must be a real non-symlink directory: ${dirPath}`);
  }
  return fs.realpathSync(dirPath);
}

function assertContainedPath(realDir, targetPath) {
  const resolved = path.resolve(targetPath);
  const prefix = realDir.endsWith(path.sep) ? realDir : `${realDir}${path.sep}`;
  if (!resolved.startsWith(prefix)) {
    throw new Error(`Refusing path outside directory: ${path.basename(targetPath)}`);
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

function parseChecksumFile(checksumPath, expectedBaseName) {
  const line = fs.readFileSync(checksumPath, 'utf8').trim().split(/\r?\n/)[0] || '';
  const match = line.match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
  if (!match) return null;
  const recordedName = match[2].trim();
  if (recordedName.includes('..') || path.basename(recordedName) !== expectedBaseName) {
    return null;
  }
  return match[1].toLowerCase();
}

function acquirePruneLock(lockPath) {
  let fd;
  try {
    fd = fs.openSync(lockPath, 'wx', 0o600);
  } catch (err) {
    if (err && err.code === 'EEXIST') {
      throw new Error(`Concurrent prune already in progress (lock exists): ${path.basename(lockPath)}`);
    }
    throw err;
  }
  try {
    fs.writeFileSync(fd, `${process.pid} ${new Date().toISOString()}\n`, 'utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function evaluateRetention({ backupDir, offsiteDir, scope, minKeep, dryRun }) {
  if (!VALID_SCOPES.has(scope)) {
    throw new Error(`Invalid scope '${scope}' (must be main, careers, or supabase)`);
  }
  if (!Number.isInteger(minKeep) || minKeep < 1) {
    throw new Error('minKeep must be an integer >= 1 (never delete the last verified backup)');
  }
  const realBackupDir = assertRealDirNoFollow(backupDir, 'Backup directory');
  const realOffsiteDir = offsiteDir ? assertRealDirNoFollow(offsiteDir, 'Offsite directory') : null;
  if (realOffsiteDir && realOffsiteDir === realBackupDir) {
    throw new Error('Offsite directory must be distinct from backup directory');
  }

  const lockPath = dryRun
    ? null
    : assertContainedPath(realBackupDir, path.join(realBackupDir, `.prune-${scope}.lock`));

  if (lockPath) acquirePruneLock(lockPath);
  try {
    const prefix = scope === 'supabase' ? 'supabase-' : `${scope}-backup-`;
    const rawNames = fs.readdirSync(realBackupDir)
      .filter((f) => f.startsWith(prefix) && (f.endsWith('.tar.gz') || f.endsWith('.dump')));

    const decisions = [];
    const entries = [];

    for (const name of rawNames) {
      if (name.includes('..') || name !== path.basename(name) || !SAFE_ARCHIVE_NAME_RE.test(name)) {
        decisions.push({ archive: name, decision: 'RETAIN', reason: 'invalid_archive_filename' });
        continue;
      }
      const full = assertContainedPath(realBackupDir, path.join(realBackupDir, name));
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        decisions.push({ archive: name, decision: 'RETAIN', reason: 'unsafe_symlink_or_non_regular_file' });
        continue;
      }
      entries.push({ name, full, size: stat.size, mtimeMs: stat.mtimeMs });
    }

    entries.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));

    const verified = [];

    for (const item of entries) {
      if (/-backup-pre-(deployment|p2p3)-/.test(item.name)) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'protected_historical_baseline' });
        continue;
      }
      const checksumPath = assertContainedPath(realBackupDir, `${item.full}.sha256`);
      const offsiteArchive = realOffsiteDir ? assertContainedPath(realOffsiteDir, path.join(realOffsiteDir, item.name)) : null;
      const offsiteReceipt = realOffsiteDir ? assertContainedPath(realOffsiteDir, path.join(realOffsiteDir, `${item.name}.offsite-receipt.json`)) : null;

      if (item.size === 0) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'empty_or_corrupt_archive' });
        continue;
      }
      if (!isRegularFileNoFollow(checksumPath)) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'missing_local_sha256_manifest' });
        continue;
      }
      const expectedHash = parseChecksumFile(checksumPath, item.name);
      if (!expectedHash) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'invalid_sha256_manifest' });
        continue;
      }
      const actualHash = sha256File(item.full);
      if (actualHash !== expectedHash) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'local_sha256_mismatch' });
        continue;
      }
      if (
        !offsiteArchive ||
        !offsiteReceipt ||
        !isRegularFileNoFollow(offsiteArchive) ||
        !isRegularFileNoFollow(offsiteReceipt)
      ) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'missing_verified_offsite_copy' });
        continue;
      }

      let receiptOk = false;
      try {
        const receipt = JSON.parse(fs.readFileSync(offsiteReceipt, 'utf8'));
        const offsiteStat = fs.lstatSync(offsiteArchive);
        const receiptHash = typeof receipt.sha256 === 'string' ? receipt.sha256.toLowerCase() : '';
        const sizeMatches =
          offsiteStat.size === item.size &&
          (receipt.size_bytes === undefined || receipt.size_bytes === item.size);
        receiptOk =
          receipt.verified === true &&
          receipt.archive === item.name &&
          sizeMatches &&
          receiptHash === actualHash &&
          sha256File(offsiteArchive) === actualHash;
      } catch {
        receiptOk = false;
      }

      if (!receiptOk) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'offsite_verification_failed' });
        continue;
      }
      verified.push(item);
    }

    // Always retain the newest `minKeep` verified known-good backups
    const keepSet = new Set(verified.slice(0, minKeep).map((v) => v.name));
    let remainingVerified = verified.length;

    for (const item of verified) {
      if (keepSet.has(item.name) || (!dryRun && remainingVerified <= minKeep)) {
        decisions.push({ archive: item.name, decision: 'RETAIN', reason: `within_min_keep_${minKeep}` });
      } else if (dryRun) {
        decisions.push({ archive: item.name, decision: 'WOULD_PRUNE', reason: 'all_5_safety_gates_passed_dry_run' });
      } else {
        fs.rmSync(item.full, { force: true });
        fs.rmSync(`${item.full}.sha256`, { force: true });
        const manifestPath = assertContainedPath(realBackupDir, `${item.full}.manifest.json`);
        if (isRegularFileNoFollow(manifestPath)) {
          fs.rmSync(manifestPath, { force: true });
        }
        remainingVerified -= 1;
        decisions.push({ archive: item.name, decision: 'PRUNED', reason: 'all_5_safety_gates_passed' });
      }
    }

    console.log(JSON.stringify({ scope, min_keep: minKeep, dry_run: dryRun, decisions }, null, 2));
  } finally {
    if (lockPath) fs.rmSync(lockPath, { force: true });
  }
}

const args = parseArgs(process.argv);
try {
  const backupDir = getStringArg(args, 'backup-dir');
  const offsiteDir = getStringArg(args, 'offsite-dir');
  const scope = getStringArg(args, 'scope');
  let minKeep = 3;
  if (args['min-keep'] !== undefined) {
    const rawMinKeep = getStringArg(args, 'min-keep');
    if (!/^\d+$/.test(rawMinKeep)) {
      throw new Error('minKeep must be an integer >= 1 (never delete the last verified backup)');
    }
    minKeep = Number(rawMinKeep);
  }
  const dryRun = args.apply === true ? false : true;
  if (!backupDir || !scope) {
    throw new Error('Usage: prune-backups.mjs --backup-dir <dir> --scope <main|careers|supabase> [--offsite-dir <dir>] [--min-keep <n>] [--apply]');
  }
  evaluateRetention({ backupDir, offsiteDir, scope, minKeep, dryRun });
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
