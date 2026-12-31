# Independent Code Review Checklist

**Mandatory for High-Risk Changes:**
- Authentication / OTP / RBAC
- RLS / Database Security
- Payments / Webhooks
- SQL Migrations
- CI/CD / DR Workflows
- Main Branch Release Candidates

**Independence Rule:** The implementer CANNOT be the sole final approver.
Record: Implementer, Reviewer, and Approver separately.

---

## 1. REVIEW METADATA

| Field | Value |
|-------|-------|
| PR / Change Reference | |
| Implementer | |
| Reviewer | |
| Approver | |
| Review Date | |
| Risk Classification | CRITICAL / HIGH / MEDIUM / LOW |

---

## 2. EVIDENCE-FIRST REVIEW PROCEDURE

### 2.1 Objective & Diff Inspection
- [ ] Stated objective reviewed
- [ ] Complete `git diff` inspected (not just summary)
- [ ] All changed files opened and read
- [ ] No unrelated formatting churn

### 2.2 Change Impact Analysis Verification
- [ ] CHANGE_IMPACT_ANALYSIS.md completed
- [ ] All affected modules identified: `src/careers/`, `src/lib/`, `src/modules/`, `deployment/`, `.github/workflows/`
- [ ] Rollback paths documented
- [ ] Cross-module risks assessed

### 2.3 Correctness & Edge Cases
- [ ] Null/undefined handling verified
- [ ] Empty array/string/object handling verified
- [ ] Concurrent race conditions considered (double booking, double spend)
- [ ] Partial failure scenarios handled (network timeout, partial write)
- [ ] Rollback paths tested or documented
- [ ] Strict TypeScript typing (no `any`, `@ts-ignore` without justification)

### 2.4 Security Invariants (from SECURITY_STANDARDS.md)
- [ ] Zero raw Supabase project references
- [ ] Zero secrets, API keys, passwords, OTPs, DPAPI vaults, unmasked PII
- [ ] Fail-closed guards on all privileged actions
- [ ] Zero unapproved dependencies added
- [ ] `auth.uid()` from verified JWT only (never localStorage, query params, client body)
- [ ] RLS enabled with `USING` + `WITH CHECK` on user-facing tables
- [ ] `SECURITY DEFINER` functions: `SET search_path = public, pg_temp`, explicit `auth.uid() IS NULL` rejection, `IS DISTINCT FROM` for NULL-safe ownership
- [ ] Payment/webhook: constant-time HMAC-SHA256 over raw body, `UNIQUE (event_id)` replay protection
- [ ] Zero sandbox bypasses or `sig_test` bypasses

### 2.5 Test Evidence Validation
- [ ] Exact commands provided
- [ ] Raw output with counts (`tests`, `pass`, `fail`, `skipped`)
- [ ] Exit codes reported
- [ ] No mocked-away tautologies or skipped tests hiding real breaks
- [ ] Negative/boundary/concurrency cases covered
- [ ] `UNVERIFIED` ≠ `PASS` (clearly separated)

### 2.6 Developer Scorecard Evaluation (if evaluating readiness)
- [ ] Architecture Understanding (15 pts) - evidence cited
- [ ] Coding Quality (15 pts) - evidence cited
- [ ] Security (20 pts) - evidence cited
- [ ] Debugging & Bug Fixing (15 pts) - evidence cited
- [ ] Testing & QA (15 pts) - evidence cited
- [ ] Database & API (10 pts) - evidence cited
- [ ] Documentation (5 pts) - evidence cited
- [ ] Production Readiness (5 pts) - evidence cited
- [ ] Total: ___/100
- [ ] Qualification Tier: Lead / Standard / Supervised / Not Qualified

### 2.7 Protected Assets Verification
- [ ] No modifications to `main` branch
- [ ] No modifications to DR checkpoint branch `feat/abf-v5-dr-final-checkpoint-20261231`
- [ ] No modifications to DR tag `abf-v5-dr-checkpoint-20261231`
- [ ] No modifications to `.github/workflows/prod-daily-backup.yml`
- [ ] No writes to `PROD_SUPABASE_REF` or access to `QUARANTINED_SUPABASE_REF`

---

## 3. FINDINGS

### CRITICAL (Release-blocking, immediate escalation)
| # | File:Line | Finding | Evidence |
|---|-----------|---------|----------|
|   |           |         |          |

### HIGH (Release-blocking, must fix before merge)
| # | File:Line | Finding | Evidence |
|---|-----------|---------|----------|
|   |           |         |          |

### MEDIUM (Should fix, non-blocking)
| # | File:Line | Finding | Evidence |
|---|-----------|---------|----------|
|   |           |         |          |

### LOW (Nitpick, optional)
| # | File:Line | Finding | Evidence |
|---|-----------|---------|----------|
|   |           |         |          |

---

## 4. GATE CHECK (from RELEASE_APPROVAL.md)

| Gate | Definition Status | Execution Status | Evidence Provided | Verdict |
|------|-------------------|------------------|-------------------|---------|
| 1. Requirements & Architecture | COMPLETE | | | PASS/FAIL/BLOCKED |
| 2. Change Impact Analysis | COMPLETE | | | PASS/FAIL/BLOCKED |
| 3. Code Quality Review | COMPLETE | | | PASS/FAIL/BLOCKED |
| 4. Security Review | COMPLETE | | | PASS/FAIL/BLOCKED |
| 5. Unit Testing | COMPLETE | | | PASS/FAIL/BLOCKED |
| 6. Integration Testing | COMPLETE | | | PASS/FAIL/BLOCKED |
| 7. Regression Testing | COMPLETE | | | PASS/FAIL/BLOCKED |
| 8. Type & Build Verification | COMPLETE | | | PASS/FAIL/BLOCKED |
| 9. Independent QA & Code Review | COMPLETE | | This Review | PASS/FAIL/BLOCKED |
| 10. Documentation & Evidence | COMPLETE | | | PASS/FAIL/BLOCKED |
| 11. Human Release Approval | COMPLETE | NOT GRANTED | | NOT GRANTED |

---

## 5. REVIEW VERDICT

**Overall Verdict:** □ APPROVE  □ REQUEST CHANGES  □ BLOCK

**Rationale:**
[Summary of key findings and reasoning]

**Escalation Required:** □ Yes (CRITICAL/HIGH unresolved) → Human Owner
□ No

---

## 6. REVIEWER ATTESTATION

By signing below, I confirm:

- [ ] I am NOT the implementer of this change
- [ ] I have read the complete `git diff` line by line
- [ ] I have verified all security invariants
- [ ] I have validated test evidence matches claims
- [ ] I have checked protected assets are untouched
- [ ] My verdict is unbiased and evidence-based

**Reviewer Signature:** _________________
**Date:** _________________
**Role:** Independent Code Reviewer

---

*This independent review is mandatory per ABF V5 Governance for high-risk changes.
Implementer self-approval is NOT sufficient.*