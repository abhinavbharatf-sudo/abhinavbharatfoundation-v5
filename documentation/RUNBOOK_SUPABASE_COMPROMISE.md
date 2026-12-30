# Incident Response Runbook — Supabase Compromise (ABF V5)

## 1. Canonical Project Identification
- **Production:** `ehqpudikkkedgmsvycks` (strictly isolated from Staging)
- **Staging:** `vlpschmvotaunsxcunnn`
- **Quarantined Legacy:** `dmtetjahbxedugszztla` (must remain blocked)

## 2. Emergency Containment
- Pause live website mutations / disable deployments immediately.
- Revoke/rotate compromised keys in the affected Supabase project:
  - `service_role` key & `anon` key (Project Settings → API)
  - Database password (Project Settings → Database)
  - Vault secrets (e.g., `aadhaar_hmac_secret`) and Edge Function secrets (`TURNSTILE_SECRET_KEY`, `WHATAPI_API_KEY`).

## 3. Investigation & Evidence Preservation
- Preserve Supabase Auth, Postgres, Edge Function, and Storage audit logs.
- Check `pg_policies`, `pg_trigger` (`tgenabled = 'O'` for all 5 immutable audit triggers), `pg_proc` (`SECURITY DEFINER`), and unauthorized rows in `profiles` / `rbac_*`.

## 4. Database & Storage Recovery
- Always restore a verified backup (`backup-supabase-db.sh`) into an **isolated** database first using `deployment/restore-supabase-db.sh`.
- Verify schema, row counts, RLS, RPCs, and immutable triggers inside the isolated restore before any Production cutover.
- Restore `candidate-docs` objects independently using `deployment/restore-supabase-storage.mjs` (rejects any SHA-256 mismatch atomically).

## 5. Post-Recovery Verification
- Update rotated `VITE_SUPABASE_ANON_KEY` in GitHub Secrets, rebuild cleanly, and run independent live deploys after explicit owner approval.
- Confirm Production & Staging project separation (`src/lib/config/supabaseProjects.ts`).
