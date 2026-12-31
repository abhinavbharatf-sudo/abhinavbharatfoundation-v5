# Current Project State (`2026-12-31`)

> Live snapshot separated from permanent standards. Status labels strictly distinguish `VERIFIED`, `UNVERIFIED`, `IMPLEMENTED`, `NOT IMPLEMENTED`, `PRODUCTION VERIFIED`, and `NOT PRODUCTION VERIFIED`.

---

## 1. Git Branches & Workstreams

| Workstream | Branch / Tag | Commit SHA | Status |
| :--- | :--- | :--- | :--- |
| **Operational Base** | `main` | `44c4a8d` | `VERIFIED` (PR #6 & PR #7 merged) |
| **DR Final Checkpoint** | `feat/abf-v5-dr-final-checkpoint-20261231` / tag `abf-v5-dr-checkpoint-20261231` | `3bb54fcb39a30b3050083d85fbe3fefc777ae4bf` | `VERIFIED` (45/45 DR tests `PASS` prior session) |
| **EDBP Module** | `feat/edbp-production-readiness` | `d0617d1fbb62208be38f8fb03b64ccf82fc32888` | `IMPLEMENTED` / `NOT PRODUCTION VERIFIED` (Staging migrated; pending webhook secret & auth bridge) |
| **Universal Governance** | `feat/universal-development-governance` | Phase 2 rebuild (unpushed) | `IMPLEMENTED` (docs-only; pending human review) |

---

## 2. Environments (Masked References Only)

| Environment | Ref Placeholder | Known State | Verification |
| :--- | :--- | :--- | :--- |
| **Production** | `PROD_SUPABASE_REF` | Protected; untouched during governance work | `VERIFIED` (read-only boundary) |
| **Staging** | `STAGING_SUPABASE_REF` | Development/QA target; untouched during governance work | `VERIFIED` (read-only boundary) |
| **Quarantined** | `QUARANTINED_SUPABASE_REF` | Inactive; permanently blocked | `VERIFIED` (blocked) |

---

## 3. Repository Component Status (This Workspace Only)

| Component | Repository Path(s) | Status |
| :--- | :--- | :--- |
| **Main Website (Under Construction)** | `public-main-domain/`, `src/pages/UnderConstruction.tsx` | `IMPLEMENTED` / `PRODUCTION VERIFIED` (`UNVERIFIED` live in Phase 2 read-only scope) |
| **Careers Portal (RMS)** | `src/careers/` | `IMPLEMENTED` (39 test files in `src/careers/portal/__tests__/`) |
| **MAHA-AGRI Frontend Modules** | `src/modules/` (22 subdirectories) | `IMPLEMENTED` (frontend code only; backend APIs `UNVERIFIED`) |
| **Shared Auth & Routing** | `src/lib/auth/`, `src/lib/config/hostnameRouting.ts`, `src/lib/supabase/client.ts` | `IMPLEMENTED` / 3 parallel auth stacks require future consolidation |
| **WhatsApp / OTP Services** | `src/services/whatsappService.ts`, `src/services/whatsappTemplates.ts`, `src/services/whatapi.ts`, `src/careers/components/OTPLoginModal.tsx` | `IMPLEMENTED` (`src/pages/WhatsAppOtpTest.tsx` & `src/careers/lib/dummyOtp.ts` present — prod reachability `UNVERIFIED`) |
| **Cashfree / Payment UI** | `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/edp/services/edpPaymentService.ts`, `src/modules/payments/` | `IMPLEMENTED` (live payment flows `NOT PRODUCTION VERIFIED` here) |
| **External NestJS Backend** | *Absent from repository (`backend/` not present)* | `UNVERIFIED` — external repository required |
| **Remote Daily DR Backup** | `.github/workflows/prod-daily-backup.yml` (`cron: '0 21 * * *'`) | `IMPLEMENTED`; manual Run #2 verified prior session; first scheduled cron run `NOT VERIFIED` |
| **EDBP `supabase/` migrations & Edge Function** | Exists only on `feat/edbp-production-readiness`, not on `main` | `NOT IMPLEMENTED` on `main` |

---

## 4. Known Open Gaps

- `src/careers/portal/__tests__/dualLayoutArchitecture.test.mjs` has a pre-existing CRLF/LF hash mismatch on `original-header/Header.tsx`.
- `scripts/check-typecheck-baseline.mjs` tracks pre-existing repo-wide TypeScript baseline issues (`0` new regressions policy).
- Staging `RAZORPAY_WEBHOOK_SECRET` (test mode) and shared OTP/Auth JWT bridge remain pending before EDBP full live Staging E2E.
- First automatic scheduled DR cron run has not yet been empirically observed.
- Offline recovery copies of encryption keys remain an owner action item.
