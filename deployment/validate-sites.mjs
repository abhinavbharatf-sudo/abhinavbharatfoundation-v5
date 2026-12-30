#!/usr/bin/env node
/**
 * validate-sites.mjs — Canonical multi-website DR registry validator.
 * Rejects duplicate site_ids/domains, unsafe/overlapping docroots, path traversal,
 * and missing required fields. Never prints secrets.
 */
import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_FIELDS = [
  'site_id',
  'domain',
  'status',
  'docroot',
  'source_path',
  'build_command',
  'artifact_path',
  'health_check_url',
  'hosting_configuration_reference',
  'rollback_configuration',
  'backup_manifest',
  'sha256_verification',
  'release_history',
  'deployment_workflow',
  'rollback_workflow',
  'recovery_runbook',
];
const SITE_ID_RE = /^[a-z][a-z0-9-]{1,31}$/;
const DOMAIN_RE = /^[a-z0-9.-]+\.[a-z]{2,}$/;

function isSafeRelativePath(val) {
  if (typeof val !== 'string' || val.trim() === '') return false;
  if (val === 'TBD') return true;
  if (path.isAbsolute(val) || /^[A-Za-z]:/.test(val)) return false;
  if (val.includes('..') || val.includes('\\..') || val.includes('../')) return false;
  return true;
}

export function validateSitesRegistry(registry) {
  const errors = [];
  if (!registry || typeof registry !== 'object' || !Array.isArray(registry.sites) || registry.sites.length === 0) {
    return { ok: false, errors: ['INVALID_OR_EMPTY_SITES_ARRAY'], site_count: 0 };
  }

  const seenIds = new Set();
  const seenDomains = new Set();
  const seenDocroots = new Set();

  for (const site of registry.sites) {
    for (const field of REQUIRED_FIELDS) {
      if (!(field in site) || site[field] === null || site[field] === undefined || site[field] === '') {
        errors.push(`MISSING_FIELD:${site.site_id || 'unknown'}:${field}`);
      }
    }
    if (!SITE_ID_RE.test(site.site_id || '')) {
      errors.push(`INVALID_SITE_ID:${site.site_id}`);
    }
    if (seenIds.has(site.site_id)) errors.push(`DUPLICATE_SITE_ID:${site.site_id}`);
    seenIds.add(site.site_id);

    if (!DOMAIN_RE.test(site.domain || '')) {
      errors.push(`INVALID_DOMAIN:${site.domain}`);
    }
    if (seenDomains.has(site.domain)) errors.push(`DUPLICATE_DOMAIN:${site.domain}`);
    seenDomains.add(site.domain);

    if (!isSafeRelativePath(site.docroot)) {
      errors.push(`UNSAFE_DOCROOT:${site.site_id}`);
    }
    const normDocroot = String(site.docroot || '').replace(/\/+$/, '').toLowerCase();
    if (seenDocroots.has(normDocroot)) errors.push(`OVERLAPPING_DOCROOT:${site.site_id}`);
    seenDocroots.add(normDocroot);

    if (!isSafeRelativePath(site.backup_manifest) || !isSafeRelativePath(site.release_history)) {
      errors.push(`UNSAFE_PATH:${site.site_id}`);
    }
    if (typeof site.health_check_url === 'string' && !site.health_check_url.startsWith('https://')) {
      errors.push(`NON_HTTPS_HEALTH_URL:${site.site_id}`);
    }
    if (site.rollback_configuration && site.rollback_configuration.dry_run_default !== true) {
      errors.push(`ROLLBACK_DRY_RUN_DEFAULT_MUST_BE_TRUE:${site.site_id}`);
    }
  }

  return { ok: errors.length === 0, errors, site_count: registry.sites.length };
}

if (process.argv[1]?.endsWith('validate-sites.mjs')) {
  const filePath = process.argv[2] || path.join(import.meta.dirname, 'sites.json');
  try {
    const reg = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const res = validateSitesRegistry(reg);
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.ok ? 0 : 1);
  } catch (err) {
    console.error(JSON.stringify({ ok: false, errors: [err.message] }));
    process.exit(1);
  }
}
