#!/usr/bin/env node
/**
 * check-backup-config.mjs — Zero-secret-leak preflight configuration checker
 * for MAHA-AGRI Production backup & DR automation.
 *
 * Usage:
 *   node deployment/check-backup-config.mjs [--json] [--env-file <path>]
 *
 * Safety Guarantees:
 * - Read-only: never connects to any database, storage API, or remote endpoint.
 * - Zero secret leaks: never prints secret values, connection strings, URLs,
 *   usernames, passwords, tokens, keys, or raw exception strings containing env values.
 * - Enforces canonical Supabase project refs:
 *     Production:  ehqpudikkkedgmsvycks
 *     Staging:     vlpschmvotaunsxcunnn
 *     Quarantined: dmtetjahbxedugszztla
 */
import fs from 'node:fs';
import path from 'node:path';

const PROD_REF = 'ehqpudikkkedgmsvycks';
const STAGING_REF = 'vlpschmvotaunsxcunnn';
const QUARANTINED_REF = 'dmtetjahbxedugszztla';

const KEY_BYTES = 32;
const HEX_KEY_RE = /^[0-9a-fA-F]{64}$/;
const SAFE_BUCKET_NAME_RE = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const SUPABASE_API_HOST_RE = /^([a-z0-9]{10,40})\.supabase\.co$/i;
const SUPABASE_DB_HOST_RE = /^db\.([a-z0-9]{10,40})\.supabase\.co$/i;
const SUPABASE_POOLER_HOST_RE = /^[a-z0-9-]+\.pooler\.supabase\.com$/i;
const SUPABASE_POOLER_USER_RE = /^postgres\.([a-z0-9]{10,40})$/i;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const VARIABLE_SPECS = [
  { name: 'SUPABASE_DB_URL', secret: true, optional: false },
  { name: 'SUPABASE_URL', secret: false, optional: false },
  { name: 'SUPABASE_SERVICE_ROLE_KEY', secret: true, optional: false },
  { name: 'OFFSITE_BUCKET', secret: false, optional: false },
  { name: 'OFFSITE_ENDPOINT', secret: false, optional: false },
  { name: 'OFFSITE_ACCESS_KEY_ID', secret: true, optional: false },
  { name: 'OFFSITE_SECRET_ACCESS_KEY', secret: true, optional: false },
  { name: 'OFFSITE_REGION', secret: false, optional: true },
  { name: 'OFFSITE_PREFIX', secret: false, optional: true },
  { name: 'BACKUP_ENCRYPTION_KEY', secret: true, optional: false },
  { name: 'PROD_DATABASE_URL', secret: true, optional: true },
];

function parseCli(argv) {
  let json = false;
  let envFile = null;

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--json') {
      json = true;
    } else if (token === '--env-file') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Flag --env-file requires a path argument.');
      }
      envFile = next;
      i += 1;
    } else if (token.startsWith('--env-file=')) {
      const val = token.slice('--env-file='.length);
      if (!val) {
        throw new Error('Flag --env-file requires a non-empty path argument.');
      }
      envFile = val;
    } else if (token === '--help' || token === '-h') {
      return { help: true, json, envFile };
    } else {
      const redacted = token.includes('=') ? `${token.slice(0, token.indexOf('='))}=<redacted>` : token;
      throw new Error(`Unknown CLI argument: ${redacted}`);
    }
  }

  return { help: false, json, envFile };
}

function parseEnvFile(filePath) {
  const resolved = path.resolve(filePath);
  const stat = fs.lstatSync(resolved);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error('Provided --env-file must be a regular non-symlink file.');
  }
  const content = fs.readFileSync(resolved, 'utf8');
  const map = new Map();

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const withoutExport = line.startsWith('export ') ? line.slice('export '.length).trim() : line;
    const eqIdx = withoutExport.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = withoutExport.slice(0, eqIdx).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || FORBIDDEN_KEYS.has(key)) continue;
    let value = withoutExport.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    map.set(key, value);
  }
  return map;
}

