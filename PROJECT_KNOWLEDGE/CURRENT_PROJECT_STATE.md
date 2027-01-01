# Current Project State (`2026-12-31`)

> Live snapshot separated from permanent standards. Status labels strictly distinguish `VERIFIED`, `UNVERIFIED`, `IMPLEMENTED`, `NOT IMPLEMENTED`, `PRODUCTION VERIFIED`, and `NOT PRODUCTION VERIFIED`.

---

## 1. Git Branches & Workstreams

| Workstream | Branch / Tag | Commit SHA | Status |
| :--- | :--- | :--- | :--- |
| **Operational Base** | `main` | `222f5ecf90edbe17d622a3f8d8d5668f6384fec4` | `VERIFIED` (PR #6, PR #7, and PR #8 merged) |
| **DR Final Checkpoint** | `feat/abf-v5-dr-final-checkpoint-20261231` / tag `abf-v5-dr-checkpoint-20261231` | `3bb54fcb39a30b3050083d85fbe3fefc777ae4bf` | `VERIFIED` (45/45 DR tests `PASS`) |
| **EDBP Module** | `feat/edbp-production-readiness` | `d0617d1fbb62208be38f8fb03b64ccf82fc32888` | `IMPLEMENTED` / `NOT PRODUCTION VERIFIED` (Staging deployed; pending webhook test secret & auth JWT bridge; Production `NOT AUTHORIZED`) |
| **Universal Governance** | `main` (merged via PR #8 from `feat/universal-development-governance` @ `289cbab`) | `222f5ecf90edbe17d622a3f8d8d5668f6384fec4` | `VERIFIED` (`16/16` checks, `19/19` negative tests, PR #8 CI green) |

---

## 2. Environments (Masked References Only)

| Environment | Ref Placeholder | Known State | Verification |
| :--- | :--- | :--- | :--- |
| **Production** | `PROD_SUPABASE_REF` | Protected; untouched during governance & baseline refresh | `VERIFIED` (read-only boundary) |
| **Staging** | `STAGING_SUPABASE_REF` | Development/QA target; EDBP Staging migrated; pending test-mode webhook secret & JWT bridge | `VERIFIED` (read-only boundary) |
| **Quarantined** | `QUARANTINED_SUPABASE_REF` | Inactive; permanently blocked | `VERIFIED` (blocked) |

---

## 3. Repository Component Status (This Workspace Only)

| Component | Repository Path(s) | Status |
| :--- | :--- | :--- |
| **Main Website (Under Construction)** | `public-main-domain/`, `src/pages/UnderConstruction.tsx` | `IMPLEMENTED` / `PRODUCTION VERIFIED` (CI Run `53004075844` `PASS` on `222f5ec`) |
| **Careers Portal (RMS)** | `src/careers/` | `IMPLEMENTED` / `PRODUCTION VERIFIED` (429-test suite: `419 pass, 0 fail, 10 SQL-absent skips`; CI Run `53004075966` `PASS` on `222f5ec`) |
| **Universal Governance Framework** | `AGENTS.md`, `DEVELOPMENT_STANDARDS/`, `PROJECT_KNOWLEDGE/`, `QUALITY_GOVERNANCE/`, `SKILLS/`, `scripts/governance*.mjs`, `.github/workflows/governance-ci.yml` | `IMPLEMENTED` / `VERIFIED` (`16/16` checks, `19/19` negative tests, 12-stage workflow, `11/11` Release Gates with Gate 11 `NOT GRANTED`) |
| **MAHA-AGRI Frontend Modules** | `src/modules/` (22 subdirectories) | `IMPLEMENTED` (frontend code only; external NestJS backend `UNVERIFIED`) |
| **Shared Auth & Routing** | `src/lib/auth/`, `src/lib/config/hostnameRouting.ts`, `src/lib/supabase/client.ts` | `IMPLEMENTED` (3 parallel auth stacks; `src/crm/lib/api.ts` hardcoded admin login removed in `0fa7394`) |
| **WhatsApp / OTP Services** | `src/services/whatsappService.ts`, `src/services/whatsappTemplates.ts`, `src/services/whatapi.ts`, `src/careers/components/OTPLoginModal.tsx` | `IMPLEMENTED` (`dummyOtp.ts` strictly gated behind `import.meta.env.DEV && VITE_ENABLE_DUMMY_OTP === 'true'`) |
| **Cashfree / Payment UI** | `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/edp/services/edpPaymentService.ts`, `src/modules/payments/` | `IMPLEMENTED` (live payment flows `NOT PRODUCTION VERIFIED` here) |
| **External NestJS Backend** | *Absent from repository (`backend/` not present)* | `UNVERIFIED` — external repository required |
| **Remote Daily DR Backup** | `.github/workflows/prod-daily-backup.yml` (`cron: '0 21 * * *'` = `02:30 IST` next day) | `IMPLEMENTED`; manual Run #2 verified (`52923747849`); first scheduled cron run `NOT VERIFIED` |
| **EDBP `supabase/` migrations & Edge Function** | Exists only on `feat/edbp-production-readiness`, not on `main` | `NOT IMPLEMENTED` on `main` |

---

## 4. Known Open Gaps

- `scripts/check-typecheck-baseline.mjs` tracks **753** pre-existing repo-wide TypeScript baseline errors (`0` new regressions policy).
- Staging `RAZORPAY_WEBHOOK_SECRET` (test mode) and shared OTP/Auth JWT bridge remain pending before EDBP full live Staging E2E.
- First automatic scheduled DR cron run (`2027-01-01 02:30 IST`) has not yet been empirically observed (`NOT VERIFIED`).
- Offline recovery copies of `BACKUP_ENCRYPTION_KEY` and `%LOCALAPPDATA%\ABF-V5-DR\backup-key.dpapi` remain an owner action item (`BLOCKED`).
- Live deployed build-time `VITE_SUPABASE_URL` value is outside this repository (`UNVERIFIED`).
- Production Auth history prior to the 24-hour Free-plan retention window is unavailable (`UNVERIFIED`).
- Six operational files under `documentation/` contain 27 legacy Supabase references (pending separate authorization).
- `src/careers/portal/__tests__/dualLayoutArchitecture.test.mjs` — **RESOLVED** (byte-for-byte EOL parity pinned via `.gitattributes` and verified on both Windows and Linux CI).
