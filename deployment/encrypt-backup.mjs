#!/usr/bin/env node
/**
 * encrypt-backup.mjs — Streaming authenticated AES-256-GCM backup encryption/decryption.
 *
 * Usage:
 *   node deployment/encrypt-backup.mjs encrypt --input <file> --output <file.enc> [--key-file <path>] [--key-id <id>] [--allow-same-dir]
 *   node deployment/encrypt-backup.mjs decrypt --input <file.enc> --output <file> [--key-file <path>] [--allow-same-dir]
 *
 * Key input (NEVER accepted via CLI argv):
 *   - BACKUP_ENCRYPTION_KEY environment variable (32-byte key as 64-char hex or base64)
 *   - OR --key-file <path> pointing to a non-symlink regular file containing the key
 *
 * Binary format (v1, header authenticated via GCM AAD):
 *   [0..7]             8 bytes  Magic "ABFBKENC"
 *   [8]                1 byte   Version (0x01)
 *   [9]                1 byte   Algorithm ID (0x01 = aes-256-gcm)
 *   [10..11]           2 bytes  Reserved (0x0000)
 *   [12..15]           4 bytes  keyId length (uint32BE, 0..128)
 *   [16..27]          12 bytes  Random IV
 *   [28..28+keyIdLen)  N bytes  UTF-8 keyId (optional)
 *   [...]              M bytes  Ciphertext (streaming 1 MiB chunks)
 *   [EOF-16..EOF)     16 bytes  GCM auth tag
 *
 * Companion files created on encrypt:
 *   - <output>.sha256     GNU sha256sum format for the encrypted file
 *   - <output>.meta.json  Algorithm, version, key_id, IV hex, sizes, SHA-256 (NO key material)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAGIC = Buffer.from('ABFBKENC', 'ascii');
const FORMAT_VERSION = 0x01;
const ALG_ID_AES_256_GCM = 0x01;
const ALG_NAME = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const FIXED_HEADER_BYTES = MAGIC.length + 1 + 1 + 2 + 4 + IV_BYTES; // 28 bytes
const MAX_KEY_ID_BYTES = 128;
const MAX_KEY_FILE_BYTES = 4096;
const CHUNK_BYTES = 1024 * 1024; // 1 MiB
const HEX_KEY_RE = /^[0-9a-fA-F]{64}$/;
const SAFE_KEY_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const FORBIDDEN_KEY_FLAGS = new Set([
  'key',
  'secret',
  'password',
  'passphrase',
  'encryption-key',
  'backup-encryption-key',
  'raw-key',
]);

function printUsage() {
  process.stderr.write(
    [
      'Usage:',
      '  node deployment/encrypt-backup.mjs encrypt --input <file> --output <file.enc> [--key-file <path>] [--key-id <id>] [--allow-same-dir]',
      '  node deployment/encrypt-backup.mjs decrypt --input <file.enc> --output <file> [--key-file <path>] [--allow-same-dir]',
      '',
      'Provide a 32-byte key (64-char hex or base64) via BACKUP_ENCRYPTION_KEY env var or --key-file <path>.',
      'Raw keys on CLI arguments are strictly rejected.',
      '',
    ].join('\n'),
  );
}

function parseCli(argv) {
  const command = argv[2];
  if (!command || command === '--help' || command === '-h') {
    return { command: 'help', args: {} };
  }
  if (command !== 'encrypt' && command !== 'decrypt') {
    throw new Error(`Unknown command "${command}". Expected "encrypt" or "decrypt".`);
  }

  const args = {};
  for (let i = 3; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith('--')) {
      throw new Error(`Unexpected positional argument: ${token}`);
    }
    const eqIdx = token.indexOf('=');
    const key = eqIdx === -1 ? token.slice(2) : token.slice(2, eqIdx);

    if (FORBIDDEN_KEY_FLAGS.has(key.toLowerCase())) {
      throw new Error(
        `Refusing --${key} on CLI argv. Use BACKUP_ENCRYPTION_KEY env var or --key-file <path> instead.`,
      );
    }

    if (eqIdx !== -1) {
      args[key] = token.slice(eqIdx + 1);
      continue;
    }

    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }

  return { command, args };
}

function getRequiredString(args, key) {
  const val = args[key];
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`Flag --${key} is required and must be a non-empty path.`);
  }
  return val;
}

function getOptionalString(args, key) {
  const val = args[key];
  if (val === undefined) return '';
  if (typeof val !== 'string' || val.trim() === '') {
    throw new Error(`Flag --${key} requires a non-empty value.`);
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
    throw new Error(`${label} does not exist: ${filePath}`);
  }
  const stat = fs.lstatSync(filePath);
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing symlink for ${label}: ${filePath}`);
  }
  if (!stat.isFile()) {
    throw new Error(`${label} must be a regular file: ${filePath}`);
  }
  return stat;
}

function assertParentDirNoFollow(filePath, label) {
  const parentDir = path.dirname(path.resolve(filePath));
  if (!existsNoFollow(parentDir)) {
    throw new Error(`Parent directory for ${label} does not exist: ${parentDir}`);
  }
  const stat = fs.lstatSync(parentDir);
  if (stat.isSymbolicLink()) {
    throw new Error(`Refusing symlink parent directory for ${label}: ${parentDir}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Parent path for ${label} is not a directory: ${parentDir}`);
  }
  return fs.realpathSync(parentDir);
}

function assertAbsentNoFollow(filePath, label) {
  if (existsNoFollow(filePath)) {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink()) {
      throw new Error(`Refusing symlink target for ${label}: ${filePath}`);
    }
    throw new Error(`Refusing to overwrite existing ${label}: ${filePath}`);
  }
}

function normalizePathForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function sameResolvedPath(a, b) {
  return normalizePathForCompare(a) === normalizePathForCompare(b);
}

function decodeStrictKey(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Encryption key is empty.');
  }

  if (HEX_KEY_RE.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'hex');
    if (buf.length !== KEY_BYTES) {
      buf.fill(0);
      throw new Error(`Encryption key must decode to exactly ${KEY_BYTES} bytes.`);
    }
    return buf;
  }

  // Standard or URL-safe base64 strict validation
  const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized) || normalized.length % 4 === 1) {
    throw new Error(
      `Invalid encryption key encoding. Provide a ${KEY_BYTES}-byte key as 64-char hex or base64.`,
    );
  }
  const buf = Buffer.from(normalized, 'base64');
  if (buf.length !== KEY_BYTES) {
    buf.fill(0);
    throw new Error(
      `Invalid encryption key length (${buf.length} bytes). Expected exactly ${KEY_BYTES} bytes (AES-256).`,
    );
  }
  const reencodedNoPad = buf.toString('base64').replace(/=+$/, '');
  const inputNoPad = normalized.replace(/=+$/, '');
  if (reencodedNoPad !== inputNoPad) {
    buf.fill(0);
    throw new Error('Invalid base64 padding/characters in encryption key.');
  }
  return buf;
}

function loadEncryptionKey({ keyFilePath, inputPath, outputPath, allowSameDir }) {
  if (keyFilePath) {
    const stat = assertRegularFileNoFollow(keyFilePath, 'key file');
    if (stat.size > MAX_KEY_FILE_BYTES) {
      throw new Error(`Key file exceeds maximum expected size (${MAX_KEY_FILE_BYTES} bytes).`);
    }
    const realKeyFile = fs.realpathSync(keyFilePath);
    const realInput = fs.realpathSync(inputPath);
    const outputParentReal = fs.realpathSync(path.dirname(path.resolve(outputPath)));
    const resolvedOutput = path.join(outputParentReal, path.basename(outputPath));

    if (sameResolvedPath(realKeyFile, realInput) || sameResolvedPath(realKeyFile, resolvedOutput)) {
      throw new Error('Refusing --key-file that matches --input or --output.');
    }

    const realKeyDir = path.dirname(realKeyFile);
    if (sameResolvedPath(realKeyDir, outputParentReal)) {
      if (!allowSameDir) {
        throw new Error(
          'Refusing --key-file in the same directory as --output. Store keys separately (use --allow-same-dir only for isolated tests).',
        );
      }
      process.stderr.write(
        'WARNING: --key-file is in the same directory as --output (--allow-same-dir set). Never do this in production.\n',
      );
    }

    const raw = fs.readFileSync(realKeyFile, 'utf8');
    return { key: decodeStrictKey(raw), source: 'key-file' };
  }

  const envKey = process.env.BACKUP_ENCRYPTION_KEY;
  if (!envKey || envKey.trim() === '') {
    throw new Error(
      'Missing encryption key. Set BACKUP_ENCRYPTION_KEY env var or pass --key-file <path>.',
    );
  }
  return { key: decodeStrictKey(envKey), source: 'env' };
}

function buildHeader(iv, keyId) {
  const keyIdBuf = keyId ? Buffer.from(keyId, 'utf8') : Buffer.alloc(0);
  if (keyIdBuf.length > MAX_KEY_ID_BYTES) {
    throw new Error(`--key-id exceeds ${MAX_KEY_ID_BYTES} UTF-8 bytes.`);
  }
  const header = Buffer.alloc(FIXED_HEADER_BYTES + keyIdBuf.length);
  MAGIC.copy(header, 0);
  header.writeUInt8(FORMAT_VERSION, 8);
  header.writeUInt8(ALG_ID_AES_256_GCM, 9);
  header.writeUInt16BE(0, 10);
  header.writeUInt32BE(keyIdBuf.length, 12);
  iv.copy(header, 16);
  if (keyIdBuf.length > 0) {
    keyIdBuf.copy(header, FIXED_HEADER_BYTES);
  }
  return header;
}

function readAndValidateHeader(inFd, fileSize) {
  const minSize = FIXED_HEADER_BYTES + AUTH_TAG_BYTES;
  if (fileSize < minSize) {
    throw new Error(`Encrypted file is too small (${fileSize} bytes) to contain a valid header and auth tag.`);
  }

  const fixed = Buffer.allocUnsafe(FIXED_HEADER_BYTES);
  const fixedRead = fs.readSync(inFd, fixed, 0, FIXED_HEADER_BYTES, 0);
  if (fixedRead !== FIXED_HEADER_BYTES) {
    throw new Error('Failed to read complete encryption header.');
  }

  if (!fixed.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Invalid encrypted backup header magic.');
  }
  const version = fixed.readUInt8(8);
  if (version !== FORMAT_VERSION) {
    throw new Error(`Unsupported backup encryption format version: ${version}.`);
  }
  const algId = fixed.readUInt8(9);
  if (algId !== ALG_ID_AES_256_GCM) {
    throw new Error(`Unsupported backup encryption algorithm id: ${algId}.`);
  }
  const reserved = fixed.readUInt16BE(10);
  if (reserved !== 0) {
    throw new Error('Invalid reserved header field (possible header tampering).');
  }
  const keyIdLen = fixed.readUInt32BE(12);
  if (keyIdLen > MAX_KEY_ID_BYTES) {
    throw new Error(`Invalid keyId length in header: ${keyIdLen}.`);
  }
  const headerLen = FIXED_HEADER_BYTES + keyIdLen;
  if (fileSize < headerLen + AUTH_TAG_BYTES) {
    throw new Error('Encrypted file is truncated before auth tag.');
  }

  const iv = Buffer.from(fixed.subarray(16, 16 + IV_BYTES));
  let header = fixed;
  let keyId = null;

  if (keyIdLen > 0) {
    const keyIdBuf = Buffer.allocUnsafe(keyIdLen);
    const idRead = fs.readSync(inFd, keyIdBuf, 0, keyIdLen, FIXED_HEADER_BYTES);
    if (idRead !== keyIdLen) {
      throw new Error('Failed to read complete key_id from header.');
    }
    keyId = keyIdBuf.toString('utf8');
    header = Buffer.concat([fixed, keyIdBuf]);
  }

  const tagBuf = Buffer.allocUnsafe(AUTH_TAG_BYTES);
  const tagOffset = fileSize - AUTH_TAG_BYTES;
  const tagRead = fs.readSync(inFd, tagBuf, 0, AUTH_TAG_BYTES, tagOffset);
  if (tagRead !== AUTH_TAG_BYTES) {
    throw new Error('Failed to read complete GCM authentication tag.');
  }

  return { header, headerLen, iv, keyId, tagBuf, ciphertextEnd: tagOffset };
}

function writeFileAtomic(targetPath, content) {
  assertAbsentNoFollow(targetPath, path.basename(targetPath));
  const partialPath = `${targetPath}.partial`;
  assertAbsentNoFollow(partialPath, path.basename(partialPath));

  let fd;
  try {
    fd = fs.openSync(partialPath, 'wx', 0o600);
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    let offset = 0;
    while (offset < buf.length) {
      offset += fs.writeSync(fd, buf, offset, buf.length - offset);
    }
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(partialPath, targetPath);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close errors during cleanup
      }
    }
    safeUnlink(partialPath);
    throw err;
  }
}

function safeUnlink(targetPath) {
  try {
    if (existsNoFollow(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch {
    // ignore cleanup failures
  }
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(CHUNK_BYTES);
  const fd = fs.openSync(filePath, 'r');
  try {
    while (true) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      hash.update(n === buf.length ? buf : buf.subarray(0, n));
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

function writeAllSync(fd, buf) {
  let offset = 0;
  while (offset < buf.length) {
    offset += fs.writeSync(fd, buf, offset, buf.length - offset);
  }
}

function encryptFile({ inputPath, outputPath, key, keyId }) {
  const shaPath = `${outputPath}.sha256`;
  const metaPath = `${outputPath}.meta.json`;
  const partialPath = `${outputPath}.partial`;

  assertAbsentNoFollow(outputPath, 'output file');
  assertAbsentNoFollow(partialPath, 'partial output file');
  assertAbsentNoFollow(shaPath, 'checksum sidecar');
  assertAbsentNoFollow(metaPath, 'metadata sidecar');

  const iv = crypto.randomBytes(IV_BYTES);
  const header = buildHeader(iv, keyId);
  const cipher = crypto.createCipheriv(ALG_NAME, key, iv, { authTagLength: AUTH_TAG_BYTES });
  cipher.setAAD(header);

  const plainHash = crypto.createHash('sha256');
  const encHash = crypto.createHash('sha256');
  let plainBytes = 0;
  let encBytes = 0;

  let inFd;
  let outFd;
  let committedOutput = false;
  let committedSha = false;
  let committedMeta = false;

  try {
    inFd = fs.openSync(inputPath, 'r');
    outFd = fs.openSync(partialPath, 'wx', 0o600);

    writeAllSync(outFd, header);
    encHash.update(header);
    encBytes += header.length;

    const readBuf = Buffer.allocUnsafe(CHUNK_BYTES);
    while (true) {
      const n = fs.readSync(inFd, readBuf, 0, readBuf.length, null);
      if (n === 0) break;
      const slice = n === readBuf.length ? readBuf : readBuf.subarray(0, n);
      plainHash.update(slice);
      plainBytes += slice.length;

      const encryptedChunk = cipher.update(slice);
      if (encryptedChunk.length > 0) {
        writeAllSync(outFd, encryptedChunk);
        encHash.update(encryptedChunk);
        encBytes += encryptedChunk.length;
      }
    }

    const finalChunk = cipher.final();
    if (finalChunk.length > 0) {
      writeAllSync(outFd, finalChunk);
      encHash.update(finalChunk);
      encBytes += finalChunk.length;
    }

    const authTag = cipher.getAuthTag();
    writeAllSync(outFd, authTag);
    encHash.update(authTag);
    encBytes += authTag.length;

    fs.fsyncSync(outFd);
    fs.closeSync(outFd);
    outFd = undefined;
    fs.closeSync(inFd);
    inFd = undefined;

    const encSha256 = encHash.digest('hex');
    const plainSha256 = plainHash.digest('hex');
    const outputBaseName = path.basename(outputPath);

    fs.renameSync(partialPath, outputPath);
    committedOutput = true;

    writeFileAtomic(shaPath, `${encSha256}  ${outputBaseName}\n`);
    committedSha = true;

    const meta = {
      format_version: FORMAT_VERSION,
      algorithm: ALG_NAME,
      iv_bytes: IV_BYTES,
      auth_tag_bytes: AUTH_TAG_BYTES,
      iv_hex: iv.toString('hex'),
      key_id: keyId || null,
      encrypted_file: outputBaseName,
      encrypted_sha256: encSha256,
      encrypted_size_bytes: encBytes,
      plaintext_size_bytes: plainBytes,
      plaintext_sha256: plainSha256,
      header_authenticated: true,
      created_at: new Date().toISOString(),
    };
    writeFileAtomic(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
    committedMeta = true;

    return {
      status: 'ENCRYPTED',
      algorithm: ALG_NAME,
      format_version: FORMAT_VERSION,
      key_id: keyId || null,
      encrypted_file: outputBaseName,
      encrypted_size_bytes: encBytes,
      encrypted_sha256: encSha256,
      plaintext_size_bytes: plainBytes,
      checksum_file: path.basename(shaPath),
      metadata_file: path.basename(metaPath),
    };
  } catch (err) {
    if (inFd !== undefined) {
      try {
        fs.closeSync(inFd);
      } catch {
        // ignore
      }
    }
    if (outFd !== undefined) {
      try {
        fs.closeSync(outFd);
      } catch {
        // ignore
      }
    }
    safeUnlink(partialPath);
    if (committedMeta) safeUnlink(metaPath);
    if (committedSha) safeUnlink(shaPath);
    if (committedOutput) safeUnlink(outputPath);
    throw err;
  }
}

function decryptFile({ inputPath, outputPath, key }) {
  const partialPath = `${outputPath}.partial`;
  assertAbsentNoFollow(outputPath, 'output file');
  assertAbsentNoFollow(partialPath, 'partial output file');

  const inputStat = fs.lstatSync(inputPath);
  const shaSidecarPath = `${inputPath}.sha256`;
  let checksumVerified = false;
  if (existsNoFollow(shaSidecarPath)) {
    assertRegularFileNoFollow(shaSidecarPath, 'checksum sidecar');
    const expectedHash = parseChecksumFile(shaSidecarPath, path.basename(inputPath));
    if (!expectedHash) {
      throw new Error(`Invalid companion checksum file format: ${path.basename(shaSidecarPath)}`);
    }
    const actualHash = sha256File(inputPath);
    if (actualHash !== expectedHash) {
      throw new Error('Encrypted backup SHA-256 mismatch against companion .sha256 sidecar (possible tampering).');
    }
    checksumVerified = true;
  }

  let inFd;
  let outFd;
  try {
    inFd = fs.openSync(inputPath, 'r');
    const { header, headerLen, iv, keyId, tagBuf, ciphertextEnd } = readAndValidateHeader(
      inFd,
      inputStat.size,
    );

    const decipher = crypto.createDecipheriv(ALG_NAME, key, iv, { authTagLength: AUTH_TAG_BYTES });
    decipher.setAAD(header);
    decipher.setAuthTag(tagBuf);

    outFd = fs.openSync(partialPath, 'wx', 0o600);
    const plainHash = crypto.createHash('sha256');
    let plainBytes = 0;
    let position = headerLen;
    const readBuf = Buffer.allocUnsafe(CHUNK_BYTES);

    while (position < ciphertextEnd) {
      const toRead = Math.min(CHUNK_BYTES, ciphertextEnd - position);
      const n = fs.readSync(inFd, readBuf, 0, toRead, position);
      if (n === 0) {
        throw new Error('Unexpected EOF while reading encrypted ciphertext.');
      }
      position += n;
      const chunk = n === readBuf.length ? readBuf : readBuf.subarray(0, n);
      const decryptedChunk = decipher.update(chunk);
      if (decryptedChunk.length > 0) {
        writeAllSync(outFd, decryptedChunk);
        plainHash.update(decryptedChunk);
        plainBytes += decryptedChunk.length;
      }
    }

    // Throws if auth tag, AAD header, IV, ciphertext, or key fails authentication.
    const finalChunk = decipher.final();
    if (finalChunk.length > 0) {
      writeAllSync(outFd, finalChunk);
      plainHash.update(finalChunk);
      plainBytes += finalChunk.length;
    }

    fs.fsyncSync(outFd);
    fs.closeSync(outFd);
    outFd = undefined;
    fs.closeSync(inFd);
    inFd = undefined;

    fs.renameSync(partialPath, outputPath);

    return {
      status: 'DECRYPTED',
      algorithm: ALG_NAME,
      format_version: FORMAT_VERSION,
      key_id: keyId,
      output_file: path.basename(outputPath),
      plaintext_size_bytes: plainBytes,
      plaintext_sha256: plainHash.digest('hex'),
      sidecar_sha256_verified: checksumVerified,
    };
  } catch (err) {
    if (inFd !== undefined) {
      try {
        fs.closeSync(inFd);
      } catch {
        // ignore
      }
    }
    if (outFd !== undefined) {
      try {
        fs.closeSync(outFd);
      } catch {
        // ignore
      }
    }
    safeUnlink(partialPath);
    throw err;
  }
}

function main() {
  const { command, args } = parseCli(process.argv);
  if (command === 'help') {
    printUsage();
    process.exit(0);
  }

  const inputPath = path.resolve(getRequiredString(args, 'input'));
  const outputPath = path.resolve(getRequiredString(args, 'output'));
  const keyFilePath = getOptionalString(args, 'key-file');
  const keyId = getOptionalString(args, 'key-id');
  const allowSameDir = args['allow-same-dir'] === true;

  if (keyId && !SAFE_KEY_ID_RE.test(keyId)) {
    throw new Error('Invalid --key-id. Use 1-128 chars matching [A-Za-z0-9._:-].');
  }

  assertRegularFileNoFollow(inputPath, 'input file');
  const outputParentReal = assertParentDirNoFollow(outputPath, 'output file');
  const resolvedRealInput = fs.realpathSync(inputPath);
  const resolvedRealOutput = path.join(outputParentReal, path.basename(outputPath));

  if (sameResolvedPath(resolvedRealInput, resolvedRealOutput)) {
    throw new Error('Refusing --output matching --input.');
  }

  const { key } = loadEncryptionKey({
    keyFilePath: keyFilePath ? path.resolve(keyFilePath) : '',
    inputPath: resolvedRealInput,
    outputPath: resolvedRealOutput,
    allowSameDir,
  });

  try {
    const result =
      command === 'encrypt'
        ? encryptFile({ inputPath: resolvedRealInput, outputPath: resolvedRealOutput, key, keyId })
        : decryptFile({ inputPath: resolvedRealInput, outputPath: resolvedRealOutput, key });
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } finally {
    key.fill(0);
  }
}

try {
  main();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`${JSON.stringify({ status: 'ERROR', message })}\n`);
  process.exit(1);
}
