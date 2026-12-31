# Payment Architecture

## Active Providers Referenced in Codebase

1. **Cashfree Hosted Checkout:** Referenced in `src/careers/lib/cashfreeCheckout.ts` and `src/modules/edp/services/edpPaymentService.ts` (fixed EDP fee constant `₹2,068 INR`).
2. **Razorpay (EDBP Security Deposit / Webhooks):** Implemented on branch `feat/edbp-production-readiness` via `supabase/functions/edbp-razorpay-webhook/index.ts` and `service_role`-only RPC `public.edbp_verify_payment_webhook()`.

## Non-Negotiable Payment Security Rules

- **Never** trust client-side payment status updates or client-supplied amounts.
- **Never** enable sandbox bypasses or hardcoded test secrets (`sig_test`, `sandbox_secret_key`).
- Direct `INSERT`/`UPDATE`/`DELETE` on payment & webhook tables MUST be revoked from `anon` and `authenticated`.
- Webhook signature validation MUST use HMAC-SHA256 with constant-time comparison over the exact raw request body.
- Duplicate/replayed webhook `event_id` values MUST be ignored idempotently without duplicate audit or state transitions.
- Never execute real payment transactions during testing.
