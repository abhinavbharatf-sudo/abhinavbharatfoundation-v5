# Incident Response Runbook — Supabase Compromise (ABF V5)

## 1. Canonical Project Identification
- **Production:** `ehqpudikkkedgmsvycks` (strictly isolated from Staging; read-only/untouched unless explicitly authorized)
- **Staging:** `vlpschmvotaunsxcunnn`
- **Quarantined Legacy:** `dmtetjahbxedugszztla` (must remain blocked)

## 2. Detection and Containment
- Watch for unexpected Auth events, privileged role changes in `profiles` / `rbac_*`, unusual Edge Function invocations, unauthorized Storage access, or disabled audit triggers.
- Pause live website mutations and disable live deploy/rollback workflows immediately.
- Stop any automated scripts or jobs using the affected project's credentials.

## 3. Evidence Preservation
- Export and preserve Supabase Auth, Postgres, Edge Function, and Storage audit logs offline **before** rotating keys or restoring data.
- Inspect and snapshot `pg_policies`, `pg_trigger` (`tgenabled = 'O'` for all 5 immutable audit triggers), `pg_proc` (`SECURITY DEFINER`), and suspicious rows in `profiles` / `rbac_*`.
- Record affected project ref, timestamps (UTC), and compromised key scopes.

## 4. Credential Revocation and Rotation
- Revoke and rotate compromised keys in the affected Supabase project:
  - `service_role` key & `anon` key (Project Settings → API)
  - Database password (Project Settings → Database)
  - Vault secrets (e.g., `aadhaar_hmac_secret`) and Edge Function secrets (`TURNSTILE_SECRET_KEY`, `WHATAPI_API_KEY`).
- Update rotated `VITE_SUPABASE_ANON_KEY` in GitHub Secrets/Environments only after confirming no attacker persistence remains.
- Confirm Production & Staging project separation (`src/lib/config/supabaseProjects.ts`).

## 5. Recovery from Known-Good Backups
- Always restore a verified DB backup (`backup-supabase-db.sh`) into an **isolated** database first using `deployment/restore-supabase-db.sh`:
  - Dry-run check: `bash deployment/restore-supabase-db.sh <backup.dump> ISOLATED_RESTORE_DB_URL`
  - Isolated restore: `DRY_RUN=false CONFIRM_RESTORE=YES_I_APPROVE bash deployment/restore-supabase-db.sh <backup.dump> ISOLATED_RESTORE_DB_URL`
  - Production restore (only after explicit owner authorization): additionally requires `ALLOW_PRODUCTION_RESTORE=YES_I_APPROVE_PROD_RESTORE`.
- Restore `candidate-docs` objects into an isolated local target directory using `deployment/restore-supabase-storage.mjs --manifest <file> --backup-dir <dir> --target-dir <dir>`.
  - Note: `restore-supabase-storage.mjs` verifies and extracts to a local directory (it does not upload directly to live Supabase Storage API).
  - Note: `backup-supabase-storage.mjs` remote Supabase Storage API export mode (`--project-ref`) is **intentionally gated (exits `2`)** pending owner authorization and encrypted offsite destination.

## 6. Integrity Verification
- Verify database backup `.sha256` checksum and non-empty `pg_restore --list` TOC (enforced by `restore-supabase-db.sh`).
- Verify Storage backup manifest SHA-256 of **every** object before restore (`restore-supabase-storage.mjs` rejects tampered/corrupted objects and path traversal atomically).
- Inside the isolated DB restore, validate schema, row counts, RLS policies, `SECURITY DEFINER` RPCs, and all 5 immutable audit triggers (`tgenabled = 'O'`).

## 7. Post-Recovery Validation
- Rebuild frontend cleanly with rotated `VITE_SUPABASE_ANON_KEY` (ensuring `preflight.sh` / `reusable-build.yml` guards pass).
- Verify `verify-live.sh` (`HTTP 200`/`404`) and `RELEASE_SHA.txt` after owner-approved live deployment.
- Confirm Production and Staging projects remain isolated and quarantined ref `dmtetjahbxedugszztla` remains blocked.
- Complete post-incident review and document any schema/secret remediation.

## 8. Escalation and Responsibility
- **Database / Project Owner (Approving Authority):** Authorizes key rotation, isolated restore validation, and any Production cutover (`ALLOW_PRODUCTION_RESTORE=YES_I_APPROVE_PROD_RESTORE`).
- **Incident Lead:** Coordinates audit log export, blast-radius assessment, and PII impact review if candidate data or `candidate-docs` could be affected.
- **Engineering / Recovery Operator:** Runs dry-run checks, isolated DB/Storage restore verification, and clean rebuilds; must **never** mutate Production without explicit written authorization.

> **Readiness Note:** Recovery scripts (`backup-supabase-db.sh`, `restore-supabase-db.sh`, `restore-supabase-storage.mjs`) are implemented and script-level tested, but actual Production backup availability, remote Storage API export (gated, exit `2`), and end-to-end Production Supabase recovery readiness remain **UNVERIFIED**.
