# Module: Exclusive District Business Partner (EDBP)

- **Branch:** `feat/edbp-production-readiness` @ `d0617d1fbb62208be38f8fb03b64ccf82fc32888` (NOT yet merged to `main`).
- **State:** **Implemented / Tested (41/41 PASS) / Staging Deployed** (`vlpschmvotaunsxcunnn`).
- **Components:** 11 RLS-protected tables, 26 policies, 6 `SECURITY DEFINER` routines, 2 integrity triggers, Deno Edge Function `edbp-razorpay-webhook` (v1, ACTIVE), workflow engine, atomic slot API, and Razorpay verifier.
- **Remaining Blockers:** Staging `RAZORPAY_WEBHOOK_SECRET` (test mode), shared OTP/Auth JWT bridge, live authenticated E2E, and separate Production approval.
