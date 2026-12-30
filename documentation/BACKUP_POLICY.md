# Backup Policy (ABF V5)

## 1. HostingRaja Website Files (`create-backup.sh` & live deploy workflows)
- **Pre-Deploy Mandatory Backup:** `main-deploy-live.yml` and `careers-deploy-live.yml` create a timestamped backup under `/home/abhinavb/backups/<main|careers>-backup-<YYYYMMDD-HHMMSS>-<short-sha>.tar.gz` plus `.sha256` before modifying the docroot.
- **Verification:** `tar -tzf` readability check + `sha256sum` recorded immediately after creation (atomic `.tmp`/`.partial` write before rename).
- **Space Guard:** Abort backup/deploy if free disk drops below `5120 MB` (5 GB, `MIN_FREE_MB=5120`).
- **Retention Policy vs. Script Defaults:** Target operational policy is to retain the last 10 timestamped backups per domain plus permanent pre-baseline archives. In code, `deployment/create-backup.sh` defaults to `DRY_RUN=true` and `RETENTION_KEEP=0` (no auto-deletion unless the owner explicitly sets `RETENTION_KEEP >= 2`), and `deployment/prune-backups.mjs` defaults to `--min-keep 3` and dry-run mode.
- **Off-Site Mirror (Prerequisite):** Periodically mirror `/home/abhinavb/backups/` to an owner-provisioned off-site destination so backups survive cPanel/account compromise.
- **Protected Historical Archives:** Never overwrite or delete `main-backup-pre-deployment-20261227-174020.tar.gz`, `careers-backup-pre-deployment-20261227-174020.tar.gz`, `main-backup-pre-p2p3-20261228-121011.tar.gz`, or `careers-backup-pre-p2p3-20261228-121011.tar.gz`. Because these filenames match the `main-backup-` / `careers-backup-` prefix, operators must keep them excluded from automated pruning.

## 2. Supabase PostgreSQL Database (`backup-supabase-db.sh` / `restore-supabase-db.sh`)
- **Canonical Project Refs:** Production `ehqpudikkkedgmsvycks` · Staging `vlpschmvotaunsxcunnn` · Quarantined legacy `dmtetjahbxedugszztla` (rejected by allowlist).
- **Backup:** Uses `pg_dump --format=custom --no-owner --no-acl` to a `.partial` temp file with strict project-ref guard (env var must contain target `PROJECT_REF`), `pg_restore --list` TOC check, `.sha256`, and JSON manifest (`storage_included: false`). Defaults to `RETENTION_KEEP=0` (no auto-delete unless owner sets `>= 2`). Never prints database credentials or connection strings.
- **Restore Rules:** Always test restores in an isolated database first. `restore-supabase-db.sh` defaults to `DRY_RUN=true` and requires:
  - `.sha256` verification and non-empty `pg_restore --list` TOC check (mandatory even in dry-run).
  - `DRY_RUN=false` and `CONFIRM_RESTORE=YES_I_APPROVE` for any real restore.
  - `ALLOW_PRODUCTION_RESTORE=YES_I_APPROVE_PROD_RESTORE` **additionally** whenever the target URL contains Production `ehqpudikkkedgmsvycks`.

## 3. Supabase Storage (`backup-supabase-storage.mjs` / `restore-supabase-storage.mjs`)
- Independent export/manifest for `candidate-docs` (since `pg_dump` excludes Storage object bytes).
- **Backup Modes:** `--source-dir` (`local-synthetic` mode) is implemented and verified locally. Remote Supabase Storage API mode (`--project-ref` + `SUPABASE_SERVICE_ROLE_KEY`) validates the canonical project ref and env var, then **exits with code `2` (intentionally gated)** pending owner authorization and encrypted off-site destination.
- **Restore Behavior:** `restore-supabase-storage.mjs` supports `--dry-run`, verifies SHA-256 of **every** object against the manifest before copying any file (atomic two-phase safety, rejects `..` / absolute paths and hash mismatches), and copies verified objects into an isolated local `--target-dir/<bucket>` directory (does not upload directly to live Supabase Storage API).

## 4. Offsite Backup Replication (`deployment/replicate-backup-offsite.mjs`)
- **Provider-Neutral Interface:** `--provider local-mirror` is implemented for local/synthetic mirror testing (supports `--dry-run`). Remote adapter names (e.g. `s3-compatible`, `rclone`) validate required env vars (`OFFSITE_BUCKET`, `OFFSITE_ENDPOINT`, `OFFSITE_ACCESS_KEY_ID`, `OFFSITE_SECRET_ACCESS_KEY`) and then **fail closed (exit code `1`)** because remote execution is gated pending owner-approved encrypted offsite destination. Never hardcodes cloud credentials or logs secrets/private URLs.
- **Integrity & Atomicity:** Verifies SHA-256 before and after replication, writes to `.partial` before atomic rename, cleans up `.partial` on failure, refuses to overwrite existing offsite archives, and replicates the archive together with `.sha256`, optional `.manifest.json`, and an `.offsite-receipt.json` verification receipt.
- **Fail-Closed:** Aborts with exit code `1` if the destination is unavailable, the checksum manifest is missing/invalid, or SHA-256 verification fails.
- **Prerequisites for Live Remote Replication:** Owner must provision an encrypted-at-rest, private, separate-failure-domain remote bucket/repository and supply credentials via GitHub Secrets / secure environment variables.

## 5. Backup Retention & Safe Pruning (`deployment/prune-backups.mjs`)
- **Default Dry-Run:** Always runs in dry-run mode (`WOULD_PRUNE`) unless `--apply` is explicitly supplied.
- **Scope Separation:** Evaluates `main`, `careers`, and `supabase` independently with configurable `--min-keep` (integer `>= 1`; defaults to `3`).
- **5 Fail-Closed Safety Gates:** A backup may only be pruned when:
  1. A verified offsite copy and matching `.offsite-receipt.json` (`verified: true`, matching SHA-256) exist (`--offsite-dir` required to pass this gate).
  2. A valid local `.sha256` manifest exists and matches the archive SHA-256.
  3. The archive is non-empty.
  4. The filename matches a valid scope (`main-backup-`, `careers-backup-`, or `supabase-` ending in `.tar.gz` or `.dump`).
  5. At least `--min-keep` newer verified known-good backups remain retained.
- **Never Deletes Last Known-Good:** Missing manifests, checksum mismatches, missing offsite copies, or failed offsite receipts always result in `RETAIN` with a structured JSON decision log.

## 6. Readiness Status Summary
- **Scripts Implemented (Local/Synthetic Verified):** `create-backup.sh`, `backup-supabase-db.sh`, `restore-supabase-db.sh`, `backup-supabase-storage.mjs` (`--source-dir`), `restore-supabase-storage.mjs`, `replicate-backup-offsite.mjs` (`local-mirror`), `prune-backups.mjs`.
- **Actual Production Backup Availability:** **UNVERIFIED** (not inspected by these docs).
- **Live Remote Offsite Replication Provider:** **PENDING** owner provisioning.
- **End-to-End Production DR Readiness:** **UNVERIFIED** until live Production backups, remote offsite mirror, and isolated restore drills are owner-verified.