function loadSourceEnv(envFile) {
  if (envFile !== null) {
    return { source: 'env_file', values: parseEnvFile(envFile) };
  }
  const map = new Map();
  for (const spec of VARIABLE_SPECS) {
    const val = process.env[spec.name];
    if (typeof val === 'string') {
      map.set(spec.name, val);
    }
  }
  return { source: 'process', values: map };
}

function maskProjectRef(ref) {
  if (!ref || typeof ref !== 'string') return null;
  if (ref.length <= 8) return '***';
  return `${ref.slice(0, 4)}...${ref.slice(-4)}`;
}

function extractSupabaseUrlInfo(rawUrl) {
  if (!rawUrl || !rawUrl.trim()) {
    return { present: false, validFormat: false, ref: null, hasQuarantined: false, reason: 'SUPABASE_URL missing' };
  }
  const trimmed = rawUrl.trim();
  const hasQuarantinedSubstring = trimmed.toLowerCase().includes(QUARANTINED_REF);
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      reason: 'SUPABASE_URL is not a valid URL',
    };
  }
  if (parsed.protocol !== 'https:') {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      reason: 'SUPABASE_URL must use https://',
    };
  }
  if (parsed.username || parsed.password) {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      reason: 'SUPABASE_URL must not contain embedded credentials',
    };
  }
  const hostMatch = parsed.hostname.match(SUPABASE_API_HOST_RE);
  if (!hostMatch) {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      reason: 'SUPABASE_URL hostname does not match <ref>.supabase.co',
    };
  }
  const ref = hostMatch[1].toLowerCase();
  return {
    present: true,
    validFormat: true,
    ref,
    hasQuarantined: ref === QUARANTINED_REF || hasQuarantinedSubstring,
    reason: null,
  };
}

function extractDbUrlInfo(rawUrl, label) {
  if (!rawUrl || !rawUrl.trim()) {
    return { present: false, validFormat: false, ref: null, hasQuarantined: false, reason: `${label} missing` };
  }
  const trimmed = rawUrl.trim();
  const hasQuarantinedSubstring = trimmed.toLowerCase().includes(QUARANTINED_REF);
  const hasStagingSubstring = trimmed.toLowerCase().includes(STAGING_REF);
  const hasProdSubstring = trimmed.toLowerCase().includes(PROD_REF);

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : hasStagingSubstring ? STAGING_REF : hasProdSubstring ? PROD_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      hasStaging: hasStagingSubstring,
      hasProd: hasProdSubstring,
      reason: `${label} is not a valid PostgreSQL connection URL`,
    };
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      hasStaging: hasStagingSubstring,
      hasProd: hasProdSubstring,
      reason: `${label} must use postgres:// or postgresql://`,
    };
  }

  let ref = null;
  const dbHostMatch = parsed.hostname.match(SUPABASE_DB_HOST_RE);
  if (dbHostMatch) {
    ref = dbHostMatch[1].toLowerCase();
  } else if (SUPABASE_POOLER_HOST_RE.test(parsed.hostname)) {
    const userMatch = decodeURIComponent(parsed.username || '').match(SUPABASE_POOLER_USER_RE);
    if (userMatch) {
      ref = userMatch[1].toLowerCase();
    }
  }

  if (!ref) {
    return {
      present: true,
      validFormat: false,
      ref: hasQuarantinedSubstring ? QUARANTINED_REF : hasStagingSubstring ? STAGING_REF : null,
      hasQuarantined: hasQuarantinedSubstring,
      hasStaging: hasStagingSubstring,
      hasProd: hasProdSubstring,
      reason: `${label} host/user does not identify a canonical Supabase project ref`,
    };
  }

  return {
    present: true,
    validFormat: true,
    ref,
    hasQuarantined: ref === QUARANTINED_REF || hasQuarantinedSubstring,
    hasStaging: ref === STAGING_REF || hasStagingSubstring,
    hasProd: ref === PROD_REF,
    reason: null,
  };
}

