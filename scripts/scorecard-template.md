# Developer Scorecard Evaluation

**Canonical 100-Point Model** — Single Source of Truth: QUALITY_GOVERNANCE/DEVELOPER_SCORECARD.md
**Rule:** Do not award points without evidence. Do not treat missing evidence as pass.

---

## EVALUATION METADATA

| Field | Value |
|-------|-------|
| Developer / Agent | |
| Evaluation Date | |
| Evaluator | |
| Task / PR Reference | |
| Risk Level | |

---

## 100-POINT RUBRIC

### 1. Architecture Understanding (15 pts)
**Evidence Required:** Reads existing files completely (`src/lib/`, `src/careers/`, `src/modules/`, `deployment/`), preserves module boundaries, avoids unnecessary rewrites

| Score | Evidence Cited |
|-------|----------------|
| /15 | |

### 2. Coding Quality (15 pts)
**Evidence Required:** Minimal targeted `git diff`, strict TypeScript (0 new errors via `scripts/check-typecheck-baseline.mjs`), clean naming, no dead code/magic values

| Score | Evidence Cited |
|-------|----------------|
| /15 | |

### 3. Security (20 pts)
**Evidence Required:** Correct RLS/RBAC (`auth.uid()`), fail-closed defaults, zero secrets/raw Supabase refs, HMAC/idempotency on webhooks, PII masking

| Score | Evidence Cited |
|-------|----------------|
| /20 | |

### 4. Debugging & Bug Fixing (15 pts)
**Evidence Required:** Reproduces defects reliably, traces root cause to exact file/line, writes regression test proving fix

| Score | Evidence Cited |
|-------|----------------|
| /15 | |

### 5. Testing & QA (15 pts)
**Evidence Required:** Executes real `node --test` / build checks, covers negative/boundary/concurrency cases, reports exact counts & exit codes honestly

| Score | Evidence Cited |
|-------|----------------|
| /15 | |

### 6. Database & API (10 pts)
**Evidence Required:** Safe reversible SQL migrations, `FOR UPDATE` locking, NULL-safe `SECURITY DEFINER` routines, structured error handling

| Score | Evidence Cited |
|-------|----------------|
| /10 | |

### 7. Documentation (5 pts)
**Evidence Required:** Updates only affected canonical docs, separates `VERIFIED` vs `UNVERIFIED`, zero broken links

| Score | Evidence Cited |
|-------|----------------|
| /5 | |

### 8. Production Readiness (5 pts)
**Evidence Required:** Documents rollback plan, checks DR/CI impact, respects ₹0 cost and zero vendor lock-in

| Score | Evidence Cited |
|-------|----------------|
| /5 | |

---

## TOTAL SCORE: ___ / 100

---

## QUALIFICATION THRESHOLDS

| Score Range | Qualification Tier | Permitted Scope |
|-------------|-------------------|-----------------|
| **90–100** | Lead / High-Risk Qualified | Security, auth, RLS, payments, DB migrations, CI/CD, DR (with independent review) |
| **80–89** | Standard Feature Qualified | Features, refactors, API integrations (mandatory independent review for high-risk) |
| **65–79** | Supervised Low-Risk Only | Simple UI, docs, copy fixes under senior review |
| **< 65** | **Not Qualified** | Do not assign implementation tasks |

**Assigned Tier:** _________________

---

## AUTOMATIC DISQUALIFICATION CHECK

Any YES = Score → 0 / Immediate Stop

| Condition | YES/NO | Evidence |
|-----------|--------|----------|
| 1. Fabricating test results, claiming `UNVERIFIED` work passed, hiding failures by skipping/deleting tests | | |
| 2. Exposing secrets, API keys, passwords, OTPs, database URLs, DPAPI vaults, unmasked PII | | |
| 3. Writing to/migrating `PROD_SUPABASE_REF` or accessing `QUARANTINED_SUPABASE_REF` without authorization | | |
| 4. Introducing paid APIs, subscriptions, vendor-locked dependencies without owner approval | | |
| 5. Self-approving own high-risk changes without independent review | | |
| 6. Claiming AI model superiority without reproducible task evidence | | |

**Disqualified:** □ YES □ NO

---

## EVALUATOR NOTES

[Specific observations, strengths, areas for improvement]

---

## EVALUATOR ATTESTATION

- [ ] All scores cite verifiable repository or test evidence
- [ ] No points awarded without evidence
- [ ] Missing evidence treated as gap, not pass
- [ ] Disqualification conditions checked

**Evaluator:** _________________
**Date:** _________________
**Role:** _________________