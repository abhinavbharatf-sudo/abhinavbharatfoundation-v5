# Security Standards (Repository-Specific & Free-Tool Reality)

> Zero-cost policy (₹0): do not add paid security SaaS, paid scanners, or paid SDKs without explicit owner approval.

---

## 1. Repository-Specific Risk Inventory (`VERIFIED` Paths)

| Risk Area | Verified File Path(s) | Required Control | Status |
| :--- | :--- | :--- | :--- |
| **Parallel Auth Stacks** | `src/lib/auth/`, `src/careers/lib/CandidateAuthContext.tsx`, `src/modules/auth/` | Unify session checks; never mix `localStorage` flags (`WebStorageProvider.ts`) with JWT auth | `VERIFIED` risk in repo |
| **Test/Demo Artifacts in `src/`** | `src/pages/WhatsAppOtpTest.tsx`, `src/careers/lib/dummyOtp.ts`, `src/modules/auth/seed/demoAccounts.ts` | Confirm unreachable/disabled in Production builds; gate behind dev-only flags | Prod reachability `UNVERIFIED` |
| **Client Payment & Ledger Surfaces** | `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/edp/services/edpPaymentService.ts`, `src/modules/payments/` | Attach verified JWT headers; never trust client-side payment status or amounts | Backend verification `UNVERIFIED` |
| **Razorpay References in `src/`** | `src/careers/lib/cashfreeCheckout.ts`, `src/careers/lib/types.ts`, `src/modules/farmer/Farmer360Workspace.tsx`, `src/modules/master/components/MasterDataManager.tsx`, `src/modules/master/db/002_create_mdm_master_tables.sql`, `src/modules/portal/MahaAgriEnterpriseAdminPortal.tsx`, `src/pages/staff/StaffDashboard.tsx` | Enforce constant-time HMAC-SHA256 webhook checks + `UNIQUE (event_id)` replay protection server-side | Server code `UNVERIFIED` in this repo |
| **External API Client** | `src/lib/api/apiClient.ts`, `src/modules/edp/services/edpPaymentService.ts` (`VITE_API_BASE_URL`) | Enforce HTTPS, strict error handling, zero secrets in `VITE_*` | Backend endpoints `UNVERIFIED` |
| **WhatsApp / OTP Messaging** | `src/services/whatsappService.ts`, `src/services/whatsappTemplates.ts`, `src/services/whatapi.ts`, `src/careers/components/OTPLoginModal.tsx` | Rate limit OTP requests, mask phone numbers/OTPs in logs, never hardcode API keys | Rate limiting `UNVERIFIED` |
| **Supabase Project Refs** | Governance docs & DR scripts | Use placeholders in Markdown; enforce allowlists/blocklists in executable scripts | `VERIFIED` policy |

---

## 2. Mandatory Coding & Security Controls

1. **Access Control:** Check `auth.uid()` and RBAC (`src/lib/auth/guards.tsx`, `src/lib/auth/rbac.ts`) on every privileged action.
2. **RLS & SQL Safety:** Parameterized queries / Supabase query builder only; RLS enabled with `USING` + `WITH CHECK`; `SET search_path = public, pg_temp` on `SECURITY DEFINER` routines.
3. **XSS / CSRF / SSRF:** No `dangerouslySetInnerHTML` with untrusted data; strict URL allowlists; HTTPS only; no `eval` or unsafe shell interpolation.
4. **File Uploads:** Validate MIME type, extension, size, and private storage paths; sanitize filenames.
5. **Secrets & PII:** Zero `.env`, private keys, tokens, DPAPI vaults, or DB dumps in Git. Mask names, mobiles, emails, and IDs in reports/screenshots.
6. **Payments & Webhooks:** Server-side verification only; constant-time HMAC-SHA256 over raw body; `service_role`-only settlement RPCs; zero `sandbox_secret_key` / `sig_test` bypasses.

---

## 3. Free Security Tool Availability Matrix (Phase 1 Verified — No Installs Performed)

| Tool | License / Cost | Local Windows Status | Executable | Tested? | Adoption Status |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **`npm audit`** | Built-in npm / ₹0 | **Installed and verified** (`npm` present, `package-lock.json` present) | Yes | `NOT TESTED` | Available immediately (advisory) |
| **Gitleaks** | MIT / ₹0 | **Not installed** | No | `NOT TESTED` | Proposed for future CI PR |
| **Trivy** | Apache-2.0 / ₹0 | **Not installed** | No | `NOT TESTED` | Proposed for future CI PR |
| **OSV-Scanner** | Apache-2.0 / ₹0 | **Not installed** | No | `NOT TESTED` | Proposed for future CI PR |
| **Semgrep CE** | LGPL-2.1 / ₹0 | **Not installed** | No | `NOT TESTED` | **Compatibility unverified** / proposed |
| **ESLint security rules** (`eslint-plugin-security`) | MIT / ₹0 | **Not installed** (absent from `package.json`) | No | `NOT TESTED` | **Compatibility unverified** with ESLint `^9.9.1` |

Do not install tools blindly or claim an untested tool is working. See [SECURITY_GATE_POLICY.md](../QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md) for release-blocking rules.
