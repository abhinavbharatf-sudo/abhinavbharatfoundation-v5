# Specialist Skill: Frontend Developer

## Scope & Real Repository Surface
- **Stack (`package.json`):** React `^18.3.1`, TypeScript `^5.5.3`, Vite `^5.4.2`, Tailwind CSS `^3.4.1`, React Router `^7.18.1`, Framer Motion `^12.42.2`, Lucide React `^0.344.0`, ESLint `^9.9.1`.
- **Verified Directories:** `src/careers/`, `src/components/`, `src/lib/`, `src/modules/`, `src/pages/`, `public-main-domain/`.
- **Key High-Sensitivity Files:** `src/lib/config/hostnameRouting.ts`, `src/lib/auth/AuthContext.tsx`, `src/careers/lib/CandidateAuthContext.tsx`, `src/careers/lib/interviewLifecycle.ts`, `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/edp/services/edpPaymentService.ts`, `src/pages/WhatsAppOtpTest.tsx`, `src/careers/lib/dummyOtp.ts`.

## Pre-Development Checklist
- Read [AGENTS.md](../../AGENTS.md) and target module doc (`PROJECT_MODULES/`).
- Inspect the full target component and shared layout before editing.
- Verify hostname routing (`main` Under Construction vs `careers` portal vs `partners` planned).
- Never assume an external `VITE_API_BASE_URL` endpoint works — verify contract or mark `UNVERIFIED`.

## Implementation & Security Rules
- Strict TypeScript typing; zero new errors above `scripts/check-typecheck-baseline.mjs`.
- Preserve `interviewLifecycle.ts` as single source of truth (`present` ≠ `completed`).
- Never store secrets in `VITE_*` variables or rely on `localStorage` flags (`WebStorageProvider.ts`) for auth authorization.
- Never trust client-side payment verification or alter fixed server-enforced fee logic.
- Avoid `dangerouslySetInnerHTML` on untrusted data; sanitize dynamic URLs/inputs.

## Real Failure Modes in This Repo
- Editing `src/components/layout/Header.tsx` or `original-header/Header.tsx` breaks `src/careers/portal/__tests__/dualLayoutArchitecture.test.mjs` hash checks.
- Exposing test/demo artifacts (`src/pages/WhatsAppOtpTest.tsx`, `src/careers/lib/dummyOtp.ts`, `src/modules/auth/seed/demoAccounts.ts`) in Production bundles.
- Breaking mobile vs. desktop layout across `1366×768` and `1150×768` viewports.

## Verification & Definition of Done
- Run `node --test src/careers/portal/__tests__/*.test.mjs` (when Careers touched), `node scripts/check-typecheck-baseline.mjs`, and `npm run build`.
- Provide exact commands, exit codes, and changed file paths.
- Satisfy [RELEASE_APPROVAL.md](../../DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md) and [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md).
- Escalate any change affecting shared auth, OTP, payments, or hostname routing to Security + Independent Review.
