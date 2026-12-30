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
  return match ? match[1].toLowerCase() : null;
}

function evaluateRetention({ backupDir, offsiteDir, scope, minKeep, dryRun }) {
  if (!['main', 'careers', 'supabase'].includes(scope)) {
    throw new Error(`Invalid scope '${scope}' (must be main, careers, or supabase)`);
  }
  if (!Number.isInteger(minKeep) || minKeep < 1) {
    throw new Error('minKeep must be an integer >= 1 (never delete the last verified backup)');
  }
  if (!fs.existsSync(backupDir)) {
    throw new Error(`Backup directory not found: ${backupDir}`);
  }

  const prefix = scope === 'supabase' ? 'supabase-' : `${scope}-backup-`;
  const entries = fs.readdirSync(backupDir)
    .filter((f) => f.startsWith(prefix) && (f.endsWith('.tar.gz') || f.endsWith('.dump')))
    .map((name) => {
      const full = path.join(backupDir, name);
      const stat = fs.statSync(full);
      return { name, full, size: stat.size, mtimeMs: stat.mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));

  const verified = [];
  const decisions = [];

  for (const item of entries) {
    const checksumPath = `${item.full}.sha256`;
    const offsiteArchive = offsiteDir ? path.join(offsiteDir, item.name) : null;
    const offsiteReceipt = offsiteDir ? path.join(offsiteDir, `${item.name}.offsite-receipt.json`) : null;

    if (item.size === 0) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'empty_or_corrupt_archive' });
      continue;
    }
    if (!fs.existsSync(checksumPath)) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'missing_local_sha256_manifest' });
      continue;
    }
    const expectedHash = parseChecksumFile(checksumPath);
    if (!expectedHash) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'invalid_sha256_manifest' });
      continue;
    }
    const actualHash = sha256File(item.full);
    if (actualHash !== expectedHash) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'local_sha256_mismatch' });
      continue;
    }
    if (!offsiteArchive || !fs.existsSync(offsiteArchive) || !offsiteReceipt || !fs.existsSync(offsiteReceipt)) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'missing_verified_offsite_copy' });
      continue;
    }
    const receipt = JSON.parse(fs.readFileSync(offsiteReceipt, 'utf8'));
    if (!receipt.verified || receipt.sha256 !== actualHash || sha256File(offsiteArchive) !== actualHash) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: 'offsite_verification_failed' });
      continue;
    }
    verified.push(item);
  }

  // Always retain the newest `minKeep` verified known-good backups
  const keepSet = new Set(verified.slice(0, minKeep).map((v) => v.name));
  for (const item of verified) {
    if (keepSet.has(item.name)) {
      decisions.push({ archive: item.name, decision: 'RETAIN', reason: `within_min_keep_${minKeep}` });
    } else if (dryRun) {
      decisions.push({ archive: item.name, decision: 'WOULD_PRUNE', reason: 'all_5_safety_gates_passed_dry_run' });
    } else {
      fs.rmSync(item.full, { force: true });
      fs.rmSync(`${item.full}.sha256`, { force: true });
      if (fs.existsSync(`${item.full}.manifest.json`)) fs.rmSync(`${item.full}.manifest.json`, { force: true });
      decisions.push({ archive: item.name, decision: 'PRUNED', reason: 'all_5_safety_gates_passed' });
    }
  }

  console.log(JSON.stringify({ scope, min_keep: minKeep, dry_run: dryRun, decisions }, null, 2));
}

const args = parseArgs(process.argv);
try {
  const backupDir = args['backup-dir'];
  const offsiteDir = args['offsite-dir'] || '';
  const scope = args.scope || '';
  const minKeep = Number(args['min-keep'] ?? 3);
  const dryRun = args.apply === true ? false : true;
  if (!backupDir || !scope) {
    throw new Error('Usage: prune-backups.mjs --backup-dir <dir> --scope <main|careers|supabase> [--offsite-dir <dir>] [--min-keep <n>] [--apply]');
  }
  evaluateRetention({ backupDir, offsiteDir, scope, minKeep, dryRun });
} catch (err) {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
}
