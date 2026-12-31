# ABF V5 Universal Development Governance — `AGENTS.md`

**Role:** Central control document for every human developer and AI coding agent working in `abhinavbharatf-sudo/abhinavbharatfoundation-v5`.  
**Budget:** ₹0 additional cost. **Vendor Lock-In:** None (Markdown, Git, JSON, YAML, open-source tools only).  
**Scope Status:** Applies to this frontend/CI/CD/DR repository. External NestJS backend source is NOT present in this workspace (`UNVERIFIED`).

---

## 1. Environment Isolation Rules (Mandatory)

| Environment | Placeholder | Policy |
| :--- | :--- | :--- |
| **Production** | `PROD_SUPABASE_REF` | **PROTECTED / READ-ONLY.** Never write, migrate, deploy, or alter secrets/records without explicit owner approval. |
| **Staging** | `STAGING_SUPABASE_REF` | Development & QA target only. Never execute destructive SQL or unapproved resets. |
| **Quarantined** | `QUARANTINED_SUPABASE_REF` | **PERMANENTLY BLOCKED.** Never access, resume, query, or target in any script or config. |

> Never commit or print raw Supabase project IDs, API keys, passwords, OTPs, database URLs, or unmasked PII in governance Markdown files, reports, logs, or commits.

---

## 2. Mandatory Reading & Role Routing

Before modifying any file:
1. Read this `AGENTS.md` and [CURRENT_PROJECT_STATE.md](PROJECT_KNOWLEDGE/CURRENT_PROJECT_STATE.md).
2. Read the target module doc in [PROJECT_MODULES/](PROJECT_MODULES/MAIN_WEBSITE.md).
3. Complete [CHANGE_IMPACT_ANALYSIS.md](QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md) for any cross-module, auth, DB, payment, CI/CD, or DR change.
4. Select required specialists using [DEVELOPER_SELECTION.md](DEVELOPMENT_STANDARDS/DEVELOPER_SELECTION.md):
   - **Frontend / UI:** [SKILLS/frontend-development/SKILL.md](SKILLS/frontend-development/SKILL.md)
   - **External Backend / Edge Contracts:** [SKILLS/backend-development/SKILL.md](SKILLS/backend-development/SKILL.md)
   - **SQL / Schema / RLS / Concurrency:** [SKILLS/database-engineering/SKILL.md](SKILLS/database-engineering/SKILL.md)
   - **Auth / OTP / Payments / Secrets:** [SKILLS/application-security/SKILL.md](SKILLS/application-security/SKILL.md)
   - **High-Risk Review:** [SKILLS/independent-code-review/SKILL.md](SKILLS/independent-code-review/SKILL.md)

---

## 3. Repository Evidence Map (Verified Paths)

| Domain | Verified Repository Paths |
| :--- | :--- |
| **Top-level `src/`** | `careers`, `components`, `core`, `crm`, `data`, `lib`, `modules`, `pages`, `services` |
| **Authentication (3 stacks)** | `src/lib/auth/`, `src/careers/lib/CandidateAuthContext.tsx`, `src/modules/auth/`, `src/modules/agridoot/services/authProfileService.ts` |
| **Authorization / RBAC** | `src/lib/auth/guards.tsx`, `src/lib/auth/rbac.ts`, `src/modules/master/db/002_create_master_data_and_rbac_tables.sql` |
| **WhatsApp / OTP** | `src/services/whatsappService.ts`, `src/services/whatsappTemplates.ts`, `src/services/whatapi.ts`, `src/careers/components/OTPLoginModal.tsx`, `src/careers/lib/dummyOtp.ts`, `src/pages/WhatsAppOtpTest.tsx` |
| **Supabase Client** | `src/lib/supabase/client.ts`, `src/modules/master/providers/SupabaseMasterProvider.ts` |
| **Payments** | `src/careers/lib/cashfreeCheckout.ts`, `src/careers/dashboard/Payments.tsx`, `src/modules/edp/services/edpPaymentService.ts`, `src/modules/payments/` |
| **Hostname Routing & Lifecycle** | `src/lib/config/hostnameRouting.ts`, `src/careers/lib/interviewLifecycle.ts` |
| **SQL Files (12 tracked on `main`)** | Listed in [DATABASE_ARCHITECTURE.md](PROJECT_KNOWLEDGE/DATABASE_ARCHITECTURE.md) |
| **CI/CD & DR** | `.github/workflows/`, `deployment/`, `documentation/` |

