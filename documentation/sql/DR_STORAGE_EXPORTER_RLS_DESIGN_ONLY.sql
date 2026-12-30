-- ============================================================================
-- DESIGN ONLY — NOT APPROVED FOR PRODUCTION EXECUTION
-- ============================================================================
-- File: documentation/sql/DR_STORAGE_EXPORTER_RLS_DESIGN_ONLY.sql
-- Purpose: Least-privilege SELECT-only RLS policy design for dedicated
--          Supabase Auth identity carrying server-controlled claim:
--            auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter' = 'true'
-- Target (future approval only): ehqpudikkkedgmsvycks (PostgreSQL 17.12.0.009)
-- Cost: INR 0
-- DO NOT PLACE IN supabase/migrations/. DO NOT EXECUTE WITHOUT OWNER APPROVAL.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. PRECONDITIONS (READ-ONLY CHECKS — DESIGN ONLY)
-- ----------------------------------------------------------------------------
-- DESIGN ONLY — NOT APPROVED FOR PRODUCTION EXECUTION
-- Inspect existing storage.objects RLS state & policies BEFORE any change:
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'storage' AND c.relname = 'objects';

-- DESIGN ONLY — NOT APPROVED FOR PRODUCTION EXECUTION
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
ORDER BY cmd, policyname;

-- ----------------------------------------------------------------------------
-- 2. IDENTITY CLAIM REQUIREMENT (DESIGN ONLY — DO NOT CREATE USER HERE)
-- ----------------------------------------------------------------------------
-- Dedicated Supabase Auth user created out-of-band by owner ONLY after approval.
-- MUST use server-controlled app_metadata (NEVER user-editable user_metadata):
--   { "dr_storage_exporter": true }
-- Helper predicate (inline to avoid creating extra public functions):
--   coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') = 'true'

-- ----------------------------------------------------------------------------
-- 3. PROPOSED PERMISSIVE SELECT POLICY (EXACT 10-BUCKET ALLOWLIST)
-- ----------------------------------------------------------------------------
-- DESIGN ONLY — NOT APPROVED FOR PRODUCTION EXECUTION
/*
CREATE POLICY "dr_storage_exporter_select_approved_10"
ON storage.objects
AS PERMISSIVE
FOR SELECT
TO authenticated
USING (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') = 'true'
  AND bucket_id IN (
    'vault-files',
    'candidate-documents',
    'appointment-letters',
    'grievance-attachments',
    'job-postings',
    'soil-reports',
    'health-cards',
    'workforce-identity',
    'certificates',
    'candidate-docs'
  )
);
*/

-- ----------------------------------------------------------------------------
-- 4. RESTRICTIVE GUARDRAILS (DEFENSE-IN-DEPTH AGAINST EXISTING PERMISSIVE OR)
-- ----------------------------------------------------------------------------
-- Because permissive policies combine via OR, these AS RESTRICTIVE policies
-- apply ONLY when the caller holds dr_storage_exporter = 'true'.
-- Normal application users evaluate to TRUE (zero behavioral change).
-- DESIGN ONLY — NOT APPROVED FOR PRODUCTION EXECUTION
/*
CREATE POLICY "dr_storage_exporter_restrict_select_scope"
ON storage.objects
AS RESTRICTIVE
FOR SELECT
TO authenticated
USING (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') <> 'true'
  OR bucket_id IN (
    'vault-files',
    'candidate-documents',
    'appointment-letters',
    'grievance-attachments',
    'job-postings',
    'soil-reports',
    'health-cards',
    'workforce-identity',
    'certificates',
    'candidate-docs'
  )
);

CREATE POLICY "dr_storage_exporter_deny_insert"
ON storage.objects
AS RESTRICTIVE
FOR INSERT
TO authenticated
WITH CHECK (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') <> 'true'
);

CREATE POLICY "dr_storage_exporter_deny_update"
ON storage.objects
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') <> 'true'
)
WITH CHECK (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') <> 'true'
);

CREATE POLICY "dr_storage_exporter_deny_delete"
ON storage.objects
AS RESTRICTIVE
FOR DELETE
TO authenticated
USING (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'dr_storage_exporter', 'false') <> 'true'
);
*/

-- ----------------------------------------------------------------------------
-- 5. VERIFICATION & SYNTHETIC TEST QUERIES (DESIGN ONLY)
-- ----------------------------------------------------------------------------
-- Positive: exporter SELECT on each of the 10 approved buckets -> ALLOW
-- Negative: exporter SELECT on unapproved bucket 'other-private' -> DENY (0 rows)
-- Negative: exporter INSERT / UPDATE / DELETE on approved bucket -> DENY (RLS error)
-- Negative: forged user_metadata.dr_storage_exporter = true -> DENY
-- Negative: normal authenticated user without claim -> unaffected by restrictive guards

-- ----------------------------------------------------------------------------
-- 6. ROLLBACK SQL (DESIGN ONLY — NOT APPROVED FOR PRODUCTION EXECUTION)
-- ----------------------------------------------------------------------------
/*
DROP POLICY IF EXISTS "dr_storage_exporter_deny_delete" ON storage.objects;
DROP POLICY IF EXISTS "dr_storage_exporter_deny_update" ON storage.objects;
DROP POLICY IF EXISTS "dr_storage_exporter_deny_insert" ON storage.objects;
DROP POLICY IF EXISTS "dr_storage_exporter_restrict_select_scope" ON storage.objects;
DROP POLICY IF EXISTS "dr_storage_exporter_select_approved_10" ON storage.objects;
-- Plus disable/revoke the dedicated Supabase Auth user via Dashboard/Admin API.
*/
