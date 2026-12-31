# API Architecture

## Patterns Used in This Repository

1. **Supabase PostgREST & RPC:** Direct typed client queries gated by RLS; atomic mutations execute through `SECURITY DEFINER` PostgreSQL RPCs (e.g., `rms_book_interview_slot`, `edbp_book_meeting_slot`).
2. **Supabase Edge Functions (Deno):** Used for privileged operations requiring secrets (`admin-provision-staff`, `whatsapp`, `edbp-razorpay-webhook`).
3. **External Backend Endpoints (Configurable via `VITE_API_BASE_URL`):** Referenced by `src/modules/edp/services/edpPaymentService.ts` and Careers payment helpers.

## Mandatory Rules

- Fail closed on missing auth headers or secrets.
- Validate request method, content type, schema, and bounds on every endpoint.
- Return structured JSON with explicit error codes; never leak stack traces, SQL details, or secrets.
- Enforce idempotency keys on payment/webhook and booking endpoints.

See [API_DEVELOPMENT_STANDARDS.md](../DEVELOPMENT_STANDARDS/API_DEVELOPMENT_STANDARDS.md).
