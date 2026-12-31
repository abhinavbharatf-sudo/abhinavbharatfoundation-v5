# EDBP Production Readiness & Staging Validation Guide

**Branch:** `feat/edbp-production-readiness`  
**Base (`main`):** `44c4a8d`  
**Status:** `CODE, SQL MIGRATION, EDGE FUNCTION & AUTOMATED TESTS COMPLETE — PENDING SEPARATELY AUTHORIZED STAGING VALIDATION`

---

## 1. Blockers Resolved in Code & SQL

### A. Strict Row Level Security (RLS) — All 11 EDBP Tables
- Migration: `supabase/migrations/20261231170000_exclusive_district_business_partner_module.sql`
- `ENABLE ROW LEVEL SECURITY` enabled on all 11 tables (`edbp_district_capacities`, `edbp_information_acceptances`, `edbp_applications`, `edbp_meeting_slots`, `edbp_meeting_bookings`, `edbp_evaluations`, `edbp_documents`, `edbp_payments`, `edbp_payment_webhook_events`, `edbp_onboarding_tasks`, `edbp_workflow_audit_logs`).
- Strict `user_id = auth.uid()` ownership isolation (zero phone-based `OR` bypasses).
- `WITH CHECK` enforced on applicant `UPDATE` policies; `DELETE` restricted to `is_edbp_management()`.
- Direct writes to `edbp_payments`, `edbp_payment_webhook_events`, and `edbp_workflow_audit_logs` revoked from `anon` and `authenticated`.
- Isolated rollback script: `supabase/migrations/rollback_20261231170000_exclusive_district_business_partner_module.sql` (drops strictly `edbp_*`, `trg_edbp_*`, `is_edbp_*`).

### B. Atomic Concurrency-Safe Slot Booking
- PostgreSQL RPC: `public.edbp_book_meeting_slot(p_application_id, p_slot_id, p_notes)`.
- Exclusive row-level lock (`SELECT ... FROM public.edbp_meeting_slots WHERE id = p_slot_id FOR UPDATE`).
- NULL-safe ownership enforcement (`auth.uid() IS NULL` rejected; `v_app.user_id IS NULL OR v_app.user_id IS DISTINCT FROM v_user_id` rejected).
- Idempotent re-booking, rescheduling slot reconciliation, and `authenticated`-only `EXECUTE` grant.
- Client API (`src/edbp/api.ts`) delegates exclusively to the atomic RPC with zero non-atomic upsert fallback.

### C. Razorpay Webhook Cryptographic Security & Idempotency
- Edge Function: `supabase/functions/edbp-razorpay-webhook/index.ts`.
- Web Crypto `HMAC-SHA256` signature check over raw body with constant-time byte comparison (`timingSafeEqualBytes`).
- Fails closed on missing `RAZORPAY_WEBHOOK_SECRET`, missing `x-razorpay-signature`, malformed JSON, or invalid signature.
- Zero sandbox fallbacks or `sig_test` bypasses.
- Delegates to `service_role`-only RPC `public.edbp_verify_payment_webhook()` with `UNIQUE (event_id)` replay protection.

---

## 2. Separately Authorized Staging Validation Steps (NOT YET EXECUTED)

1. Apply `supabase/migrations/20261231170000_exclusive_district_business_partner_module.sql` on Staging (`vlpschmvotaunsxcunnn`) after owner approval.
2. Deploy `supabase/functions/edbp-razorpay-webhook` to Staging and configure `RAZORPAY_WEBHOOK_SECRET` in Staging Edge Function secrets.
3. Complete the shared Careers + EDBP Supabase Auth OTP session bridge (preserving existing `whatsapp/index.ts` and Careers login flow).
4. Execute live Staging E2E tests (applicant RLS, concurrent slot booking under real Postgres locks, and Razorpay test-mode webhook replay test).
5. Only after Staging sign-off: wire public `DistrictPartnerLanding.tsx` to the live EDBP flow.
