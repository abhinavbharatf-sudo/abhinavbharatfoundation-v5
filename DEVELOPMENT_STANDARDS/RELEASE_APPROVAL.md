# Release Approval Policy — 11 Mandatory Gates

> **Hard Rule:** No AI agent or implementer may self-authorize a merge to `main` or a Production deployment. Every gate MUST be recorded using one of: `PASS` | `FAIL` | `BLOCKED` | `NOT RUN` | `NOT APPLICABLE`.

---

## The 11 Release Gates

| # | Gate | Objective | Required Checks | Evidence | Pass Criteria | Fail Criteria | Responsible Role | Approval Authority |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Requirements & Architecture** | Confirm scope fits existing architecture | Read `AGENTS.md`, module doc, ADR check | Linked requirement / design note | Clear scope, zero unapproved rewrites | Ambiguous scope or unapproved architecture break | Architect / Developer | Owner |
| **2** | **Change Impact Analysis** | Identify cross-module risk before coding | Fill [CHANGE_IMPACT_ANALYSIS.md](../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md) | Completed CIA table | All impacted areas & rollback noted | Missing impacted modules/auth/DB/DR | Developer | Reviewer |
| **3** | **Code Quality Review** | Ensure maintainable, minimal diff | Full `git diff` review, [CODING_STANDARDS.md](CODING_STANDARDS.md) | Review checklist & comments | Clean minimal diff, no dead code | Unrelated churn, hardcoded secrets/URLs | Developer + Reviewer | Reviewer |
| **4** | **Security Review** | Block exploitable security defects | [SECURITY_STANDARDS.md](SECURITY_STANDARDS.md) & [SECURITY_GATE_POLICY.md](../QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md) | Security check report + secret scan | `0` open `CRITICAL`/`HIGH` findings | Any secret leak, RLS bypass, webhook/auth gap | Security Specialist | Security + Owner |
| **5** | **Unit Testing** | Verify isolated logic & edge cases | `node --test` on affected module suites | Raw output, counts, exit code `0` | All applicable unit tests pass | Any failure or skipped test hiding failure | Developer / QA | Reviewer |
| **6** | **Integration Testing** | Verify RPC/API/auth/storage contracts | Isolated or Staging integration tests | Command output, HTTP/SQL status | Contracts pass including negative cases | Unhandled error or failed auth/RLS check | QA / Backend / DB | Reviewer |
| **7** | **Regression Testing** | Prevent breaking existing modules | `src/careers/portal/__tests__/*.test.mjs`, `deployment/__tests__/*.test.mjs` | Counts vs. baseline & exit codes | Zero new regressions vs. baseline | Any new failure in existing suites | QA Engineer | Reviewer |
| **8** | **Type & Build Verification** | Confirm TypeScript & bundle integrity | `node scripts/check-typecheck-baseline.mjs`, `npm run build` | Baseline report + build exit code `0` | `0` new TS regressions, clean `dist/` | New TS errors or failed Vite build | Developer | Reviewer |
| **9** | **Independent QA & Code Review** | Eliminate self-approval blind spots | Separate reviewer evaluates diff, security & evidence | Signed review verdict | Unbiased `Approve` on high-risk work | Implementer self-approved high-risk PR | Independent Reviewer | Independent Reviewer |
| **10** | **Documentation & Evidence** | Keep canonical docs accurate | Update affected docs; verify links & masked refs | Link check (`0` broken), SHA, logs | Complete, redacted, truthful evidence | Stale claims, raw refs, fabricated `PASS` | Technical Docs / Dev | Reviewer |
| **11** | **Human Release Approval** | Final accountable go/no-go | Confirm rollback plan & recent DR backup (for Prod/DB) | Explicit written owner approval | Owner explicitly approves release | Silence, implied consent, or agent self-approval | Human Owner | **Human Owner Only** |

---

## Mandatory Escalation & Rollback

- If any `CRITICAL` or `HIGH` gate is `FAIL` or `BLOCKED`, **STOP** and escalate to the human owner.
- A clean `npm run build` alone satisfies **only** part of Gate 8 — never treat build success as release readiness.
- Production deployments require a documented rollback target (see `documentation/ROLLBACK_POLICY.md` and `deployment/rollback.sh`).
