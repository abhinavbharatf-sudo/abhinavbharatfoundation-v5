#!/usr/bin/env node
/**
 * local-dr-retention.mjs — Zero-cost laptop-local DR retention engine.
 *
 * Policy (defaults):
 *   - Keep 7 daily verified encrypted backups per scope (database | storage).
 *   - Keep 4 weekly verified encrypted backups per scope (ISO week bucket).
 *   - Dry-run is ALWAYS default; deletion requires explicit --apply.
 *
 * Hard safety invariants (fail-closed):
 *   1. Never deletes the only/last verified backup in a scope.
 *   2. Never deletes any historical Staging backup (*staging*, vlpschmvotaunsxcunnn).
 *   3. Never deletes a backup before .sha256, .meta.json, and archive integrity pass.
 *   4. Never follows symbolic links or deletes paths escaping --backup-root.
 *   5. Refuses to run when an active lock file (.locks/dr-operation.lock) exists.
 *   6. Never prints credentials, keys, or secret values.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DEFAULT_DAILY_KEEP = 7;
export const DEFAULT_WEEKLY_KEEP = 4;
const HISTORICAL_PROTECTED_RE = /(staging|vlpschmvotaunsxcunnn|pre-(deployment|p2p3)|baseline)/i;
const VALID_SCOPES = new Set(['database', 'storage']);
const LOCK_REL_PATH = path.join('.locks', 'dr-operation.lock');
const HASH_CHUNK_BYTES = 1024 * 1024;

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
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
  const buf = Buffer.allocUnsafe(HASH_CHUNK_BYTES);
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

function parseSha256Sidecar(sidecarPath) {
  const raw = fs.readFileSync(sidecarPath, 'utf8').trim();
  const match = raw.match(/^([0-9a-fA-F]{64})\s/);
  return match ? match[1].toLowerCase() : null;
}

function isoWeekKey(date) {
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function utcDayKey(date) {
  return date.toISOString().slice(0, 10);
}

function isInsideRoot(rootReal, targetPath) {
  const rel = path.relative(rootReal, targetPath);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function parseTimestamp(entryName, metaObj, stat) {
  if (metaObj && typeof metaObj.timestamp === 'string') {
    const parsed = new Date(metaObj.timestamp);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const match = entryName.match(/(\d{4})(\d{2})(\d{2})T?(\d{2})?(\d{2})?(\d{2})?Z?/);
  if (match) {
    const [, y, m, d, hh = '00', mm = '00', ss = '00'] = match;
    const parsed = new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date(stat.mtimeMs);
}

export function evaluateLocalRetention({
  backupRoot,
  scope,
  dailyKeep = DEFAULT_DAILY_KEEP,
  weeklyKeep = DEFAULT_WEEKLY_KEEP,
  apply = false,
}) {
  if (!backupRoot || !fs.existsSync(backupRoot)) {
    throw new Error(`Backup root does not exist: ${backupRoot}`);
  }
  if (!Number.isInteger(dailyKeep) || dailyKeep < 1) {
    throw new Error('dailyKeep must be an integer >= 1');
  }
  if (!Number.isInteger(weeklyKeep) || weeklyKeep < 0) {
    throw new Error('weeklyKeep must be an integer >= 0');
  }
  const scopes = scope ? [scope] : ['database', 'storage'];
  for (const s of scopes) {
    if (!VALID_SCOPES.has(s)) {
      throw new Error(`Invalid scope: ${s} (expected database or storage)`);
    }
  }

  const rootReal = fs.realpathSync(backupRoot);
  const lockPath = path.join(rootReal, LOCK_REL_PATH);
  if (fs.existsSync(lockPath)) {
    throw new Error(`LOCKED: active DR operation lock exists at ${LOCK_REL_PATH}`);
  }

  const decisions = [];

  for (const currentScope of scopes) {
    const scopeDir = path.join(rootReal, currentScope);
    if (!fs.existsSync(scopeDir)) continue;

    const scopeLstat = fs.lstatSync(scopeDir);
    if (scopeLstat.isSymbolicLink() || !scopeLstat.isDirectory()) {
      decisions.push({
        scope: currentScope,
        file: currentScope,
        action: 'RETAIN',
        reason: 'UNSAFE_SCOPE_DIR_SYMLINK_OR_NON_DIR',
      });
      continue;
    }

    const entries = fs.readdirSync(scopeDir).filter((name) => name.endsWith('.enc')).sort();
    const verified = [];

    for (const name of entries) {
      const fullPath = path.join(scopeDir, name);
      const lstat = fs.lstatSync(fullPath);

      if (lstat.isSymbolicLink()) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'SYMLINK_REFUSED' });
        continue;
      }
      const realEntry = fs.realpathSync(fullPath);
      if (!isInsideRoot(rootReal, realEntry)) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'PATH_ESCAPE_REFUSED' });
        continue;
      }
      if (HISTORICAL_PROTECTED_RE.test(name)) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'HISTORICAL_OR_STAGING_PROTECTED' });
        continue;
      }
      if (!lstat.isFile() || lstat.size <= 0) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'EMPTY_OR_NON_FILE_FAIL_CLOSED' });
        continue;
      }

      const shaPath = `${fullPath}.sha256`;
      const metaPath = `${fullPath}.meta.json`;
      if (!fs.existsSync(shaPath) || !fs.existsSync(metaPath)) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'MISSING_SHA256_OR_META' });
        continue;
      }

      let metaObj;
      try {
        metaObj = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      } catch {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'INVALID_META_JSON' });
        continue;
      }

      const expectedSha = parseSha256Sidecar(shaPath);
      if (!expectedSha) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'INVALID_SHA256_SIDECAR' });
        continue;
      }

      const actualSha = sha256File(fullPath);
      if (actualSha !== expectedSha) {
        decisions.push({ scope: currentScope, file: name, action: 'RETAIN', reason: 'SHA256_MISMATCH_FAIL_CLOSED' });
        continue;
      }

      const timestamp = parseTimestamp(name, metaObj, lstat);
      verified.push({
        name,
        fullPath,
        shaPath,
        metaPath,
        size: lstat.size,
        timestamp,
        dayKey: utcDayKey(timestamp),
        weekKey: isoWeekKey(timestamp),
      });
    }

    // Group storage backups independently per bucket (storage:<bucket_name>)
    // so 10 buckets taken on the same day NEVER prune each other.
    const groups = new Map();
    for (const item of verified) {
      let groupKey = currentScope;
      if (currentScope === 'storage') {
        const bMatch = item.name.match(/^\w+_\w+_\d{8}T\d{6}Z_([a-z0-9][a-z0-9-]*)\.tar\.gz\.enc$/i);
        groupKey = bMatch ? `storage:${bMatch[1].toLowerCase()}` : `storage:${item.name}`;
      }
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey).push(item);
    }

    for (const [groupKey, items] of groups.entries()) {
      items.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime() || b.name.localeCompare(a.name));

      const keepSet = new Set();
      const keptDays = new Set();
      const keptWeeks = new Set();

      // Always protect at least the single newest verified backup in THIS group
      if (items.length > 0) {
        keepSet.add(items[0].name);
      }

      for (const item of items) {
        if (keptDays.size < dailyKeep && !keptDays.has(item.dayKey)) {
          keptDays.add(item.dayKey);
          keepSet.add(item.name);
        }
        if (keptWeeks.size < weeklyKeep && !keptWeeks.has(item.weekKey)) {
          keptWeeks.add(item.weekKey);
          keepSet.add(item.name);
        }
      }

      for (const item of items) {
        if (keepSet.has(item.name)) {
          const reason = items[0].name === item.name
            ? 'NEWEST_OR_ONLY_VERIFIED_BACKUP'
            : 'WITHIN_DAILY_OR_WEEKLY_RETENTION';
          decisions.push({
            scope: groupKey,
            file: item.name,
            day: item.dayKey,
            week: item.weekKey,
            action: 'RETAIN',
            reason,
          });
        } else if (apply && keepSet.size >= 1) {
          fs.unlinkSync(item.fullPath);
          if (fs.existsSync(item.shaPath)) fs.unlinkSync(item.shaPath);
          if (fs.existsSync(item.metaPath)) fs.unlinkSync(item.metaPath);
          decisions.push({
            scope: groupKey,
            file: item.name,
            day: item.dayKey,
            week: item.weekKey,
            action: 'PRUNED',
            reason: 'EXCEEDED_7D_4W_POLICY_VERIFIED',
          });
        } else {
          decisions.push({
            scope: groupKey,
            file: item.name,
            day: item.dayKey,
            week: item.weekKey,
            action: 'WOULD_PRUNE',
            reason: 'DRY_RUN_EXCEEDED_7D_4W_POLICY_VERIFIED',
          });
        }
      }
    }
  }

  return {
    mode: apply ? 'APPLY' : 'DRY_RUN',
    backup_root: rootReal,
    policy: { daily_keep: dailyKeep, weekly_keep: weeklyKeep },
    decisions,
    summary: {
      total: decisions.length,
      retained: decisions.filter((d) => d.action === 'RETAIN').length,
      would_prune: decisions.filter((d) => d.action === 'WOULD_PRUNE').length,
      pruned: decisions.filter((d) => d.action === 'PRUNED').length,
    },
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('local-dr-retention.mjs')) {
  try {
    const args = parseArgs(process.argv);
    const backupRoot = args['backup-root'] || 'E:\\ABF_V5_DR_BACKUPS';
    const dailyKeep = args['daily-keep'] ? Number(args['daily-keep']) : DEFAULT_DAILY_KEEP;
    const weeklyKeep = args['weekly-keep'] ? Number(args['weekly-keep']) : DEFAULT_WEEKLY_KEEP;
    const apply = Boolean(args.apply);
    const scope = typeof args.scope === 'string' ? args.scope : undefined;
    const report = evaluateLocalRetention({ backupRoot, scope, dailyKeep, weeklyKeep, apply });
    console.log(JSON.stringify(report, null, 2));
    process.exit(0);
  } catch (err) {
    console.error(JSON.stringify({ status: 'ERROR', message: err.message }));
    process.exit(1);
  }
}