function validateR2Endpoint(rawEndpoint) {
  if (!rawEndpoint || !rawEndpoint.trim()) {
    return { valid: false, reason: 'OFFSITE_ENDPOINT missing' };
  }
  const trimmed = rawEndpoint.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'OFFSITE_ENDPOINT is not a valid URL' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'OFFSITE_ENDPOINT must use https://' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'OFFSITE_ENDPOINT must not contain embedded credentials' };
  }
  if (parsed.search || parsed.hash) {
    return { valid: false, reason: 'OFFSITE_ENDPOINT must not contain query string or fragment' };
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || LOOPBACK_HOSTS.has(host) || !host.includes('.') || host.endsWith('.invalid')) {
    return { valid: false, reason: 'OFFSITE_ENDPOINT hostname is invalid for production offsite storage' };
  }
  if (!/^[a-z0-9.-]+$/.test(host) || host.includes('..')) {
    return { valid: false, reason: 'OFFSITE_ENDPOINT hostname contains invalid characters' };
  }
  return { valid: true, reason: null };
}

function validateBucketName(rawBucket) {
  if (!rawBucket || !rawBucket.trim()) return false;
  const bucket = rawBucket.trim();
  return !bucket.includes('..') && SAFE_BUCKET_NAME_RE.test(bucket);
}

function validateEncryptionKeyFormat(rawKey) {
  if (!rawKey || !rawKey.trim()) return false;
  const trimmed = rawKey.trim();

  if (HEX_KEY_RE.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'hex');
    const ok = buf.length === KEY_BYTES;
    buf.fill(0);
    return ok;
  }

  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized) || normalized.length % 4 === 1) {
    return false;
  }
  const buf = Buffer.from(normalized, 'base64');
  const validLen = buf.length === KEY_BYTES;
  const reencodedNoPad = buf.toString('base64').replace(/=+$/, '');
  const inputNoPad = normalized.replace(/=+$/, '');
  buf.fill(0);
  return validLen && reencodedNoPad === inputNoPad;
}

