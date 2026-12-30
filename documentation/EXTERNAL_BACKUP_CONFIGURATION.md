# External Backup Configuration Reference (`ABF V5`)

This document is the single authoritative reference for configuring external backup credentials, verifying configuration safely, remediating legacy environment variables, and tracking Production backup readiness for **ABF V5**.

> **Zero-Secret Rule:** Never commit real credentials, keys, tokens, or connection strings to Git, workflow YAML, documentation, or plaintext `.env` files. Use [`deployment/backup-config.env.example`](../deployment/backup-config.env.example) as a variable-name-only reference.

Related guides:
- [`documentation/OFFSITE_PROVIDER_SETUP.md`](OFFSITE_PROVIDER_SETUP.md) — Provider evaluation, Cloudflare R2 setup, IAM checklist
- [`documentation/KEY_MANAGEMENT_AND_RECOVERY.md`](KEY_MANAGEMENT_AND_RECOVERY.md) — AES-256-GCM key generation, vault separation, rotation & DR recovery
- [`documentation/BACKUP_POLICY.md`](BACKUP_POLICY.md) — Backup scripts, retention rules, safe pruning gates
- [`documentation/GITHUB_SECRETS.md`](GITHUB_SECRETS.md) — GitHub Actions Environments & `VITE_*` scope separation

---

## 1. Configuration Categories & Scope Placement

All external backup variables belong to one of three categories. Keep scopes strictly separated:

- **Local ephemeral shell (`[LOCAL]`):** Exported into memory for a single authorized backup session and cleared immediately afterward. Do **not** persist secrets in Windows User/Machine environment variables or plaintext `.env` files.
- **GitHub Environment secret (`[CI]`):** Stored in a protected GitHub Actions Environment (manual reviewer required; `main` branch only). Never place in repository variables, PR-accessible jobs, or `VITE_*` client build variables.
- **Separate password vault (`[VAULT]`):** Owner-controlled password manager plus an encrypted offline recovery copy stored strictly outside cloud backup storage and Git.

### Category A — Supabase Production (Read-Only Backup Target)

| Variable Name | Required | Secret? | Allowed Scope | Purpose |
| :--- | :---: | :---: | :--- | :--- |
| `SUPABASE_DB_URL` | Yes | **Yes** | `[LOCAL]` or `[CI]` | Read-only PostgreSQL connection string for `pg_dump` (SSL required; must reference `ehqpudikkkedgmsvycks`). |
| `SUPABASE_URL` | Yes | No | `[LOCAL]` or `[CI]` | Canonical HTTPS Supabase project URL for the same project ref as `SUPABASE_DB_URL` (used by `backup-supabase-storage.mjs`). |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | **Yes** | `[LOCAL]` or `[CI]` | High-privilege key used strictly by `backup-supabase-storage.mjs` for read-only Storage REST export (`GET`/`POST list` only). |

### Category B — Cloudflare R2 Offsite Storage (Private Bucket)

| Variable Name | Required | Secret? | Allowed Scope | Purpose |
| :--- | :---: | :---: | :--- | :--- |
| `OFFSITE_PROVIDER` | Yes | No | `[LOCAL]` or `[CI]` | Offsite replication adapter (`s3-compatible` for Cloudflare R2). |
| `OFFSITE_ENDPOINT` | Yes | No | `[LOCAL]` or `[CI]` | HTTPS S3-compatible endpoint (`https://<account_id>.r2.cloudflarestorage.com`). Plaintext `http://`, embedded credentials, and query strings are rejected. |
| `OFFSITE_BUCKET` | Yes | No | `[LOCAL]` or `[CI]` | Private bucket name (public access disabled, separate failure domain from Supabase and HostingRaja). |
| `OFFSITE_ACCESS_KEY_ID` | Yes | **Yes** | `[LOCAL]` or `[CI]` | Bucket-scoped Cloudflare R2 API token Access Key ID. |
| `OFFSITE_SECRET_ACCESS_KEY` | Yes | **Yes** | `[LOCAL]` or `[CI]` | Bucket-scoped Cloudflare R2 API token Secret Access Key. |
| `OFFSITE_REGION` | No | No | `[LOCAL]` or `[CI]` | SigV4 signing region (defaults to `auto` for Cloudflare R2). |
| `OFFSITE_PREFIX` | No | No | `[LOCAL]` or `[CI]` | Optional safe object key prefix (no `..` path traversal segments). |

