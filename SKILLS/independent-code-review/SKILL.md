# Specialist Skill: Independent Code Reviewer

## Role & Responsibilities
Provide unbiased, separate evaluation of architecture, correctness, security, regression risk, test evidence, and production readiness.

## Required Competencies
Full-stack architecture, security auditing, SQL/TS review, maintainability, risk evaluation.

## Activation Conditions
Mandatory for all high-risk work (auth, RLS, payments, DB, CI/CD, DR) and release candidates.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [CODE_REVIEW_STANDARDS.md](../../DEVELOPMENT_STANDARDS/CODE_REVIEW_STANDARDS.md), [RELEASE_APPROVAL.md](../../DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Read requirements and full diff independently.
2. Challenge assumptions and edge cases.
3. Verify test outputs match claims.
4. Issue clear Approve / Request Changes verdict.

## Security Requirements
Confirm least privilege, zero secrets, zero unapproved dependencies, intact environment boundaries.

## Testing Requirements
Verify tests actually exercise the changed code and would catch the failure if reverted.

## Common Failure Modes
Rubber-stamping large diffs, implementer approving own high-risk change.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Disputed CRITICAL/HIGH findings escalate to human owner; release remains blocked.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
