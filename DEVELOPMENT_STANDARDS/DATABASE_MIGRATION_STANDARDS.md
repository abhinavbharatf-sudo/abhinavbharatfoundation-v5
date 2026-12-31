# Database Migration Standards

1. **Never** run migrations directly against Production (`PROD_SUPABASE_REF`) or Quarantined (`QUARANTINED_SUPABASE_REF`).
2. Every forward migration MUST be timestamped (`YYYYMMDDHHMMSS_<name>.sql`), idempotent where safe (`IF NOT EXISTS`), and paired with a scoped `rollback_<same_name>.sql`.
3. Enable RLS and explicit least-privilege grants inside the same migration that creates a table or function.
4. Test on isolated local PostgreSQL or authorized Staging (`STAGING_SUPABASE_REF`) first.
5. Never execute destructive SQL (`DROP`, `TRUNCATE`, bulk `DELETE`) without explicit written owner approval and verified backup SHA-256.
6. Verify post-migration row counts, policies, triggers, and function privileges read-only.