### Category C — Backup Encryption (AES-256-GCM)

| Variable Name | Required | Secret? | Allowed Scope | Purpose |
| :--- | :---: | :---: | :--- | :--- |
| `BACKUP_ENCRYPTION_KEY` | Yes | **Yes** | `[VAULT]` + `[CI]` / `[LOCAL]` runtime | 32-byte (256-bit) base64 or 64-char hex key for `deployment/encrypt-backup.mjs`. **Never store in the R2 bucket or alongside encrypted backups.** |
| `BACKUP_KEY_ID` | No | No | `[LOCAL]` or `[CI]` | Non-secret version identifier written to `.enc.meta.json` and the binary header to support key rotation and recovery. |

---

## 2. Canonical Supabase Project Allowlist

Backup and preflight scripts strictly enforce the following project refs and fail closed on any mismatch or cross-project mix:

| Environment | Project Ref | Status | Policy |
| :--- | :--- | :--- | :--- |
| **Production** | `ehqpudikkkedgmsvycks` | Canonical target | **Read-only backups only**; restore requires explicit double-approval gates. |
| **Staging** | `vlpschmvotaunsxcunnn` | Canonical non-prod | Isolated from Production; rejected by Production preflight checks. |
| **Legacy** | `dmtetjahbxedugszztla` | **Quarantined** | **STRICTLY BLOCKED** across all backup, restore, and preflight scripts. |

Cross-project rule: `SUPABASE_DB_URL` and `SUPABASE_URL` must both resolve to the exact same canonical project ref (`ehqpudikkkedgmsvycks` for Production backups).

---

## 3. Remediating Persistent User-Level `PROD_DATABASE_URL`

> **Approval Required:** This finding must **NOT** be remediated automatically by an agent. Execute the steps below **only after explicit owner approval**.

### Current Finding (Read-Only Audit)
- A persistent Windows **User-level** environment variable named `PROD_DATABASE_URL` is currently set (inherited into child Process environments).
- Boolean project-ref matching confirmed it points to the **quarantined legacy ref `dmtetjahbxedugszztla`** (not `ehqpudikkkedgmsvycks`, not `vlpschmvotaunsxcunnn`).
- No secret value was printed or recorded.

### Safe Owner-Approved Remediation Steps
1. **Verify scope and ref without printing the value** (PowerShell):
   ```powershell
   $val = [Environment]::GetEnvironmentVariable('PROD_DATABASE_URL', 'User')
   [pscustomobject]@{
     IsSet              = [bool]$val
     MatchesQuarantined = ($val -match 'dmtetjahbxedugszztla')
     MatchesProd        = ($val -match 'ehqpudikkkedgmsvycks')
     MatchesStaging     = ($val -match 'vlpschmvotaunsxcunnn')
   }
   ```
2. **Confirm no active workflow or local tool requires it:** Review local scheduled tasks, scripts, or developer notes to ensure nothing intentionally depends on legacy `PROD_DATABASE_URL`. (ABF V5 backup scripts use `SUPABASE_DB_URL`, not `PROD_DATABASE_URL`.)
3. **Remove the persistent User-level variable (requires explicit owner approval):**
   ```powershell
   [Environment]::SetEnvironmentVariable('PROD_DATABASE_URL', $null, 'User')
   Remove-Item Env:PROD_DATABASE_URL -ErrorAction SilentlyContinue
   ```
