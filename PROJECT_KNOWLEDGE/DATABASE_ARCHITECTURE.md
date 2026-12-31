# Database Architecture (Evidence-Backed)

> Environments are referenced exclusively using masked placeholders (`PROD_SUPABASE_REF`, `STAGING_SUPABASE_REF`, `QUARANTINED_SUPABASE_REF`).

---

## 1. Environments

| Environment | Placeholder | Policy |
| :--- | :--- | :--- |
| **Production** | `PROD_SUPABASE_REF` | Strictly read-only / protected; backups via `.github/workflows/prod-daily-backup.yml` |
| **Staging** | `STAGING_SUPABASE_REF` | Dev & QA target only; no destructive SQL without approval |
| **Quarantined** | `QUARANTINED_SUPABASE_REF` | Permanently blocked — never resume, query, or connect |

---

## 2. Verified SQL Files Tracked in This Repository (`12` Files on `main` Base)

> Note: There is **no** root `supabase/` directory on `main` / `feat/universal-development-governance`. SQL design files live inside `documentation/sql/` and `src/**/db/`:

| # | Tracked SQL File Path | Status |
| :---: | :--- | :--- |
| 1 | `documentation/sql/DR_STORAGE_EXPORTER_RLS_DESIGN_ONLY.sql` | Design artifact (scoped read-only DR Storage exporter RLS) |
| 2 | `src/core/db/002_5_create_platform_core_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 3 | `src/modules/analytics/db/009_create_analytics_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 4 | `src/modules/documents/db/010_create_dgrms_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 5 | `src/modules/forms/db/006_create_dynamic_form_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 6 | `src/modules/master/db/002_create_master_data_and_rbac_tables.sql` | `IMPLEMENTED` in repo (RBAC schema; live sync `UNVERIFIED`) |
| 7 | `src/modules/master/db/002_create_mdm_master_tables.sql` | `IMPLEMENTED` in repo (MDM schema; contains `razorpay` ref) |
| 8 | `src/modules/mission/db/005_create_mission_execution_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 9 | `src/modules/payments/db/008_create_financial_ledger_tables.sql` | `IMPLEMENTED` in repo (ledger schema; live sync `UNVERIFIED`) |
| 10 | `src/modules/requests/db/004_create_service_request_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 11 | `src/modules/upp/db/003_create_upp_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |
| 12 | `src/modules/workflow/db/007_create_workflow_approval_tables.sql` | `IMPLEMENTED` in repo (live sync `UNVERIFIED`) |

*(EDBP migration `20261231170000_exclusive_district_business_partner_module.sql` and its rollback file exist only on branch `feat/edbp-production-readiness`, NOT on `main`.)*

---

## 3. Verified Database Client Integration

- `src/lib/supabase/client.ts` — shared frontend Supabase client initialization.
- `src/modules/master/providers/SupabaseMasterProvider.ts` — master data provider integration.
- `package.json` includes `@supabase/supabase-js` (`^2.57.4`) and `pg` (`^8.23.1`).

---

## 4. Mandatory Database Engineering Rules

1. **RLS on Every User-Facing Table:** Enable `ROW LEVEL SECURITY` with explicit `USING` and `WITH CHECK` clauses bound to `auth.uid()`. Prohibit phone-claim `OR` bypasses.
2. **NULL-Safe `SECURITY DEFINER` Functions:** Declare `SET search_path = public, pg_temp`, reject `auth.uid() IS NULL` explicitly, and use `IS DISTINCT FROM` for ownership checks.
3. **Concurrency Safety:** Use `SELECT ... FOR UPDATE` inside transactions for slot/seat/balance mutations to prevent double booking.
4. **Least-Privilege Grants:** Revoke `PUBLIC`/`anon` execution on privileged RPCs; restrict payment/webhook settlement RPCs to `service_role` only.
5. **Reversible Migrations:** Pair every forward migration with a module-scoped rollback script. See [DATABASE_MIGRATION_STANDARDS.md](../DEVELOPMENT_STANDARDS/DATABASE_MIGRATION_STANDARDS.md).
6. **Live Schema Parity:** Any claim about live `PROD_SUPABASE_REF` or `STAGING_SUPABASE_REF` table/policy counts is `UNVERIFIED` until checked read-only directly against that environment.
