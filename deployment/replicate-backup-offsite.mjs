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
import http from 'node:http';
import https from 'node:https';

const ALLOWED_PROVIDERS = new Set(['local-mirror', 's3-compatible', 'rclone']);
const SAFE_ARCHIVE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(tar\.gz|dump)(\.enc)?$/;
const SAFE_BUCKET_NAME_RE = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const HASH_CHUNK_BYTES = 1024 * 1024; // 1 MiB
const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;
const UPLOAD_TIMEOUT_MS = 5 * 60_000;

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
  const metaPath = `${archive}.meta.json`;

  assertRegularFileNoFollow(checksumPath, 'Mandatory checksum manifest');
  const hasManifest = existsNoFollow(manifestPath);
  if (hasManifest) {
    assertRegularFileNoFollow(manifestPath, 'Backup manifest');
  }
  const hasMeta = existsNoFollow(metaPath);
  if (hasMeta) {
    assertRegularFileNoFollow(metaPath, 'Encryption metadata');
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
  const tmpMeta = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.meta.json.${nonce}.partial`));
  const tmpReceipt = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.offsite-receipt.json.${nonce}.partial`));

  const finalArchive = assertContainedPath(realDestDir, path.join(realDestDir, baseName));
  const finalChecksum = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.sha256`));
  const finalManifest = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.manifest.json`));
  const finalMeta = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.meta.json`));
  const finalReceipt = assertContainedPath(realDestDir, path.join(realDestDir, `${baseName}.offsite-receipt.json`));

  const tempFiles = [tmpArchive, tmpChecksum, tmpManifest, tmpMeta, tmpReceipt];
  const committedFiles = [];

  acquireLock(lockPath);
  try {
    for (const target of [finalArchive, finalChecksum, finalManifest, finalMeta, finalReceipt]) {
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
    if (hasMeta) {
      copyFileExclusiveChunked(metaPath, tmpMeta, 0o600);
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
    if (hasMeta) {
      commitNoOverwrite(tmpMeta, finalMeta);
      committedFiles.push(finalMeta);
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

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986(segment) {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function sanitizePrefix(rawPrefix) {
  if (!rawPrefix) return '';
  const trimmed = rawPrefix.trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed) return '';
  const segments = trimmed.split('/');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes('\0') || seg.includes('\\')) {
      throw new Error(`Invalid OFFSITE_PREFIX segment: ${seg}`);
    }
  }
  return segments.join('/');
}

function validateBucketName(bucket) {
  if (!bucket || bucket.includes('..') || !SAFE_BUCKET_NAME_RE.test(bucket)) {
    throw new Error(`Invalid OFFSITE_BUCKET name: ${bucket}`);
  }
  return bucket;
}

function validateEndpointUrl(rawEndpoint) {
  let parsed;
  try {
    parsed = new URL(rawEndpoint);
  } catch {
    throw new Error('Invalid OFFSITE_ENDPOINT URL');
  }
  if (parsed.username || parsed.password) {
    throw new Error('OFFSITE_ENDPOINT must not contain embedded credentials');
  }
  if (parsed.search || parsed.hash) {
    throw new Error('OFFSITE_ENDPOINT must not contain query parameters or fragments');
  }
  if (parsed.protocol === 'https:') {
    return parsed;
  }
  if (parsed.protocol === 'http:') {
    const allowInsecure = process.env.OFFSITE_ALLOW_INSECURE_TEST === '1';
    if (!allowInsecure || !LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
      throw new Error('OFFSITE_ENDPOINT must use https:// (plaintext http:// is refused except with OFFSITE_ALLOW_INSECURE_TEST=1 on loopback)');
    }
    return parsed;
  }
  throw new Error(`Unsupported OFFSITE_ENDPOINT protocol: ${parsed.protocol}`);
}

function buildCanonicalUri(endpointUrl, bucket, objectKey) {
  const baseSegments = endpointUrl.pathname.split('/').filter(Boolean);
  const keySegments = objectKey.split('/').filter(Boolean);
  const allSegments = [...baseSegments, bucket, ...keySegments];
  return `/${allSegments.map(encodeRfc3986).join('/')}`;
}

function formatAmzDate(date = new Date()) {
  const iso = date.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  const amzDate = iso.replace(/[:-]|\.\d{3}/g, '');
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function signS3Request({ method, endpointUrl, bucket, objectKey, region, accessKeyId, secretAccessKey, headers, payloadHash }) {
  const { amzDate, dateStamp } = formatAmzDate();
  const canonicalUri = buildCanonicalUri(endpointUrl, bucket, objectKey);
  const canonicalQueryString = '';

  const lowerHeaders = new Map();
  lowerHeaders.set('host', endpointUrl.host);
  lowerHeaders.set('x-amz-date', amzDate);
  lowerHeaders.set('x-amz-content-sha256', payloadHash);
  for (const [k, v] of Object.entries(headers || {})) {
    lowerHeaders.set(k.toLowerCase(), String(v).trim().replace(/\s+/g, ' '));
  }

  const sortedNames = [...lowerHeaders.keys()].sort();
  const canonicalHeaders = sortedNames.map((n) => `${n}:${lowerHeaders.get(n)}\n`).join('');
  const signedHeaders = sortedNames.join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const service = 's3';
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const outHeaders = {};
  for (const [k, v] of lowerHeaders.entries()) {
    outHeaders[k] = v;
  }
  outHeaders.authorization = authorization;

  return { canonicalUri, outHeaders };
}

function sendSignedRequest({ method, endpointUrl, bucket, objectKey, region, accessKeyId, secretAccessKey, headers, payloadHash, bodyBuffer, bodyFilePath, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const { canonicalUri, outHeaders } = signS3Request({
      method,
      endpointUrl,
      bucket,
      objectKey,
      region,
      accessKeyId,
      secretAccessKey,
      headers,
      payloadHash,
    });

    const transport = endpointUrl.protocol === 'https:' ? https : http;
    const req = transport.request(
      {
        protocol: endpointUrl.protocol,
        hostname: endpointUrl.hostname,
        port: endpointUrl.port || (endpointUrl.protocol === 'https:' ? 443 : 80),
        method,
        path: canonicalUri,
        headers: outHeaders,
        timeout: timeoutMs || DEFAULT_REQUEST_TIMEOUT_MS,
      },
      (res) => {
        res.resume();
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 0,
            headers: res.headers,
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`S3 ${method} request timed out for object ${path.basename(objectKey)}`));
    });
    req.on('error', (err) => {
      reject(new Error(`S3 ${method} request failed for object ${path.basename(objectKey)}: ${err.message}`));
    });

    if (bodyFilePath) {
      const stream = fs.createReadStream(bodyFilePath);
      stream.on('error', (err) => {
        req.destroy(err);
      });
      stream.pipe(req);
    } else if (bodyBuffer) {
      req.end(bodyBuffer);
    } else {
      req.end();
    }
  });
}

async function replicateS3Compatible({ archive, dryRun }) {
  const required = ['OFFSITE_BUCKET', 'OFFSITE_ENDPOINT', 'OFFSITE_ACCESS_KEY_ID', 'OFFSITE_SECRET_ACCESS_KEY'];
  const missing = required.filter((k) => !(process.env[k] || '').trim());
  if (missing.length > 0) {
    throw new Error(`Remote provider 's3-compatible' missing required env vars: ${missing.join(', ')}`);
  }

  const bucket = validateBucketName(process.env.OFFSITE_BUCKET.trim());
  const endpointUrl = validateEndpointUrl(process.env.OFFSITE_ENDPOINT.trim());
  const accessKeyId = process.env.OFFSITE_ACCESS_KEY_ID.trim();
  const secretAccessKey = process.env.OFFSITE_SECRET_ACCESS_KEY.trim();
  const region = (process.env.OFFSITE_REGION || '').trim() || 'auto';
  const prefix = sanitizePrefix(process.env.OFFSITE_PREFIX || '');

  const archiveStat = assertRegularFileNoFollow(archive, 'Backup archive');
  if (archiveStat.size === 0) {
    throw new Error(`Backup archive is empty (0 bytes): ${path.basename(archive)}`);
  }

  const baseName = path.basename(archive);
  assertSafeArchiveName(baseName);

  const checksumPath = `${archive}.sha256`;
  const manifestPath = `${archive}.manifest.json`;
  const metaPath = `${archive}.meta.json`;

  assertRegularFileNoFollow(checksumPath, 'Mandatory checksum manifest');
  const hasManifest = existsNoFollow(manifestPath);
  if (hasManifest) {
    assertRegularFileNoFollow(manifestPath, 'Backup manifest');
  }
  const hasMeta = existsNoFollow(metaPath);
  if (hasMeta) {
    assertRegularFileNoFollow(metaPath, 'Encryption metadata');
  }

  const expectedHash = parseChecksumFile(checksumPath, baseName);
  const preHash = sha256File(archive);
  if (preHash !== expectedHash) {
    throw new Error(`Pre-replication SHA-256 mismatch for ${baseName} (archive tampered or corrupt)`);
  }

  const objectKeyFor = (name) => (prefix ? `${prefix}/${name}` : name);

  if (dryRun) {
    console.log(JSON.stringify({
      action: 'DRY_RUN_REPLICATE',
      adapter: 's3-compatible',
      bucket,
      prefix: prefix || null,
      region,
      archive: baseName,
      sha256: preHash,
      size_bytes: archiveStat.size,
      status: 'VERIFIED',
    }));
    return;
  }

  const checksumBuf = fs.readFileSync(checksumPath);
  const checksumHash = sha256Hex(checksumBuf);
  const manifestBuf = hasManifest ? fs.readFileSync(manifestPath) : null;
  const manifestHash = manifestBuf ? sha256Hex(manifestBuf) : null;
  const metaBuf = hasMeta ? fs.readFileSync(metaPath) : null;
  const metaHash = metaBuf ? sha256Hex(metaBuf) : null;

  const receiptObj = {
    archive: baseName,
    sha256: preHash,
    size_bytes: archiveStat.size,
    replicated_at_utc: new Date().toISOString(),
    adapter: 's3-compatible',
    bucket,
    prefix: prefix || null,
    verified: true,
  };
  const receiptBuf = Buffer.from(JSON.stringify(receiptObj, null, 2), 'utf8');
  const receiptHash = sha256Hex(receiptBuf);

  const artifacts = [
    {
      name: baseName,
      key: objectKeyFor(baseName),
      size: archiveStat.size,
      sha256: preHash,
      contentType: 'application/octet-stream',
      bodyFilePath: archive,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    },
    {
      name: `${baseName}.sha256`,
      key: objectKeyFor(`${baseName}.sha256`),
      size: checksumBuf.length,
      sha256: checksumHash,
      contentType: 'text/plain; charset=utf-8',
      bodyBuffer: checksumBuf,
      timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    },
  ];
  if (hasManifest && manifestBuf && manifestHash) {
    artifacts.push({
      name: `${baseName}.manifest.json`,
      key: objectKeyFor(`${baseName}.manifest.json`),
      size: manifestBuf.length,
      sha256: manifestHash,
      contentType: 'application/json; charset=utf-8',
      bodyBuffer: manifestBuf,
      timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    });
  }
  if (hasMeta && metaBuf && metaHash) {
    artifacts.push({
      name: `${baseName}.meta.json`,
      key: objectKeyFor(`${baseName}.meta.json`),
      size: metaBuf.length,
      sha256: metaHash,
      contentType: 'application/json; charset=utf-8',
      bodyBuffer: metaBuf,
      timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
    });
  }
  artifacts.push({
    name: `${baseName}.offsite-receipt.json`,
    key: objectKeyFor(`${baseName}.offsite-receipt.json`),
    size: receiptBuf.length,
    sha256: receiptHash,
    contentType: 'application/json; charset=utf-8',
    bodyBuffer: receiptBuf,
    timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  });

  const authCtx = { endpointUrl, bucket, region, accessKeyId, secretAccessKey };

  // 1. Refuse overwrite: HEAD-check every target key before uploading anything.
  for (const item of artifacts) {
    const headRes = await sendSignedRequest({
      ...authCtx,
      method: 'HEAD',
      objectKey: item.key,
      payloadHash: EMPTY_SHA256,
    });
    if (headRes.statusCode === 200 || headRes.statusCode === 204 || headRes.statusCode === 304) {
      throw new Error(`Refusing to overwrite existing offsite backup artifact: ${item.name}`);
    }
    if (headRes.statusCode !== 404) {
      throw new Error(`HEAD preflight failed for ${item.name} with HTTP ${headRes.statusCode}`);
    }
  }

  // 2. Upload each artifact with exact SHA-256 and Content-Length.
  for (const item of artifacts) {
    const putRes = await sendSignedRequest({
      ...authCtx,
      method: 'PUT',
      objectKey: item.key,
      payloadHash: item.sha256,
      headers: {
        'content-type': item.contentType,
        'content-length': String(item.size),
      },
      bodyFilePath: item.bodyFilePath,
      bodyBuffer: item.bodyBuffer,
      timeoutMs: item.timeoutMs,
    });
    if (putRes.statusCode !== 200 && putRes.statusCode !== 201 && putRes.statusCode !== 204) {
      throw new Error(`PUT upload failed for ${item.name} with HTTP ${putRes.statusCode}`);
    }
  }

  // 3. Post-upload HEAD verification (status 200 + Content-Length match).
  let archiveEtag = null;
  for (const item of artifacts) {
    const verifyRes = await sendSignedRequest({
      ...authCtx,
      method: 'HEAD',
      objectKey: item.key,
      payloadHash: EMPTY_SHA256,
    });
    if (verifyRes.statusCode !== 200) {
      throw new Error(`Post-upload HEAD verification failed for ${item.name} with HTTP ${verifyRes.statusCode}`);
    }
    const remoteLengthHeader = verifyRes.headers['content-length'];
    if (remoteLengthHeader !== undefined && Number(remoteLengthHeader) !== item.size) {
      throw new Error(`Post-upload Content-Length mismatch for ${item.name} (expected ${item.size}, got ${remoteLengthHeader})`);
    }
    if (item.name === baseName && typeof verifyRes.headers.etag === 'string') {
      archiveEtag = verifyRes.headers.etag.replace(/^"|"$/g, '');
    }
  }

  console.log(JSON.stringify({
    action: 'REPLICATED',
    ...receiptObj,
    etag: archiveEtag,
    objects_uploaded: artifacts.map((a) => a.name),
  }));
}

const args = parseArgs(process.argv);
const provider = getStringArg(args, 'provider') || (process.env.OFFSITE_PROVIDER || '').trim();
const archive = getStringArg(args, 'archive');
const destDir = getStringArg(args, 'dest-dir') || (process.env.OFFSITE_LOCAL_DIR || '').trim();
const dryRun = Boolean(args['dry-run']);

async function main() {
  if (!archive || !provider) {
    throw new Error('Usage: replicate-backup-offsite.mjs --archive <file> --provider <local-mirror|s3-compatible|rclone> [--dest-dir <dir>] [--dry-run]');
  }
  if (!ALLOWED_PROVIDERS.has(provider)) {
    throw new Error(`Unsupported offsite provider '${provider}' (allowed: local-mirror, s3-compatible, rclone)`);
  }
  if (provider === 'local-mirror') {
    if (!destDir) throw new Error('--dest-dir (or OFFSITE_LOCAL_DIR) required for local-mirror adapter');
    replicateLocalMirror({ archive, destDir, dryRun });
  } else if (provider === 's3-compatible') {
    await replicateS3Compatible({ archive, dryRun });
  } else {
    // Provider-neutral remote adapter boundary (credentials via env only; never logged)
    const required = ['OFFSITE_BUCKET', 'OFFSITE_ENDPOINT', 'OFFSITE_ACCESS_KEY_ID', 'OFFSITE_SECRET_ACCESS_KEY'];
    const missing = required.filter((k) => !(process.env[k] || '').trim());
    if (missing.length > 0) {
      throw new Error(`Remote provider '${provider}' missing required env vars: ${missing.join(', ')}`);
    }
    throw new Error(`Remote adapter '${provider}' execution is gated pending owner-approved encrypted offsite destination`);
  }
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
