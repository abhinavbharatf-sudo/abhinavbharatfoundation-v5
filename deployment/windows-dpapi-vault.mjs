#!/usr/bin/env node
/**
 * windows-dpapi-vault.mjs — Zero-cost Windows DPAPI (CurrentUser) encryption-key vault adapter.
 *
 * Security invariants:
 *   - Uses Windows-native System.Security.Cryptography.ProtectedData (DataProtectionScope::CurrentUser).
 *   - Never prints, logs, or passes raw key material on CLI argv.
 *   - Never stores plaintext keys on disk, in Git, in .env, or inside the backup root.
 *   - Never overwrites an existing vault key.
 *   - Never auto-initializes a key or falls back to a default key.
 *   - Validates decoded key length === 32 bytes (AES-256).
 *   - Fails closed if DPAPI is unavailable or vault access fails.
 *
 * CLI (owner-executed, zero secret stdout):
 *   node deployment/windows-dpapi-vault.mjs status [--vault-path <path>]
 *   node deployment/windows-dpapi-vault.mjs init   [--vault-path <path>]   (explicit owner initialization ONLY)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const KEY_BYTES = 32;
const DEFAULT_BACKUP_ROOT = 'E:\\ABF_V5_DR_BACKUPS';

export function getDefaultVaultPath() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return path.join(localAppData, 'ABF-V5-DR', 'backup-key.dpapi');
}

export function isPathInside(parentDir, targetPath) {
  const rel = path.relative(path.resolve(parentDir), path.resolve(targetPath));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function assertSafeVaultPath(vaultPath, backupRoot = DEFAULT_BACKUP_ROOT) {
  if (!vaultPath || typeof vaultPath !== 'string') {
    throw new Error('INVALID_VAULT_PATH');
  }
  const resolved = path.resolve(vaultPath);
  if (isPathInside(backupRoot, resolved)) {
    throw new Error('VAULT_PATH_MUST_NOT_RESIDE_INSIDE_BACKUP_ROOT');
  }
  const repoDir = path.resolve(import.meta.dirname, '..');
  if (isPathInside(repoDir, resolved)) {
    throw new Error('VAULT_PATH_MUST_NOT_RESIDE_INSIDE_REPO');
  }
  return resolved;
}

function runPowerShellStdin(script, stdinPayload = '') {
  if (process.platform !== 'win32') {
    throw new Error('WINDOWS_DPAPI_UNAVAILABLE_NON_WINDOWS');
  }
  const res = spawnSync(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    {
      input: stdinPayload,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    }
  );
  if (res.status !== 0) {
    throw new Error('DPAPI_OPERATION_FAILED');
  }
  return (res.stdout || '').trim();
}

export function protectWithDpapi(keyBase64) {
  if (typeof keyBase64 !== 'string' || Buffer.from(keyBase64, 'base64').length !== KEY_BYTES) {
    throw new Error('INVALID_AES_256_KEY_LENGTH');
  }
  // Key is fed strictly via stdin (never CLI argv or stdout)
  const script = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Security',
    '$b64 = [Console]::In.ReadToEnd().Trim()',
    '$bytes = [Convert]::FromBase64String($b64)',
    'if ($bytes.Length -ne 32) { throw "KEY_LEN" }',
    '$enc = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    '[Array]::Clear($bytes, 0, $bytes.Length)',
    '[Console]::Out.Write([Convert]::ToBase64String($enc))',
  ].join('; ');
  return runPowerShellStdin(script, keyBase64);
}

export function unprotectWithDpapi(blobBase64) {
  if (typeof blobBase64 !== 'string' || blobBase64.trim().length < 16) {
    throw new Error('INVALID_DPAPI_BLOB');
  }
  const script = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Security',
    '$b64 = [Console]::In.ReadToEnd().Trim()',
    '$enc = [Convert]::FromBase64String($b64)',
    '$dec = [System.Security.Cryptography.ProtectedData]::Unprotect($enc, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
    'if ($dec.Length -ne 32) { throw "KEY_LEN" }',
    '$out = [Convert]::ToBase64String($dec)',
    '[Array]::Clear($dec, 0, $dec.Length)',
    '[Console]::Out.Write($out)',
  ].join('; ');
  const keyB64 = runPowerShellStdin(script, blobBase64.trim());
  const buf = Buffer.from(keyB64, 'base64');
  if (buf.length !== KEY_BYTES) {
    throw new Error('DECRYPTED_KEY_LENGTH_INVALID');
  }
  return keyB64;
}

export function getVaultStatus(vaultPath = getDefaultVaultPath(), backupRoot = DEFAULT_BACKUP_ROOT) {
  let safePath;
  try {
    safePath = assertSafeVaultPath(vaultPath, backupRoot);
  } catch (err) {
    return {
      supported: process.platform === 'win32',
      initialized: false,
      vault_path: null,
      safe_location: false,
      error: err.message,
    };
  }
  const exists = fs.existsSync(safePath);
  let isSymlink = false;
  let sizeBytes = 0;
  if (exists) {
    const lst = fs.lstatSync(safePath);
    isSymlink = lst.isSymbolicLink();
    sizeBytes = lst.size;
  }
  return {
    supported: process.platform === 'win32',
    initialized: exists && !isSymlink && sizeBytes > 0,
    vault_path: safePath,
    safe_location: true,
    is_symlink: isSymlink,
    size_bytes: sizeBytes,
  };
}

export function initializeVaultKey({
  vaultPath = getDefaultVaultPath(),
  backupRoot = DEFAULT_BACKUP_ROOT,
  keyBase64 = null,
} = {}) {
  const safePath = assertSafeVaultPath(vaultPath, backupRoot);
  if (fs.existsSync(safePath)) {
    throw new Error('VAULT_KEY_ALREADY_EXISTS_REFUSING_OVERWRITE');
  }
  const candidate = keyBase64 || crypto.randomBytes(KEY_BYTES).toString('base64');
  if (Buffer.from(candidate, 'base64').length !== KEY_BYTES) {
    throw new Error('INVALID_AES_256_KEY_LENGTH');
  }
  const protectedBlob = protectWithDpapi(candidate);
  fs.mkdirSync(path.dirname(safePath), { recursive: true });
  const partial = `${safePath}.partial`;
  const fd = fs.openSync(partial, 'wx', 0o600);
  try {
    fs.writeFileSync(fd, `${protectedBlob}\n`, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(partial, safePath);
  return {
    status: 'INITIALIZED',
    vault_path: safePath,
    algorithm: 'DPAPI-CurrentUser',
    key_bytes: KEY_BYTES,
    key_displayed: false,
  };
}

export function loadVaultKey({
  vaultPath = getDefaultVaultPath(),
  backupRoot = DEFAULT_BACKUP_ROOT,
} = {}) {
  const safePath = assertSafeVaultPath(vaultPath, backupRoot);
  if (!fs.existsSync(safePath)) {
    throw new Error('VAULT_KEY_NOT_INITIALIZED');
  }
  if (fs.lstatSync(safePath).isSymbolicLink()) {
    throw new Error('VAULT_SYMLINK_REFUSED');
  }
  const blob = fs.readFileSync(safePath, 'utf8').trim();
  return unprotectWithDpapi(blob);
}

function parseArgs(argv) {
  const args = { cmd: argv[2] || 'status' };
  for (let i = 3; i < argv.length; i += 1) {
    if (argv[i] === '--vault-path' && argv[i + 1]) {
      args.vaultPath = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--backup-root' && argv[i + 1]) {
      args.backupRoot = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

if (process.argv[1]?.endsWith('windows-dpapi-vault.mjs')) {
  try {
    const args = parseArgs(process.argv);
    if (args.cmd === 'status') {
      const st = getVaultStatus(args.vaultPath, args.backupRoot);
      console.log(JSON.stringify(st, null, 2));
      process.exit(st.initialized ? 0 : 2);
    }
    if (args.cmd === 'init') {
      const res = initializeVaultKey({ vaultPath: args.vaultPath, backupRoot: args.backupRoot });
      console.log(JSON.stringify(res, null, 2));
      process.exit(0);
    }
    throw new Error(`UNKNOWN_COMMAND: ${args.cmd}`);
  } catch (err) {
    console.error(JSON.stringify({ status: 'ERROR', message: err.message }));
    process.exit(1);
  }
}
