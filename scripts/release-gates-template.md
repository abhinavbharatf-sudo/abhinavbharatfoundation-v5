# Release Gates Validation

**Source:** DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md
**Rule:** No automated check may grant Human Production Release Approval.
**Rule:** Gate Definition Status ≠ Gate Execution Status.

---

## GATE STATUS DEFINITIONS

| Status Dimension | Meaning | Values |
|------------------|---------|--------|
| **Gate Definition Status** | Whether the gate's definition, criteria, roles, and evidence requirements are documented and complete | `COMPLETE` | `INCOMPLETE` |
| **Gate Execution Status** | Whether the gate has been executed and evidence collected for a specific release candidate | `PASS` | `FAIL` | `BLOCKED` | `NOT RUN` | `NOT APPLICABLE` |

---

## FOR THIS GOVERNANCE DOCUMENTATION REBUILD (Phase 2/3)

| # | Gate | Definition Status | Execution Status | Notes |
|---|------|-------------------|------------------|-------|
| **1** | Requirements & Architecture | COMPLETE | NOT RUN | No release candidate under assessment |
| **2** | Change Impact Analysis | COMPLETE | NOT RUN | |
| **3** | Code Quality Review | COMPLETE | NOT RUN | |
| **4** | Security Review | COMPLETE | NOT RUN | |
| **5** | Unit Testing | COMPLETE | NOT RUN | |
| **6** | Integration Testing | COMPLETE | NOT RUN | |
| **7** | Regression Testing | COMPLETE | NOT RUN | |
| **8** | Type & Build Verification | COMPLETE | NOT RUN | |
| **9** | Independent QA & Code Review | COMPLETE | NOT RUN | |
| **10** | Documentation & Evidence | COMPLETE | NOT RUN | |
| **11** | Human Release Approval | COMPLETE | **NOT GRANTED** | Requires explicit human approval |

---

## RELEASE CANDIDATE VALIDATION CHECKLIST

**Use this when evaluating an actual release candidate.**

### Pre-Validation
- [ ] Release candidate branch identified: _________________
- [ ] Target environment: STAGING / PRODUCTION
- [ ] Rollback target commit SHA: _________________
- [ ] Recent DR backup verified (for Production): □ YES □ NO

### Gate Execution Evidence Collection

For each gate, evidence MUST be provided:

| Gate | Required Evidence | Provided? | Verdict |
|------|-------------------|-----------|---------|
| 1. Requirements & Architecture | Linked requirement/design note, AGENTS.md & module doc read | □ | PASS/FAIL/BLOCKED |
| 2. Change Impact Analysis | Completed CHANGE_IMPACT_ANALYSIS.md with all impacted areas & rollback | □ | PASS/FAIL/BLOCKED |
| 3. Code Quality Review | Full git diff review, CODING_STANDARDS.md checklist, review comments | □ | PASS/FAIL/BLOCKED |
| 4. Security Review | SECURITY_STANDARDS.md & SECURITY_GATE_POLICY.md check report + secret scan | □ | PASS/FAIL/BLOCKED |
| 5. Unit Testing | `node --test` raw output, counts, exit code 0 | □ | PASS/FAIL/BLOCKED |
| 6. Integration Testing | Staging/isolated test commands, HTTP/SQL status, negative cases | □ | PASS/FAIL/BLOCKED |
| 7. Regression Testing | Careers portal & deployment test counts vs baseline, exit codes | □ | PASS/FAIL/BLOCKED |
| 8. Type & Build | `typecheck-baseline.mjs` report + `npm run build` exit code 0 | □ | PASS/FAIL/BLOCKED |
| 9. Independent QA & Code Review | Separate reviewer verdict (implementer ≠ approver) | □ | PASS/FAIL/BLOCKED |
| 10. Documentation & Evidence | Affected docs updated, link check (0 broken), SHA, logs | □ | PASS/FAIL/BLOCKED |
| 11. Human Release Approval | Explicit written owner approval (not silence/implied/agent) | □ | GRANTED/DENIED |

---

## MANDATORY ESCALATION RULES

- If any `CRITICAL` or `HIGH` gate is `FAIL` or `BLOCKED`: **STOP** and escalate to human owner
- Clean `npm run build` alone satisfies ONLY part of Gate 8 — never treat build success as release readiness
- Production deployments require documented rollback target (see `documentation/ROLLBACK_POLICY.md` and `deployment/rollback.sh`)

---

## GOVERNANCE REBUILD CLARIFICATION

> The Phase 2/3 governance documentation rebuild established the **Gate Definition Status** for all 11 gates as `COMPLETE`. It did **not** execute any gates for a release candidate. Gate Execution Status remains `NOT RUN` / `NOT APPLICABLE`. Human Release Approval is `NOT GRANTED`. This documentation rebuild itself does not constitute a Production release and must not be represented as such.

---

## AUTOMATED VALIDATION

Run: `node scripts/governance.mjs release-gates`

This validates:
1. RELEASE_APPROVAL.md has all 11 gates defined
2. Definition Status column exists and all 11 = COMPLETE
3. Execution Status column exists
4. Human Release Approval = NOT GRANTED (for governance rebuild)
5. Governance Rebuild Clarification section present

---

## RELEASE DECISION

**Only Human Owner can grant Gate 11 approval.**

| Decision | Authority |
|----------|-----------|
| APPROVE Release | Human Owner ONLY |
| DENY Release | Human Owner / Reviewer |
| BLOCK Release | Any CRITICAL/HIGH gate failure |

**No AI agent, automated check, or implementer may self-authorize Production release.**

---

## ATTESTATION

For actual release candidates, the following must sign:

| Role | Name | Date | Signature |
|------|------|------|-----------|
| Release Manager | | | |
| Security Specialist | | | |
| Independent Reviewer | | | |
| **Human Owner (Gate 11)** | | | **REQUIRED** |

---

*No release proceeds without explicit Human Owner approval on Gate 11.*