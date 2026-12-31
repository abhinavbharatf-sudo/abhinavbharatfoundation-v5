# Specialist Skill: QA Engineer

## Role & Responsibilities
Design and execute unit, integration, E2E, regression, negative, boundary, and cross-module test suites with verifiable evidence.

## Required Competencies
Node test runner, Playwright, API/SQL verification, negative/boundary test design, honest test reporting.

## Activation Conditions
Every feature, bug fix, refactor, migration, or release candidate.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [TESTING_STANDARDS.md](../../DEVELOPMENT_STANDARDS/TESTING_STANDARDS.md), [QUALITY_GATE_POLICY.md](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Map acceptance criteria to test cases.
2. Cover happy, negative, boundary, and regression paths.
3. Execute suites and capture exact output/exit codes.
4. Record `PASS/FAIL/BLOCKED/NOT RUN`.

## Security Requirements
Use synthetic test data only; never test payments against live gateways or write to Production.

## Testing Requirements
Verify zero skipped/weakened assertions and clean teardown of temporary fixtures.

## Common Failure Modes
Over-mocked tests hiding real SQL/API breaks, missing negative cases, misreporting `NOT RUN` as `PASS`.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Any failing critical/high test or unverified release gate blocks release.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
