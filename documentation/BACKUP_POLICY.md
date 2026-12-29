# Backup Policy (ABF V5)

## 1. HostingRaja Website Files
- **Pre-Deploy Mandatory Backup:** Every real deployment creates a timestamped backup under `/home/abhinavb/backups/<main|careers>-backup-<YYYYMMDD-HHMMSS>-<short-sha>.tar.gz` plus `.sha256` before modifying the docroot.
- **Verification:** `tar -tzf` readability check + `sha256sum` recorded immediately after creation.
- **Retention & Space:** Keep the last 10 timestamped backups per domain plus permanent pre-baseline archives. Abort backup/deploy if free disk drops below 5 GB.
- **Off-Site Mirror (P1 Prerequisite):** Periodically mirror `/home/abhinavb/backups/` off-site so backups survive cPanel/account compromise.
- **Protected Historical Archives:** Never overwrite or delete `main-backup-pre-deployment-20261227-174020.tar.gz`, `careers-backup-pre-deployment-20261227-174020.tar.gz`, `main-backup-pre-p2p3-20261228-121011.tar.gz`, or `careers-backup-pre-p2p3-20261228-121011.tar.gz`.

## 2. Supabase PostgreSQL Database (`backup-supabase-db.sh` / `restore-supabase-db.sh`)
- **Production ref:** `ehqpudikkkedgmsvycks` · **Staging ref:** `vlpschmvotaunsxcunnn`
- Uses `pg_dump --format=custom --no-owner --no-acl` with strict project-ref guard, `pg_restore --list` TOC check, `.sha256`, and JSON manifest (`storage_included: false`).
- **Restore rule:** Always test restores in an isolated database first. `restore-supabase-db.sh` refuses Production `ehqpudikkkedgmsvycks` unless `ALLOW_PRODUCTION_RESTORE=YES_I_APPROVE_PROD_RESTORE` is explicitly set.

## 3. Supabase Storage (`backup-supabase-storage.mjs` / `restore-supabase-storage.mjs`)
- Independent export/manifest for `candidate-docs` (since `pg_dump` excludes Storage object bytes).
- Verifies SHA-256 of **every** object before restoring into an isolated target directory; rejects corrupted/tampered files atomically.
