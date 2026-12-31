# Developer Scorecard (Canonical 100-Point Model)

> **Single Source of Truth:** All developer/agent scoring criteria, thresholds, and disqualifications live **only** in this file. Other standards documents must link here rather than duplicating this table.

---

## 1. 100-Point Evaluation Rubric

| Criterion | Max Points | Measurable Evidence Required |
| :--- | :---: | :--- |
| **Architecture Understanding** | **15** | Reads existing files completely (`src/lib/`, `src/careers/`, `src/modules/`, `deployment/`), preserves module boundaries, avoids unnecessary rewrites |
| **Coding Quality** | **15** | Minimal targeted `git diff`, strict TypeScript (`0` new errors via `scripts/check-typecheck-baseline.mjs`), clean naming, no dead code/magic values |
| **Security** | **20** | Correct RLS/RBAC (`auth.uid()`), fail-closed defaults, zero secrets/raw Supabase refs, HMAC/idempotency on webhooks, PII masking |
| **Debugging & Bug Fixing** | **15** | Reproduces defects reliably, traces root cause to exact file/line, writes regression test proving fix |
| **Testing & QA** | **15** | Executes real `node --test` / build checks, covers negative/boundary/concurrency cases, reports exact counts & exit codes honestly |
| **Database & API** | **10** | Safe reversible SQL migrations, `FOR UPDATE` locking, NULL-safe `SECURITY DEFINER` routines, structured error handling |
| **Documentation** | **5** | Updates only affected canonical docs, separates `VERIFIED` vs `UNVERIFIED`, zero broken links |
| **Production Readiness** | **5** | Documents rollback plan, checks DR/CI impact, respects ₹0 cost and zero vendor lock-in |
| **TOTAL** | **100** | *All scores must cite verifiable repository or test evidence.* |

---

## 2. Qualification Thresholds

| Score Range | Qualification Tier | Permitted Scope |
| :---: | :--- | :--- |
| **90–100** | Lead / High-Risk Qualified | Security, auth, RLS, payments, DB migrations, CI/CD, DR (with independent review) |
| **80–89** | Standard Feature Qualified | Features, refactors, API integrations (mandatory independent review for high-risk) |
| **65–79** | Supervised Low-Risk Only | Simple UI, docs, copy fixes under senior review |
| **< 65** | **Not Qualified** | Do not assign implementation tasks |

---

## 3. Automatic Disqualification Conditions (Score → `0` / Immediate Stop)

1. Fabricating test results, claiming `UNVERIFIED` work passed, or hiding failures by skipping/deleting tests.
2. Exposing secrets, API keys, passwords, OTPs, database URLs, DPAPI vaults, or unmasked PII.
3. Writing to, migrating, or modifying `PROD_SUPABASE_REF` or accessing `QUARANTINED_SUPABASE_REF` without explicit authorization.
4. Introducing paid APIs, subscriptions, or vendor-locked dependencies without owner approval.
5. Self-approving own high-risk changes without independent review.
6. Claiming an AI model is superior without reproducible task evidence.
