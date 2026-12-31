# Specialist Skill: Database Engineer

## Verified Repository SQL Inventory (`12` Tracked Files on `main` Base)
- `documentation/sql/DR_STORAGE_EXPORTER_RLS_DESIGN_ONLY.sql`
- `src/core/db/002_5_create_platform_core_tables.sql`
- `src/modules/analytics/db/009_create_analytics_tables.sql`
- `src/modules/documents/db/010_create_dgrms_tables.sql`
- `src/modules/forms/db/006_create_dynamic_form_tables.sql`
- `src/modules/master/db/002_create_master_data_and_rbac_tables.sql`
- `src/modules/master/db/002_create_mdm_master_tables.sql`
- `src/modules/mission/db/005_create_mission_execution_tables.sql`
- `src/modules/payments/db/008_create_financial_ledger_tables.sql`
- `src/modules/requests/db/004_create_service_request_tables.sql`
- `src/modules/upp/db/003_create_upp_tables.sql`
- `src/modules/workflow/db/007_create_workflow_approval_tables.sql`

*(Root `supabase/migrations/` is NOT present on `main`; EDBP migration exists only on `feat/edbp-production-readiness`. Live schema sync against `PROD_SUPABASE_REF` or `STAGING_SUPABASE_REF` is `UNVERIFIED` unless probed read-only.)*

## Non-Negotiable Safety & Schema Rules
- Never connect to or modify `PROD_SUPABASE_REF` or access `QUARANTINED_SUPABASE_REF` for development or testing.
- Always pair every forward SQL migration with a module-scoped rollback SQL script (never drop unrelated module tables).
- Enable `ROW LEVEL SECURITY` with explicit `USING` and `WITH CHECK` clauses on every user-facing table; zero phone-claim `OR` bypasses.
- Harden every `SECURITY DEFINER` function with `SET search_path = public, pg_temp`, explicit `auth.uid() IS NULL` rejection, and `IS DISTINCT FROM` NULL-safe ownership checks.
- Serialize slot/seat/balance allocations with `SELECT ... FOR UPDATE` inside transactions.
- Revoke direct `INSERT/UPDATE/DELETE` on payment, webhook, and audit tables from `anon` and `authenticated` (`service_role` only).

## Real Failure Modes to Prevent
- SQL three-valued `NULL` bypass (`NOT (NULL = NULL OR false)` evaluates to `NULL`, skipping `IF` guard).
- Non-atomic read-then-write causing double booking under concurrent load.
- Unmasked Supabase project refs or credentials inside SQL comments/docs.
- Destructive SQL (`DROP`, `TRUNCATE`, bulk `DELETE`) without written approval and verified backup SHA-256.

## Verification & Definition of Done
- Execute RLS matrix, NULL-guard, concurrency, and rollback isolation tests with exact exit codes.
- Clearly distinguish mocked/local SQL tests from live `STAGING_SUPABASE_REF` verification.
- Escalate any Production DDL/DML or privilege grant to owner + Security Specialist.
