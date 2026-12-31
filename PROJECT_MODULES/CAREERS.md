# Module: Careers Portal / RMS (`careers.abfindiagov.org`)

- **Paths:** `src/careers/` (portal, admin, dashboard, lib, `__tests__/`).
- **State:** **Deployed** in Production.
- **Core Invariants:**
  - Interview status derives solely from `src/careers/lib/interviewLifecycle.ts` (`present` != `completed`).
  - Slot booking uses atomic `rms_book_interview_slot` RPC (no non-atomic upsert fallback).
  - Payment calls attach JWT headers via `getCandidatePaymentAuthHeaders()`.
- **Known Gap:** Pre-existing CRLF/LF hash mismatch in `src/careers/portal/__tests__/dualLayoutArchitecture.test.mjs`.