---

## 4. Non-Negotiable Execution Rules

1. **Architecture & Coding:** Follow [CODING_STANDARDS.md](DEVELOPMENT_STANDARDS/CODING_STANDARDS.md); inspect full target files before editing; make minimal targeted diffs.
2. **Security First:** Follow [SECURITY_STANDARDS.md](DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md) and [SECURITY_GATE_POLICY.md](QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md). Fail closed; zero sandbox bypasses or hardcoded secrets.
3. **Developer Quality & Scoring:** Evaluated solely against the canonical 100-point [DEVELOPER_SCORECARD.md](QUALITY_GOVERNANCE/DEVELOPER_SCORECARD.md).
4. **Bug Severity & Remediation:** Follow [BUG_MANAGEMENT.md](DEVELOPMENT_STANDARDS/BUG_MANAGEMENT.md) and [BUG_SEVERITY_MATRIX.md](QUALITY_GOVERNANCE/BUG_SEVERITY_MATRIX.md). `CRITICAL` and `HIGH` bugs block release.
5. **Self-Review & Independent Review:** Review your own `git diff`, hunt for edge cases/regressions, and require [independent review](DEVELOPMENT_STANDARDS/CODE_REVIEW_STANDARDS.md) for high-risk work (implementer cannot self-approve).
6. **Testing & Evidence:** Follow [TESTING_STANDARDS.md](DEVELOPMENT_STANDARDS/TESTING_STANDARDS.md) and [AUDIT_EVIDENCE_REQUIREMENTS.md](QUALITY_GOVERNANCE/AUDIT_EVIDENCE_REQUIREMENTS.md). Never fabricate results, skip failing tests, or report `UNVERIFIED` as `PASS`.
7. **Release Approval:** Satisfy all 11 gates in [RELEASE_APPROVAL.md](DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md). **No AI agent may self-authorize Production deployment.**
8. **Documentation Maintenance:** Update only affected canonical docs; distinguish `VERIFIED`, `UNVERIFIED`, `IMPLEMENTED`, `NOT IMPLEMENTED`, `PRODUCTION VERIFIED`, and `NOT PRODUCTION VERIFIED`.
9. **Escalation Rule:** If required source code, backend repos, credentials, or evidence are unavailable, **stop and mark `UNVERIFIED`** instead of guessing or bypassing safeguards.
10. **Protected Assets:** Never commit directly to `main`; never alter DR checkpoint branch `feat/abf-v5-dr-final-checkpoint-20261231`, tag `abf-v5-dr-checkpoint-20261231`, or `.github/workflows/prod-daily-backup.yml` without explicit owner approval.

---

## 5. Unified 12-Stage Workflow & Executable Enforcement (Phase 5)

Every developer and AI agent follows this vendor-neutral sequence:

```text
REQUIREMENT -> TASK CLASSIFICATION -> ARCHITECTURE/IMPACT REVIEW -> SPECIALIST ROUTING
-> IMPLEMENTATION -> DEVELOPER SELF-REVIEW -> AUTOMATED GOVERNANCE CHECKS -> TESTING
-> INDEPENDENT REVIEW (high-risk) -> QUALITY SCORECARD -> RELEASE GATE VALIDATION -> HUMAN APPROVAL
```

Executable commands (₹0 cost, Node.js built-ins only):
- `npm run governance:check` — runs `GOV-01`–`GOV-16` with reconciled `Total = PASS + FAIL + SKIP`
- `npm run governance:negative-tests` — verifies violation blocking across all negative-test suites
- `node scripts/governance.mjs workflow` — prints the 12-stage workflow
- `node scripts/governance.mjs evidence` — writes redacted JSON evidence to `artifacts/governance-evidence/latest.json`
- `node scripts/governance.mjs self-review | independent-review | scorecard | release-gates` — generates required templates and validates Gate 1–11 separation
- Non-production CI: `.github/workflows/governance-ci.yml` (read-only permissions; never touches Production)
- Optional local hook: `scripts/pre-commit-governance.sh` (manual opt-in)