4. **Verify removal in a fresh shell:**
   ```powershell
   [bool][Environment]::GetEnvironmentVariable('PROD_DATABASE_URL', 'User')
   [bool][Environment]::GetEnvironmentVariable('PROD_DATABASE_URL', 'Machine')
   [bool][Environment]::GetEnvironmentVariable('PROD_DATABASE_URL', 'Process')
   ```
   All three should return `False`.
5. **Re-run preflight:** Execute `node deployment/check-backup-config.mjs --json` and confirm `legacy_prod_database_url` no longer flags a quarantined reference.
6. **Do not store the replacement at User/Machine scope:** When supplying Production `SUPABASE_DB_URL`, export it ephemerally in the backup shell only (or store it in the protected GitHub Environment secret).

---

## 4. Minimum Permission Requirements

### A. PostgreSQL Read-Only Backup Role (`SUPABASE_DB_URL`)
Create or provision a dedicated least-privilege backup role on Production (`ehqpudikkkedgmsvycks`):

- **Required attributes:** `LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`, `NOREPLICATION`, `sslmode=require`.
- **Read-only data access:** Grant PostgreSQL's built-in `pg_read_all_data` role (PostgreSQL 14+) or explicit `USAGE` + `SELECT` on target schemas/tables and sequences required by `pg_dump`.
- **Safety guard:** Set `ALTER ROLE <backup_role> SET default_transaction_read_only = on;` so accidental writes fail at the database layer.
- **Disallowed:** Do **not** grant `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `CREATE`, `ALTER`, `DROP`, or superuser privileges to the backup credential.
- **Connection endpoint:** Use an SSL-enforced direct or session-mode pooler endpoint compatible with `pg_dump`.

### B. Supabase Storage Export (`SUPABASE_SERVICE_ROLE_KEY`)
`deployment/backup-supabase-storage.mjs` issues **only** read-only HTTP operations:
- `GET /storage/v1/bucket` (list buckets when `--bucket` is omitted)
- `POST /storage/v1/object/list/<bucket>` (paginated recursive object listing)
- `GET /storage/v1/object/<bucket>/<path>` (download object bytes for local backup + SHA-256 manifest)

No upload, overwrite, move, or delete endpoints are called. Because Supabase's Storage REST API requires a privileged server key to enumerate and read private buckets (such as `candidate-docs`), treat `SUPABASE_SERVICE_ROLE_KEY` as a **high-privilege secret**:
- Never expose it to frontend `VITE_*` variables, browsers, logs, or unencrypted artifacts.
- Prefer rotating or scoping access whenever Supabase introduces finer-grained read-only Storage API keys.

### C. Cloudflare R2 Replication Token (`OFFSITE_ACCESS_KEY_ID` / `OFFSITE_SECRET_ACCESS_KEY`)
- Scope the API token strictly to the **single private backup bucket** (and prefix where supported).
- Grant only `PutObject`, `GetObject`, and `HeadObject`. *(Note: R2's built-in "Object Read & Write" template permits delete by default; pair with Bucket Lock / Lifecycle Retention rules to protect stored archives.)*
- Do **not** grant `DeleteObject` or account-wide admin rights.
- Keep public bucket access disabled; do not attach a public custom domain.

---

## 5. Mandatory Preflight Check Before Any Real Backup

Before running any real Production backup, run the zero-secret-leak preflight validator:

```bash
node deployment/check-backup-config.mjs --json
```

Optional flags:
- `--env-file <path>` — Validate an explicit ephemeral file instead of process environment (avoid creating persistent plaintext `.env` files on disk).

What it checks (without ever printing raw secret values):
1. Per-variable presence (`configured`), source `scope` (`process` | `env_file` | `missing`), and `secret_present` (`YES` | `NO`).
2. `supabase.project_ref_masked`, `allowlist_check`, `quarantined_rejection`, and `cross_project_check` (`SUPABASE_DB_URL` vs `SUPABASE_URL`).
3. `r2.endpoint_format_valid` (`https://`, no embedded creds/query), `bucket_configured`, and `credentials_present`.
4. `encryption.key_available` and `encryption.key_format_valid` (32-byte base64 or 64-char hex).
5. `legacy_prod_database_url` warning if `PROD_DATABASE_URL` is set and matches quarantined `dmtetjahbxedugszztla`.

