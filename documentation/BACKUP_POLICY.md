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

## 4. Offsite Backup Replication (`deployment/replicate-backup-offsite.mjs`)
- **Provider-Neutral Interface:** Supports `--provider local-mirror` (verified synthetic/local mirror adapter) and gated remote adapter boundaries (`s3-compatible` / `rclone`) configured exclusively via environment variables (`OFFSITE_BUCKET`, `OFFSITE_ENDPOINT`, `OFFSITE_ACCESS_KEY_ID`, `OFFSITE_SECRET_ACCESS_KEY`). Never hardcodes cloud credentials or logs secrets/private URLs.
- **Integrity & Atomicity:** Verifies SHA-256 before and after replication, writes to `.partial` before atomic rename, refuses to overwrite existing offsite archives, and replicates the archive together with `.sha256`, optional `.manifest.json`, and an `.offsite-receipt.json` verification receipt.
- **Fail-Closed:** Aborts with exit code 1 if the destination is unavailable, the checksum manifest is missing/invalid, or SHA-256 verification fails.
- **Prerequisites for Live Remote Replication:** Owner must provision an encrypted-at-rest, private, separate-failure-domain remote bucket/repository and supply credentials via GitHub Secrets / secure environment variables.

## 5. Backup Retention & Safe Pruning (`deployment/prune-backups.mjs`)
- **Default Dry-Run:** Always runs in dry-run mode (`WOULD_PRUNE`) unless `--apply` is explicitly supplied.
- **Scope Separation:** Evaluates `main`, `careers`, and `supabase` independently with configurable `--min-keep` (integer `>= 1`; defaults to `3`).
- **5 Fail-Closed Safety Gates:** A backup may only be pruned when (1) a verified offsite copy and matching `.offsite-receipt.json` exist, (2) a valid local `.sha256` manifest matches the archive, (3) the archive is non-empty, (4) the filename matches a valid scope, and (5) at least `--min-keep` newer known-good backups remain retained.
- **Never Deletes Last Known-Good:** Missing manifests, checksum mismatches, missing offsite copies, or failed offsite receipts always result in `RETAIN` with a structured JSON decision log.
