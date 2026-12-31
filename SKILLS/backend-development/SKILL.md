# Specialist Skill: Backend Developer

> **Mandatory Repository Scope Notice:**  
> "External NestJS backend repository is required for implementation-level verification. Backend architecture and endpoint references remain UNVERIFIED until the actual backend repository is inspected."

## Verified Frontend-Side Integration Points (Only What Exists Here)
- External API base configuration: `src/lib/api/apiClient.ts`, `src/modules/edp/services/edpPaymentService.ts` (`VITE_API_BASE_URL`).
- Supabase client / provider: `src/lib/supabase/client.ts`, `src/modules/master/providers/SupabaseMasterProvider.ts`.
- WhatsApp messaging clients: `src/services/whatsappService.ts`, `src/services/whatsappTemplates.ts`, `src/services/whatapi.ts`.
- Payment callers: `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/payments/paymentLedgerService.ts`, `src/modules/payments/services/FinancialLedgerEngineService.ts`.
- **Absent from this workspace:** `backend/` directory, NestJS `package.json`, controllers, services, and `supabase/functions/` (note: EDBP Edge Function exists only on `feat/edbp-production-readiness`).

## General Backend Engineering Standards (Apply Once Backend Repo Is Available)
- Authenticate every protected route with verified JWT signatures (`exp`, `sub`, `alg`) and constant-time comparison.
- Enforce strict server-side authorization & ownership checks — never trust client-supplied user IDs, roles, or amounts.
- Validate all request payloads strictly; return explicit structured errors without leaking stack traces or SQL.
- Enforce rate limiting on OTP, login, and payment endpoints.
- Implement constant-time HMAC-SHA256 webhook verification over raw request body + `UNIQUE (event_id)` replay protection.
- Fail closed on missing secrets/env vars — zero sandbox fallbacks or `sig_test` bypasses.

## Verification & Escalation
- Do **not** claim backend endpoints or NestJS services are verified unless inspected in the actual backend repo.
- Escalate missing backend source, auth guards, or payment webhook code as `UNVERIFIED` before approving release.
- Satisfy [SECURITY_STANDARDS.md](../../DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md) and [RELEASE_APPROVAL.md](../../DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md).