**Exit codes:**
- `0` — All Production configuration checks passed.
- `1` — One or more checks failed (missing credential, invalid format, quarantined ref, staging ref in prod slot, or cross-project mismatch). **Do not proceed with a live backup on exit code `1`.**

### Standard Backup Execution Sequence (After Preflight Passes)
1. **DB dump (Git Bash, with `C:\Program Files\PostgreSQL\18\bin` on `PATH`):** `bash deployment/backup-supabase-db.sh ehqpudikkkedgmsvycks <secure_backup_dir>`
2. **Storage export (read-only):** `node deployment/backup-supabase-storage.mjs --mode remote --env prod --project-ref ehqpudikkkedgmsvycks --out-dir <secure_backup_dir>`
3. **Encrypt artifacts (AES-256-GCM):** `node deployment/encrypt-backup.mjs encrypt --input <archive> --output <archive.enc> --key-id <version-id>`
4. **Replicate offsite (Cloudflare R2):** `node deployment/replicate-backup-offsite.mjs --archive <archive.enc> --provider s3-compatible` (run with `--dry-run` first)

---

## 6. Readiness Status Taxonomy

Always distinguish between code readiness, configuration readiness, credential availability, live connectivity, and verified backups:

| Status Term | Meaning | Evidence Required | Current ABF V5 Prod Status |
| :--- | :--- | :--- | :--- |
| **`CODE COMPLETE`** | Backup, Storage export, encryption, offsite S3 SigV4 adapter, and preflight scripts are implemented and syntax/unit tested on local synthetic fixtures. | Syntax checks, unit tests, and synthetic local drills pass. | **MET** (scripts implemented; follow-up hardening tracked by audit) |
| **`CONFIGURATION READY`** | Canonical target allowlist, `.env.example` template, scope rules, IAM checklists, and preflight checker exist and legacy `PROD_DATABASE_URL` is remediated. | Docs & template complete; `PROD_DATABASE_URL` quarantined ref removed by owner. | **PARTIAL** (docs/template complete; `PROD_DATABASE_URL` remediation pending owner approval) |
| **`EXTERNAL CREDENTIALS AVAILABLE`** | Real Production `SUPABASE_DB_URL`, `SUPABASE_SERVICE_ROLE_KEY`, Cloudflare R2 bucket/tokens, and `BACKUP_ENCRYPTION_KEY` exist in approved vaults/secrets. | `node deployment/check-backup-config.mjs --json` exits `0` with all checks `PASS`/`YES`. | **NOT MET** (`BLOCKED_EXTERNAL_DEPENDENCY`) |
| **`LIVE CONNECTION VERIFIED`** | Authorized read-only connection to Production Supabase (`ehqpudikkkedgmsvycks`) and Cloudflare R2 private bucket succeeded without mutating live data. | Verified preflight + read-only connectivity/HEAD check logs (no secrets/PII). | **NOT VERIFIED** |
| **`LIVE BACKUP VERIFIED`** | Real Production DB dump, Storage export, encryption, and offsite R2 upload completed with matching SHA-256 checksums, manifests, and receipts (plus isolated restore drill). | Checksums, `.manifest.json`, `.enc.meta.json`, `.offsite-receipt.json`, and isolated restore test report. | **NOT VERIFIED** |

> Do **not** conflate `CODE COMPLETE` or isolated local/Staging drills with `LIVE BACKUP VERIFIED`. Only mark a stage complete once its corresponding evidence exists.
