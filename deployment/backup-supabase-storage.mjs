#!/usr/bin/env node
/**
 * backup-supabase-storage.mjs — Independent READ-ONLY Storage bucket export & SHA-256 manifest.
 *
 * Modes:
 *   - Local synthetic/mock mode:
 *       --source-dir <dir> --out-dir <dir> --bucket <name>
 *   - Remote READ-ONLY Supabase Storage REST API mode:
 *       --mode remote --out-dir <dir> [--bucket <name>]
 *       (--project-ref <ref> | --supabase-url <https://ref.supabase.co>)
 *       [--api-base <http://127.0.0.1:port>]   (ONLY with STORAGE_ALLOW_INSECURE_TEST=1)
 *       (reads SUPABASE_SERVICE_ROLE_KEY from env; never logs credential values or object contents)
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

const PROD_REF = 'ehqpudikkkedgmsvycks';
const STAGING_REF = 'vlpschmvotaunsxcunnn';
const QUARANTINED_REF = 'dmtetjahbxedugszztla';
const CANONICAL_REFS = new Set([PROD_REF, STAGING_REF]);

const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 30_000;
const RETRY_BASE_DELAY_MS = 200;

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
    throw new Error(`Unsafe path escapes target root: ${relPath}`);
  }
  return resolvedTarget;
}

function copyFileAtomic(src, dest) {
  const tmpDest = `${dest}.partial`;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    fs.copyFileSync(src, tmpDest);
    fs.renameSync(tmpDest, dest);
  } catch (err) {
    fs.rmSync(tmpDest, { force: true });
    throw err;
  }
}

function writeFileAtomic(filePath, content) {
  const tmpPath = `${filePath}.partial`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  try {
    fs.writeFileSync(tmpPath, content, 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
}

function encodeStoragePath(relPath) {
  return relPath.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

function isLoopbackHost(hostname) {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1' || hostname === '[::1]';
}

function parseSupabaseRefFromUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid --supabase-url format');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Insecure --supabase-url rejected: https:// is required');
  }
  const match = /^([a-z0-9]{20})\.supabase\.co$/i.exec(parsed.hostname);
  if (!match) {
    throw new Error(`Could not extract canonical Supabase project ref from URL host: ${parsed.hostname}`);
  }
  return { ref: match[1].toLowerCase(), origin: parsed.origin };
}

function resolveRemoteTarget(args) {
  let refFromUrl = null;
  let apiOrigin = null;

  if (typeof args['supabase-url'] === 'string') {
    const parsed = parseSupabaseRefFromUrl(args['supabase-url']);
    refFromUrl = parsed.ref;
    apiOrigin = parsed.origin;
  } else if (args['supabase-url'] === true) {
    throw new Error('--supabase-url requires a URL value');
  }

  const refArg = typeof args['project-ref'] === 'string' ? args['project-ref'].trim().toLowerCase() : null;
  if (args['project-ref'] === true) {
    throw new Error('--project-ref requires a value');
  }

  if (refFromUrl && refArg && refFromUrl !== refArg) {
    throw new Error(`Project ref mismatch: --project-ref (${refArg}) does not match --supabase-url (${refFromUrl})`);
  }

  const ref = refFromUrl || refArg;
  if (!ref) {
    throw new Error('Remote mode requires --supabase-url <https://ref.supabase.co> or --project-ref <ref>');
  }
  if (ref === QUARANTINED_REF) {
    throw new Error('Quarantined legacy Supabase project ref is blocked');
  }
  if (!CANONICAL_REFS.has(ref)) {
    throw new Error(`Non-canonical Supabase project ref rejected: ${ref} (expected ${PROD_REF} or ${STAGING_REF})`);
  }
  if (args.env === 'prod' && ref !== PROD_REF) {
    throw new Error(`Production mode requires canonical production ref ${PROD_REF}, got ${ref}`);
  }

  if (!apiOrigin) {
    apiOrigin = `https://${ref}.supabase.co`;
  }

  if (typeof args['api-base'] === 'string') {
    if (process.env.STORAGE_ALLOW_INSECURE_TEST !== '1') {
      throw new Error('--api-base override is permitted only when STORAGE_ALLOW_INSECURE_TEST=1');
    }
    let testUrl;
    try {
      testUrl = new URL(args['api-base']);
    } catch {
      throw new Error('Invalid --api-base URL format');
    }
    if ((testUrl.protocol !== 'http:' && testUrl.protocol !== 'https:') || !isLoopbackHost(testUrl.hostname)) {
      throw new Error('--api-base override must target a loopback host (127.0.0.1, localhost, or ::1)');
    }
    apiOrigin = testUrl.origin;
  } else if (args['api-base'] === true) {
    throw new Error('--api-base requires a URL value');
  }

  const exporterJwt = (process.env.DR_STORAGE_EXPORTER_JWT || '').trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (exporterJwt && serviceRoleKey) {
    throw new Error('Refusing mixed DR_STORAGE_EXPORTER_JWT and SUPABASE_SERVICE_ROLE_KEY credentials');
  }
  if (exporterJwt) {
    if (!anonKey) {
      throw new Error('SUPABASE_ANON_KEY (or SUPABASE_PUBLISHABLE_KEY) required alongside DR_STORAGE_EXPORTER_JWT');
    }
    const parts = exporterJwt.split('.');
    if (parts.length !== 3) {
      throw new Error('DR_STORAGE_EXPORTER_JWT format invalid');
    }
    let payload;
    try {
      payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    } catch {
      throw new Error('DR_STORAGE_EXPORTER_JWT payload decode failed');
    }
    if (payload?.role !== 'authenticated' || payload?.app_metadata?.dr_storage_exporter !== true) {
      throw new Error('DR_STORAGE_EXPORTER_JWT missing required authenticated role or app_metadata.dr_storage_exporter=true claim');
    }
    if (typeof payload.exp === 'number' && payload.exp <= Math.floor(Date.now() / 1000)) {
      throw new Error('DR_STORAGE_EXPORTER_JWT is expired');
    }
    return { ref, apiOrigin, apiKey: anonKey, bearerToken: exporterJwt, authMode: 'dr_storage_exporter' };
  }
  if (!serviceRoleKey) {
    throw new Error('DR_STORAGE_EXPORTER_JWT (+ SUPABASE_ANON_KEY) or SUPABASE_SERVICE_ROLE_KEY required for remote Supabase Storage backup');
  }
  return { ref, apiOrigin, apiKey: serviceRoleKey, bearerToken: serviceRoleKey, authMode: 'service_role_legacy' };
}

function parsePositiveInt(val, fallback, max, name) {
  if (val === undefined) return fallback;
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1 || n > max) {
    throw new Error(`Invalid ${name}: expected integer between 1 and ${max}`);
  }
  return n;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(statusCode) {
  return statusCode === 429 || (statusCode >= 500 && statusCode <= 599);
}

function computeRetryDelay(attempt, retryAfterHeader) {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, 10_000);
    }
  }
  return Math.min(RETRY_BASE_DELAY_MS * (2 ** attempt), 5_000);
}

function httpRequestOnce({ urlStr, method, headers, body, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const transport = parsed.protocol === 'https:' ? https : http;
    const req = transport.request(
      parsed,
      {
        method,
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
        res.on('error', reject);
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error(`HTTP timeout after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    if (body !== undefined) {
      req.write(body);
    }
    req.end();
  });
}

async function requestJsonWithRetry({ urlStr, method, apiKey, bearerToken, jsonBody, maxRetries, timeoutMs }) {
  const headers = {
    apikey: apiKey,
    Authorization: `Bearer ${bearerToken}`,
    Accept: 'application/json',
  };
  let body;
  if (jsonBody !== undefined) {
    body = Buffer.from(JSON.stringify(jsonBody), 'utf8');
    headers['Content-Type'] = 'application/json';
    headers['Content-Length'] = String(body.length);
  }

  let lastErr;
  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    try {
      const res = await httpRequestOnce({ urlStr, method, headers, body, timeoutMs });
      if (res.statusCode >= 200 && res.statusCode < 300) {
        try {
          return JSON.parse(res.body.toString('utf8'));
        } catch {
          throw new Error(`Invalid JSON response from Storage API (status ${res.statusCode})`);
        }
      }
      if (isRetryableStatus(res.statusCode) && attempt + 1 < maxRetries) {
        const delay = computeRetryDelay(attempt, res.headers['retry-after']);
        await sleep(delay);
        continue;
      }
      throw new Error(`Storage API ${method} failed with HTTP ${res.statusCode}`);
    } catch (err) {
      lastErr = err;
      const isHttpNonRetryable = /HTTP (?!429|5\d\d)\d{3}/.test(err.message);
      if (isHttpNonRetryable || attempt + 1 >= maxRetries) {
        throw err;
      }
      await sleep(computeRetryDelay(attempt));
    }
  }
  throw lastErr || new Error('Storage API request failed');
}

function downloadStreamOnce({ urlStr, apiKey, bearerToken, destPartial, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const transport = parsed.protocol === 'https:' ? https : http;
    const headers = {
      apikey: apiKey,
      Authorization: `Bearer ${bearerToken}`,
    };
    const req = transport.request(
      parsed,
      {
        method: 'GET',
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const statusCode = res.statusCode || 0;
        if (statusCode < 200 || statusCode >= 300) {
          res.resume();
          const err = new Error(`Object download failed with HTTP ${statusCode}`);
          err.statusCode = statusCode;
          err.retryAfter = res.headers['retry-after'];
          reject(err);
          return;
        }

        fs.mkdirSync(path.dirname(destPartial), { recursive: true });
        const out = fs.createWriteStream(destPartial);
        const hash = crypto.createHash('sha256');
        let bytesWritten = 0;

        res.on('data', (chunk) => {
          bytesWritten += chunk.length;
          hash.update(chunk);
        });
        res.on('error', (err) => {
          out.destroy();
          reject(err);
        });
        out.on('error', (err) => {
          res.destroy();
          reject(err);
        });
        out.on('finish', () => {
          const contentLengthHeader = res.headers['content-length'];
          const declaredLength = contentLengthHeader !== undefined ? Number(contentLengthHeader) : null;
          resolve({
            sizeBytes: bytesWritten,
            sha256: hash.digest('hex'),
            contentType: typeof res.headers['content-type'] === 'string'
              ? res.headers['content-type'].split(';')[0].trim()
              : null,
            etag: typeof res.headers.etag === 'string' ? res.headers.etag.replace(/^"|"$/g, '') : null,
            declaredLength: Number.isFinite(declaredLength) && declaredLength >= 0 ? declaredLength : null,
          });
        });

        res.pipe(out);
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Object download timeout after ${timeoutMs}ms`));
    });
    req.on('error', reject);
    req.end();
  });
}

async function downloadObjectAtomic({ urlStr, apiKey, bearerToken, dest, expectedSize, maxRetries, timeoutMs }) {
  const destPartial = `${dest}.partial`;
  let lastErr;
  for (let attempt = 0; attempt < maxRetries; attempt += 1) {
    try {
      const result = await downloadStreamOnce({ urlStr, apiKey, bearerToken, destPartial, timeoutMs });
      if (result.declaredLength !== null && result.sizeBytes !== result.declaredLength) {
        throw new Error(`Downloaded size (${result.sizeBytes}) does not match Content-Length (${result.declaredLength})`);
      }
      if (typeof expectedSize === 'number' && expectedSize >= 0 && result.sizeBytes !== expectedSize) {
        throw new Error(`Downloaded size (${result.sizeBytes}) does not match listed metadata size (${expectedSize})`);
      }
      fs.renameSync(destPartial, dest);
      return result;
    } catch (err) {
      fs.rmSync(destPartial, { force: true });
      lastErr = err;
      const retryable = err.statusCode === undefined
        ? !/does not match/.test(err.message)
        : isRetryableStatus(err.statusCode);
      if (!retryable || attempt + 1 >= maxRetries) {
        throw err;
      }
      await sleep(computeRetryDelay(attempt, err.retryAfter));
    }
  }
  throw lastErr || new Error('Object download failed');
}

function sanitizeMetadata(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const out = {};
  for (const key of ['size', 'mimetype', 'cacheControl', 'eTag', 'lastModified']) {
    if (meta[key] !== undefined && meta[key] !== null) {
      out[key] = meta[key];
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

async function listRemoteBuckets({ apiOrigin, apiKey, bearerToken, maxRetries, timeoutMs }) {
  const urlStr = `${apiOrigin}/storage/v1/bucket`;
  const data = await requestJsonWithRetry({
    urlStr,
    method: 'GET',
    apiKey,
    bearerToken,
    maxRetries,
    timeoutMs,
  });
  if (!Array.isArray(data)) {
    throw new Error('Unexpected response from GET /storage/v1/bucket (expected array)');
  }
  const names = [];
  for (const entry of data) {
    const name = entry && (entry.id || entry.name);
    if (!isSafeBucketName(name)) {
      throw new Error(`Unsafe bucket name returned by Storage API: ${String(name)}`);
    }
    names.push(name);
  }
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}

async function listAllObjectsInBucket({ apiOrigin, apiKey, bearerToken, bucket, pageSize, maxRetries, timeoutMs }) {
  const queue = [''];
  const visitedPrefixes = new Set(['']);
  const objects = [];
  const listUrl = `${apiOrigin}/storage/v1/object/list/${encodeURIComponent(bucket)}`;

  while (queue.length > 0) {
    const prefix = queue.shift();
    let offset = 0;

    while (true) {
      const page = await requestJsonWithRetry({
        urlStr: listUrl,
        method: 'POST',
        apiKey,
        bearerToken,
        jsonBody: {
          prefix,
          limit: pageSize,
          offset,
          sortBy: { column: 'name', order: 'asc' },
        },
        maxRetries,
        timeoutMs,
      });

      if (!Array.isArray(page)) {
        throw new Error(`Unexpected response from POST /storage/v1/object/list/${bucket} (expected array)`);
      }

      for (const entry of page) {
        if (!entry || typeof entry.name !== 'string' || entry.name.length === 0) {
          throw new Error(`Invalid object entry returned for bucket '${bucket}'`);
        }
        if (entry.name.includes('/') || entry.name.includes('\\') || entry.name.includes('\0') || entry.name === '.' || entry.name === '..') {
          throw new Error(`Unsafe object entry name rejected in bucket '${bucket}': ${entry.name}`);
        }

        const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
        const isFolder = entry.id === null || entry.id === undefined;

        if (isFolder && !entry.metadata) {
          if (!visitedPrefixes.has(fullPath)) {
            visitedPrefixes.add(fullPath);
            queue.push(fullPath);
          }
        } else {
          if (!isSafeRelativePath(fullPath)) {
            throw new Error(`Unsafe object path rejected in bucket '${bucket}': ${fullPath}`);
          }
          objects.push({
            path: fullPath,
            created_at: typeof entry.created_at === 'string' ? entry.created_at : null,
            updated_at: typeof entry.updated_at === 'string' ? entry.updated_at : null,
            last_accessed_at: typeof entry.last_accessed_at === 'string' ? entry.last_accessed_at : null,
            metadata: sanitizeMetadata(entry.metadata),
          });
        }
      }

      if (page.length < pageSize) {
        break;
      }
      offset += page.length;
    }
  }

  return objects.sort((a, b) => a.path.localeCompare(b.path));
}

async function backupBucketFromRemote({ target, bucket, outDir, pageSize, maxRetries, timeoutMs }) {
  if (!isSafeBucketName(bucket)) {
    throw new Error(`Unsafe bucket name rejected: ${bucket}`);
  }
  const bucketOut = path.join(outDir, 'objects', bucket);
  fs.mkdirSync(bucketOut, { recursive: true });

  const listed = await listAllObjectsInBucket({
    apiOrigin: target.apiOrigin,
    apiKey: target.apiKey,
    bearerToken: target.bearerToken,
    bucket,
    pageSize,
    maxRetries,
    timeoutMs,
  });

  const exported = [];
  const failures = [];

  for (const item of listed) {
    const dest = resolveWithin(bucketOut, item.path);
    const objectUrl = `${target.apiOrigin}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeStoragePath(item.path)}`;
    const expectedSize = item.metadata && typeof item.metadata.size === 'number' ? item.metadata.size : null;

    try {
      const dl = await downloadObjectAtomic({
        urlStr: objectUrl,
        apiKey: target.apiKey,
        bearerToken: target.bearerToken,
        dest,
        expectedSize,
        maxRetries,
        timeoutMs,
      });
      const contentType =
        (item.metadata && typeof item.metadata.mimetype === 'string' && item.metadata.mimetype) ||
        dl.contentType ||
        'application/octet-stream';

      exported.push({
        bucket,
        path: item.path,
        size_bytes: dl.sizeBytes,
        sha256: dl.sha256,
        content_type: contentType,
        created_at: item.created_at,
        updated_at: item.updated_at,
        last_accessed_at: item.last_accessed_at,
        etag: dl.etag || (item.metadata && typeof item.metadata.eTag === 'string' ? item.metadata.eTag : null),
        metadata: item.metadata,
      });
    } catch (err) {
      failures.push({ path: item.path, error: err.message });
    }
  }

  const manifest = {
    mode: 'remote-supabase-storage',
    project_ref: target.ref,
    bucket,
    created_at_utc: new Date().toISOString(),
    object_count: exported.length,
    failed_count: failures.length,
    objects: exported,
  };
  const manifestPath = path.join(outDir, `storage-${bucket}-manifest.json`);

  if (failures.length > 0) {
    // Fail closed: do NOT publish a manifest claiming a clean complete backup.
    for (const f of failures) {
      console.error(`ERROR: bucket '${bucket}' object '${f.path}' failed: ${f.error}`);
    }
    throw new Error(`Storage backup incomplete for bucket '${bucket}': ${failures.length} object(s) failed`);
  }

  writeFileAtomic(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`OK: exported ${exported.length} object(s) from remote bucket '${bucket}' (${target.ref}) -> ${manifestPath}`);
}

function backupFromLocalDir(sourceDir, outDir, bucket) {
  if (!isSafeBucketName(bucket)) {
    throw new Error(`Unsafe bucket name rejected: ${bucket}`);
  }
  if (!fs.existsSync(sourceDir)) {
    throw new Error(`Source directory not found: ${sourceDir}`);
  }
  const bucketOut = path.join(outDir, 'objects', bucket);
  fs.mkdirSync(bucketOut, { recursive: true });
  const files = walkFiles(sourceDir);
  const objects = [];

  for (const file of files) {
    if (!isSafeRelativePath(file.rel)) {
      throw new Error(`Unsafe path rejected: ${file.rel}`);
    }
    const dest = resolveWithin(bucketOut, file.rel);
    copyFileAtomic(file.full, dest);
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
  writeFileAtomic(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`OK: exported ${objects.length} object(s) from bucket '${bucket}' -> ${manifestPath}`);
}

async function main() {
  const args = parseArgs(process.argv);
  if (typeof args['out-dir'] !== 'string') {
    console.error(
      'Usage: backup-supabase-storage.mjs --out-dir <dir> [--bucket <name>] ' +
      '[--source-dir <dir> | --mode remote (--project-ref <ref> | --supabase-url <url>)]',
    );
    process.exit(1);
  }

  if (args.bucket !== undefined && (typeof args.bucket !== 'string' || !isSafeBucketName(args.bucket))) {
    console.error(`ERROR: unsafe bucket name rejected: ${args.bucket}`);
    process.exit(1);
  }

  if (args['source-dir'] === true) {
    console.error('ERROR: --source-dir requires a directory path');
    process.exit(1);
  }

  if (typeof args['source-dir'] === 'string') {
    if (args.mode === 'remote') {
      console.error('ERROR: --source-dir cannot be combined with --mode remote');
      process.exit(1);
    }
    if (typeof args.bucket !== 'string') {
      console.error('ERROR: --bucket is required in local --source-dir mode');
      process.exit(1);
    }
    backupFromLocalDir(args['source-dir'], args['out-dir'], args.bucket);
    return;
  }

  if (args.mode !== undefined && args.mode !== 'remote') {
    console.error(`ERROR: unsupported --mode '${args.mode}' (expected 'remote' or use --source-dir)`);
    process.exit(1);
  }

  const pageSize = parsePositiveInt(args['page-size'], DEFAULT_PAGE_SIZE, 1000, '--page-size');
  const maxRetries = parsePositiveInt(args['max-retries'], DEFAULT_MAX_RETRIES, 10, '--max-retries');
  const timeoutMs = parsePositiveInt(args['timeout-ms'], DEFAULT_TIMEOUT_MS, 300_000, '--timeout-ms');
  const target = resolveRemoteTarget(args);

  const buckets = typeof args.bucket === 'string'
    ? [args.bucket]
    : await listRemoteBuckets({
        apiOrigin: target.apiOrigin,
        apiKey: target.apiKey,
        bearerToken: target.bearerToken,
        maxRetries,
        timeoutMs,
      });

  if (buckets.length === 0) {
    console.log(`OK: no buckets found for project '${target.ref}'`);
    return;
  }

  let failedBuckets = 0;
  for (const bucket of buckets) {
    try {
      await backupBucketFromRemote({
        target,
        bucket,
        outDir: args['out-dir'],
        pageSize,
        maxRetries,
        timeoutMs,
      });
    } catch (err) {
      failedBuckets += 1;
      console.error(`ERROR: ${err.message}`);
    }
  }

  if (failedBuckets > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
