# Mandatory Self-Review Checklist

**Instructions:** Complete every section before considering work complete.
Be specific. Reference exact files, line numbers, commands, and evidence.
Mark sections as N/A only with explicit justification.

---

## 1. SCOPE OF CHANGES

### Objective
[What problem does this change solve? What is the intended outcome?]

### Files Changed
[List every file modified, created, or deleted with paths relative to repo root]

| File | Change Type | Description |
|------|-------------|-------------|
|      | CREATE/UPDATE/DELETE |             |

### Lines Changed (git diff --stat)
```
[paste output of `git diff --stat`]
```

---

## 2. ARCHITECTURE IMPACT

### Modules Affected
- [ ] Main Website (`public-main-domain/`, `src/pages/`)
- [ ] Careers Portal (`src/careers/`)
- [ ] MAHA-AGRI Frontend Modules (`src/modules/`)
- [ ] Shared Auth & Routing (`src/lib/auth/`, `src/lib/config/`)
- [ ] WhatsApp/OTP Services (`src/services/`)
- [ ] Payments (`src/careers/lib/`, `src/modules/payments/`)
- [ ] CI/CD & DR (`deployment/`, `.github/workflows/`)
- [ ] Governance Documentation (this branch)
- [ ] NONE - Documentation only

### Architecture Boundaries Preserved?
- [ ] Yes - No cross-module coupling introduced
- [ ] Yes - Existing patterns followed (SOLID, DRY, KISS)
- [ ] No - Explain: _________________

### New Dependencies Added?
- [ ] No new dependencies
- [ ] Yes - List with justification: _________________

---

## 3. SECURITY IMPACT

### Security Checklist
- [ ] No secrets, API keys, passwords, OTPs, or tokens exposed
- [ ] No raw Supabase project references (must use masked placeholders only)
- [ ] All Supabase references use masked placeholders (`PROD_SUPABASE_REF`, `STAGING_SUPABASE_REF`, `QUARANTINED_SUPABASE_REF`)
- [ ] No PII (names, mobiles, emails, IDs) in logs, docs, or commits
- [ ] RLS/RBAC not bypassed or weakened
- [ ] Authentication/authorization logic unchanged or strengthened
- [ ] Payment/webhook security not compromised
- [ ] No `dangerouslySetInnerHTML` with untrusted data
- [ ] No `eval`, unsafe shell interpolation, or SSRF vectors

### Files with Security Sensitivity
[List any files touching auth, RLS, payments, webhooks, secrets, PII]

| File | Security Area | Risk Level (CRITICAL/HIGH/MEDIUM/LOW) |
|------|---------------|----------------------------------------|
|      |               |                                        |

---

## 4. DATABASE / API IMPACT

### Database Changes
- [ ] No database schema changes
- [ ] SQL migrations added (pair with rollback scripts)
- [ ] RLS policies added/updated
- [ ] `SECURITY DEFINER` functions added/updated
- [ ] `SELECT ... FOR UPDATE` used for concurrency safety

### API Changes
- [ ] No API contract changes
- [ ] New endpoints added (document in API_ARCHITECTURE.md)
- [ ] Existing endpoints modified (breaking changes documented)
- [ ] Idempotency keys enforced on state-changing endpoints

### External Backend (UNVERIFIED)
- [ ] No assumptions made about external NestJS backend
- [ ] Frontend-side integration points documented only

---

## 5. TESTS ACTUALLY EXECUTED

### Test Commands Run (copy exact commands)
```bash
# Example:
node --test src/careers/portal/__tests__/myFeature.test.mjs
node scripts/check-typecheck-baseline.mjs
npm run build
```

### Test Results (copy exact output)
```
[paste raw test output with counts, pass/fail/skipped, exit codes]
```

