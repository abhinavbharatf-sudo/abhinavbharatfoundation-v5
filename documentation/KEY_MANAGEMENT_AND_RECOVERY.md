# Backup Encryption Key Management & Recovery Guide

All production and staging backup archives containing database dumps, storage objects, or sensitive operational artifacts must be encrypted before offsite upload using `deployment/encrypt-backup.mjs` (streaming authenticated **AES-256-GCM** with a fresh random 12-byte IV, authenticated binary header via AAD, and 16-byte authentication tag).

## 1. Non-Negotiable Rules
- **Never** commit encryption keys to git or place them inside backup archives.
- **Never** store an encryption key in the same remote bucket, folder, or failure domain as the encrypted backups it protects.
- **Never** pass raw keys on CLI arguments (`--key`, `--secret`, `--passphrase`, etc.). `encrypt-backup.mjs` rejects these flags.
- **Never** print, log, or screenshot keys, passphrases, or decrypted sensitive content.

## 2. Key Generation
Generate a cryptographically random 32-byte (256-bit) key:

```bash
# Option A: OpenSSL (recommended)
openssl rand -base64 32

# Option B: Node.js
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

A 64-character hexadecimal key (`openssl rand -hex 32`) is also accepted by `deployment/encrypt-backup.mjs`.

## 3. Storage Separation & Access Control
Store every active key in **at least two independent locations**, strictly separated from backup storage:
1. **GitHub Environment Secret (automation):** Store as `BACKUP_ENCRYPTION_KEY` in the protected production environment secret store (never in workflow YAML or repository variables).
2. **Primary Human Vault:** Owner-controlled password manager (separate account/tenant from backup storage).
3. **Offline Recovery Copy:** Encrypted offline USB/vault stored physically separate from the workstation and cloud provider accounts.

When using `--key-file <path>` locally:
- Store the key file outside the backup output directory (`encrypt-backup.mjs` refuses same-directory placement by default).
- Set restrictive file permissions (`chmod 600` on POSIX / owner-only ACL on Windows).
- Ensure key files are never symlinks.

## 4. Usage

```bash
# Encrypt (writes archive.dump.enc, archive.dump.enc.sha256, archive.dump.enc.meta.json)
BACKUP_ENCRYPTION_KEY="<base64-or-hex-32-byte-key>" \
  node deployment/encrypt-backup.mjs encrypt \
  --input ./backups/prod.dump \
  --output ./encrypted/prod.dump.enc \
  --key-id backup-key-2026-01

# Decrypt (verifies sidecar .sha256 if present, authenticates header + ciphertext + tag)
BACKUP_ENCRYPTION_KEY="<base64-or-hex-32-byte-key>" \
  node deployment/encrypt-backup.mjs decrypt \
  --input ./encrypted/prod.dump.enc \
  --output ./restore/prod.dump
```

Companion `.enc.meta.json` records `format_version`, `algorithm`, `iv_hex`, `key_id`, sizes, and SHA-256 checksums only — **no key material or secrets**.

## 5. Disaster Key Recovery Procedure
If the CI runner or primary workstation is lost:
1. Obtain an approved clean recovery host outside the compromised environment.
2. Retrieve the matching key version identified by `key_id` in `<backup>.enc.meta.json` from the password manager or offline encrypted vault (never from backup storage).
3. Verify the encrypted backup checksum (`<backup>.enc.sha256`) before decrypting.
4. Load the key into memory via `BACKUP_ENCRYPTION_KEY` (or a temporary restricted `--key-file` in a separate directory) and run `decrypt` into an isolated restore directory.
5. Verify the decrypted plaintext SHA-256 matches `plaintext_sha256` in `.enc.meta.json`.
6. Securely remove any temporary key file and unencrypted restore artifacts once the restore drill or recovery completes.

> If a key is permanently lost, **all backups encrypted with that key are irrecoverable** (there is no backdoor). Test offline key retrieval during periodic DR drills.

## 6. Key Rotation Procedure
Rotate keys on a scheduled cadence (e.g., annually) and **immediately** after suspected exposure or operator offboarding:
1. Generate a new 32-byte key with a new versioned identifier (e.g., `backup-key-2027-01`).
2. Store the new key in both the password manager and offline vault, then update the `BACKUP_ENCRYPTION_KEY` secret for new backups.
3. Pass `--key-id <new-id>` when encrypting subsequent backups so every `.enc.meta.json` and binary header identifies which key is required.
4. **Retain old keys in read-only vault storage** under their `key_id` until every backup encrypted under that `key_id` has expired and been pruned under retention policy (or re-encrypted with the new key).
5. **If compromised:** immediately re-encrypt retained critical backups with the new key, verify the newly encrypted copies via checksum and test decryption, revoke the compromised key from CI/runners, and record the rotation in the incident log.
