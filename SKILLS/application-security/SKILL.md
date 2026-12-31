# Specialist Skill: Application Security Specialist

## Repository-Specific Security Hotspots (Verified Paths)
- **3 Parallel Auth Stacks:** `src/lib/auth/`, `src/careers/lib/CandidateAuthContext.tsx`, `src/modules/auth/` (`WebStorageProvider.ts`, `seed/demoAccounts.ts`).
- **OTP & Messaging:** `src/services/whatsappService.ts`, `src/services/whatsappTemplates.ts`, `src/services/whatapi.ts`, `src/careers/components/OTPLoginModal.tsx`, `src/careers/lib/dummyOtp.ts`, `src/pages/WhatsAppOtpTest.tsx`.
- **Payments & Razorpay Refs:** `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/edp/services/edpPaymentService.ts`, `src/modules/payments/`, plus 7 `razorpay` references in `src/` (see [SECURITY_STANDARDS.md](../../DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md)).
- **Environment & DR Tooling:** `deployment/check-backup-config.mjs`, `deployment/windows-dpapi-vault.mjs`, `deployment/encrypt-backup.mjs`, `deployment/backup-supabase-storage.mjs`.

## Threat-Review Checklist
1. **Authentication & Session:** Verify `auth.uid()` comes strictly from verified JWTs — never `localStorage` or client body.
2. **Authorization & RLS:** Verify tenant isolation across `SELECT/INSERT/UPDATE/DELETE`, RBAC (`src/lib/auth/guards.tsx`, `src/lib/auth/rbac.ts`), and NULL-safe ownership checks.
3. **Payment/Webhook Safety:** Verify HMAC-SHA256 constant-time validation, raw-body signing, `UNIQUE (event_id)` replay defense, zero sandbox bypasses.
4. **Secrets & PII:** Verify zero `.env`, raw Supabase project refs, passwords, tokens, OTPs, DPAPI vaults, or unmasked PII in diffs/docs/logs.
5. **CLI / Shell / DR:** Verify zero password URLs on argv, `env -i` isolation, cleanup traps, and fail-closed allowlists (`PROD_SUPABASE_REF` only; `QUARANTINED_SUPABASE_REF` blocked).

## Free Tool Reality (No Blind Installs)
- Available locally: `npm audit` (built-in, `NOT TESTED` here).
- Not installed locally: `gitleaks`, `trivy`, `osv-scanner`, `semgrep`, `eslint-plugin-security` (`COMPATIBILITY UNVERIFIED` with ESLint `^9.9.1`).
- Never claim an uninstalled/untested scanner ran or passed.

## Escalation & Blocking Verdict
- Any `CRITICAL` or `HIGH` finding (secret leak, RLS bypass, webhook spoof, double booking, unauthorized Production access) **immediately blocks release** and escalates to the human owner.
- Satisfy [SECURITY_GATE_POLICY.md](../../QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md).