### Test Coverage for This Change
- [ ] Unit tests for new/changed logic
- [ ] Integration tests for API/RPC/auth contracts
- [ ] Negative/boundary tests (invalid input, unauthorized, concurrent)
- [ ] Regression tests (existing suites still pass)
- [ ] Concurrency tests (if applicable)
- [ ] Type & Build verification (`npm run build`, `typecheck`)

### Test Evidence Requirements Met?
- [ ] Exact commands provided
- [ ] Raw output with counts provided
- [ ] Exit codes reported
- [ ] No tests skipped to hide failures
- [ ] `UNVERIFIED` not reported as `PASS`

---

## 6. KNOWN DEFECTS AND LIMITATIONS

### Known Issues
[List any known defects, limitations, or incomplete work]

| Issue | Severity | Workaround / Mitigation | Tracking |
|-------|----------|-------------------------|----------|
|       |          |                         |          |

### Pre-existing Baseline Issues (unchanged)
- [ ] CRLF/LF hash mismatch in `dualLayoutArchitecture.test.mjs` (pre-existing)
- [ ] TypeScript baseline: 753 pre-existing warnings/errors (0 new regressions policy)
- [ ] External NestJS backend: UNVERIFIED

---

## 7. ROLLBACK CONSIDERATIONS

### Rollback Plan
[Describe how to revert this change if needed]

### Rollback Target
- Commit SHA to rollback to: _________________
- Files to restore: _________________

### DR Backup Status
- [ ] Recent DR backup verified (for production-affecting changes)
- [ ] N/A - Documentation only

---

## 8. GOVERNANCE COMPLIANCE

### Mandatory Reads Completed
- [ ] AGENTS.md
- [ ] PROJECT_KNOWLEDGE/CURRENT_PROJECT_STATE.md
- [ ] Target module doc (PROJECT_MODULES/)
- [ ] CHANGE_IMPACT_ANALYSIS.md (for high-risk)

### Specialist Routing (if applicable)
- [ ] Frontend → SKILLS/frontend-development/SKILL.md
- [ ] Backend → SKILLS/backend-development/SKILL.md
- [ ] Database → SKILLS/database-engineering/SKILL.md
- [ ] Security → SKILLS/application-security/SKILL.md
- [ ] High-Risk Review → SKILLS/independent-code-review/SKILL.md

### Release Gates Status (for release candidates)
| Gate | Definition Status | Execution Status | Evidence |
|------|-------------------|------------------|----------|
| 1. Requirements & Architecture | COMPLETE / INCOMPLETE | PASS / FAIL / NOT RUN | |
| 2. Change Impact Analysis | COMPLETE / INCOMPLETE | PASS / FAIL / NOT RUN | |
| ... | | | |
| 11. Human Release Approval | COMPLETE | NOT GRANTED | |

---

## 9. DEVELOPER/AGENT ATTESTATION

By completing this review, I confirm:

- [ ] I have read the complete target files before editing
- [ ] I have made minimal, targeted changes (SOLID, DRY, KISS)
- [ ] I have identified root causes, not patched symptoms
- [ ] I have actively hunted for edge cases, race conditions, RLS bypasses, regressions
- [ ] Every claim is proven with reproducible commands, outputs, and exit codes
- [ ] No paid APIs, subscriptions, or vendor-locked dependencies introduced
- [ ] I have NOT self-approved high-risk changes
- [ ] All evidence is honest: `PASS`/`FAIL`/`BLOCKED`/`NOT RUN`/`NOT APPLICABLE`

**Completed by:** _________________
**Date:** _________________
**Role:** _________________

---

## 10. INDEPENDENT REVIEWER ATTESTATION (Required for High-Risk)

**Reviewer:** _________________
**Date:** _________________
**Verdict:** APPROVE / REQUEST CHANGES / BLOCK

**Findings:**
- CRITICAL: _________________
- HIGH: _________________
- MEDIUM: _________________
- LOW: _________________

---

*This self-review is mandatory per ABF V5 Governance. Incomplete reviews block merge.*