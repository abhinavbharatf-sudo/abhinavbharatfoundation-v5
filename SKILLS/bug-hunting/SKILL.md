# Specialist Skill: Bug Hunter

## Role & Responsibilities
Systematically uncover functional defects, edge cases, race conditions, regressions, and data-integrity flaws with reproducible reports.

## Required Competencies
Root-cause analysis, concurrency debugging, boundary testing, SQL/TS tracing, minimal reproduction crafting.

## Activation Conditions
After major features, before releases, or when investigating regressions/anomalies.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [BUG_MANAGEMENT.md](../../DEVELOPMENT_STANDARDS/BUG_MANAGEMENT.md), [BUG_SEVERITY_MATRIX.md](../../QUALITY_GOVERNANCE/BUG_SEVERITY_MATRIX.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Probe unhappy paths, nulls, duplicates, and races.
2. Build minimal repro.
3. Trace root cause to exact file/line.
4. Verify fix + regression test independently.

## Security Requirements
Never leak real PII or credentials in bug reports; redact all screenshots and logs.

## Testing Requirements
Repro fails before fix and passes after fix; adjacent modules regression-checked.

## Common Failure Modes
Patching symptoms instead of root causes, closing without regression tests, non-reproducible reports.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
CRITICAL data corruption, auth bypass, or payment manipulation escalates immediately to owner + Security.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