function evaluateConfig({ source, values }) {
  const errors = [];
  const warnings = [];
  const variables = {};

  for (const spec of VARIABLE_SPECS) {
    const raw = values.get(spec.name);
    const configured = typeof raw === 'string' && raw.trim().length > 0;
    variables[spec.name] = {
      configured: configured ? 'YES' : 'NO',
      scope: configured ? source : 'missing',
      secret_present: spec.secret && configured ? 'YES' : 'NO',
      optional: spec.optional,
    };
  }

  const dbInfo = extractDbUrlInfo(values.get('SUPABASE_DB_URL'), 'SUPABASE_DB_URL');
  const apiInfo = extractSupabaseUrlInfo(values.get('SUPABASE_URL'));
  const serviceRoleKey = (values.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  const hasServiceRoleKey = serviceRoleKey.length > 0;

  if (!dbInfo.present) errors.push('MISSING_SUPABASE_DB_URL');
  else if (dbInfo.reason) errors.push(`INVALID_SUPABASE_DB_URL: ${dbInfo.reason}`);

  if (!apiInfo.present) errors.push('MISSING_SUPABASE_URL');
  else if (apiInfo.reason) errors.push(`INVALID_SUPABASE_URL: ${apiInfo.reason}`);

  if (!hasServiceRoleKey) errors.push('MISSING_SUPABASE_SERVICE_ROLE_KEY');

  // Quarantined project rejection (canonical production backup config must never reference it)
  const quarantinedHit = dbInfo.hasQuarantined || apiInfo.hasQuarantined;
  const quarantinedRejection = quarantinedHit ? 'FAIL' : 'PASS';
  if (quarantinedHit) {
    errors.push('QUARANTINED_PROJECT_REJECTED: references quarantined project ref');
  }

  // Cross-project check
  let crossProjectCheck = 'PASS';
  if (dbInfo.ref && apiInfo.ref && dbInfo.ref !== apiInfo.ref) {
    crossProjectCheck = 'FAIL';
    errors.push('CROSS_PROJECT_MISMATCH: SUPABASE_DB_URL and SUPABASE_URL target different projects');
  } else if (!dbInfo.ref || !apiInfo.ref) {
    crossProjectCheck = 'FAIL';
    errors.push('CROSS_PROJECT_UNVERIFIED: unable to verify matching project ref across DB and API URLs');
  }

  // Strict Production allowlist check
  let allowlistCheck = 'PASS';
  if (!dbInfo.validFormat || !apiInfo.validFormat || !dbInfo.ref || !apiInfo.ref) {
    allowlistCheck = 'FAIL';
  } else if (dbInfo.ref === STAGING_REF || apiInfo.ref === STAGING_REF) {
    allowlistCheck = 'FAIL';
    errors.push('STAGING_PROJECT_REJECTED: staging project ref is not allowed for production backup config');
  } else if (dbInfo.ref !== PROD_REF || apiInfo.ref !== PROD_REF) {
    allowlistCheck = 'FAIL';
    errors.push('NON_PRODUCTION_PROJECT_REJECTED: project ref does not match canonical production ref');
  }

  // R2 / S3-compatible checks
  const endpointCheck = validateR2Endpoint(values.get('OFFSITE_ENDPOINT'));
  const bucketConfigured = validateBucketName(values.get('OFFSITE_BUCKET'));
  const accessKeyPresent = (values.get('OFFSITE_ACCESS_KEY_ID') || '').trim().length > 0;
  const secretKeyPresent = (values.get('OFFSITE_SECRET_ACCESS_KEY') || '').trim().length > 0;
  const r2CredsPresent = accessKeyPresent && secretKeyPresent;

  if (!endpointCheck.valid) errors.push(`INVALID_OFFSITE_ENDPOINT: ${endpointCheck.reason}`);
  if (!bucketConfigured) errors.push('INVALID_OR_MISSING_OFFSITE_BUCKET');
  if (!r2CredsPresent) errors.push('MISSING_OFFSITE_CREDENTIALS');

  // Encryption key checks
  const rawEncKey = values.get('BACKUP_ENCRYPTION_KEY') || '';
  const encKeyAvailable = rawEncKey.trim().length > 0;
  const encKeyValid = encKeyAvailable && validateEncryptionKeyFormat(rawEncKey);

  if (!encKeyAvailable) errors.push('MISSING_BACKUP_ENCRYPTION_KEY');
  else if (!encKeyValid) errors.push('INVALID_BACKUP_ENCRYPTION_KEY_FORMAT');

  // Legacy PROD_DATABASE_URL warning (never fails clean --env-file checks, never leaks value)
  const legacyRaw = values.get('PROD_DATABASE_URL');
  const legacyInfo = extractDbUrlInfo(legacyRaw, 'PROD_DATABASE_URL');
  let legacyWarning = null;
  if (legacyInfo.present && legacyInfo.hasQuarantined) {
    legacyWarning = 'LEGACY_PROD_DATABASE_URL_QUARANTINED: PROD_DATABASE_URL is set and matches quarantined ref dmtetjahbxedugszztla; remove or remediate outside this script before automated runs.';
    warnings.push(legacyWarning);
  } else if (legacyInfo.present && legacyInfo.hasStaging) {
    legacyWarning = 'LEGACY_PROD_DATABASE_URL_STAGING: PROD_DATABASE_URL is set and matches staging ref.';
    warnings.push(legacyWarning);
  } else if (legacyInfo.present) {
    legacyWarning = 'LEGACY_PROD_DATABASE_URL_PRESENT: Legacy PROD_DATABASE_URL is set; backup scripts require SUPABASE_DB_URL.';
    warnings.push(legacyWarning);
  }

  const effectiveRef = apiInfo.ref || dbInfo.ref || null;
  const status = errors.length === 0 ? 'PASS' : 'FAIL';

  return {
    status,
    source,
    variables,
    supabase: {
      project_ref_masked: maskProjectRef(effectiveRef),
      allowlist_check: allowlistCheck,
      quarantined_rejection: quarantinedRejection,
      cross_project_check: crossProjectCheck,
    },
    r2: {
      endpoint_format_valid: endpointCheck.valid ? 'YES' : 'NO',
      bucket_configured: bucketConfigured ? 'YES' : 'NO',
      credentials_present: r2CredsPresent ? 'YES' : 'NO',
    },
    encryption: {
      key_available: encKeyAvailable ? 'YES' : 'NO',
      key_format_valid: encKeyValid ? 'YES' : 'NO',
    },
    legacy_prod_database_url: {
      present: legacyInfo.present,
      matches_quarantined: Boolean(legacyInfo.hasQuarantined),
      matches_staging: Boolean(legacyInfo.hasStaging),
      matches_production: Boolean(legacyInfo.hasProd),
      warning: legacyWarning,
    },
    errors,
    warnings,
  };
}

function formatTextReport(report) {
  const lines = [
    `Backup Config Preflight Status: ${report.status}`,
    `Source: ${report.source}`,
    '',
    'Variables:',
  ];
  for (const [name, info] of Object.entries(report.variables)) {
    lines.push(
      `  ${name}: configured=${info.configured} scope=${info.scope} secret_present=${info.secret_present}${info.optional ? ' (optional)' : ''}`,
    );
  }
  lines.push('');
  lines.push('Supabase Checks:');
  lines.push(`  project_ref_masked: ${report.supabase.project_ref_masked ?? 'null'}`);
  lines.push(`  allowlist_check: ${report.supabase.allowlist_check}`);
  lines.push(`  quarantined_rejection: ${report.supabase.quarantined_rejection}`);
  lines.push(`  cross_project_check: ${report.supabase.cross_project_check}`);
  lines.push('');
  lines.push('R2 / Offsite Checks:');
  lines.push(`  endpoint_format_valid: ${report.r2.endpoint_format_valid}`);
  lines.push(`  bucket_configured: ${report.r2.bucket_configured}`);
  lines.push(`  credentials_present: ${report.r2.credentials_present}`);
  lines.push('');
  lines.push('Encryption Checks:');
  lines.push(`  key_available: ${report.encryption.key_available}`);
  lines.push(`  key_format_valid: ${report.encryption.key_format_valid}`);

  if (report.warnings.length > 0) {
    lines.push('');
    lines.push('Warnings:');
    for (const w of report.warnings) lines.push(`  - ${w}`);
  }
  if (report.errors.length > 0) {
    lines.push('');
    lines.push('Errors:');
    for (const e of report.errors) lines.push(`  - ${e}`);
  }
  return `${lines.join('\n')}\n`;
}

function main() {
  let cli;
  try {
    cli = parseCli(process.argv);
  } catch (err) {
    process.stderr.write(`Error: ${err.message}\n`);
    process.exit(1);
  }

  if (cli.help) {
    process.stdout.write(
      'Usage: node deployment/check-backup-config.mjs [--json] [--env-file <path>]\n',
    );
    process.exit(0);
  }

  let sourceEnv;
  try {
    sourceEnv = loadSourceEnv(cli.envFile);
  } catch (err) {
    process.stderr.write(`Error loading configuration source: ${err.message}\n`);
    process.exit(1);
  }

  const report = evaluateConfig(sourceEnv);
  if (cli.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatTextReport(report));
  }

  process.exit(report.status === 'PASS' ? 0 : 1);
}

main();
