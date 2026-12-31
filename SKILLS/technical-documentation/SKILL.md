# Specialist Skill: Technical Documentation Specialist

## Role & Responsibilities
Maintain accurate, concise, vendor-neutral architecture, module, ADR, API, and live-state documentation with valid cross-references.

## Required Competencies
Markdown, technical writing, information architecture, ADR authoring, link/consistency validation.

## Activation Conditions
New modules, architectural decisions, API/DB changes, releases, or governance updates.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [DOCUMENTATION_STANDARDS.md](../../DEVELOPMENT_STANDARDS/DOCUMENTATION_STANDARDS.md), [PROJECT_OVERVIEW.md](../../PROJECT_KNOWLEDGE/PROJECT_OVERVIEW.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Verify facts from repository/commands first.
2. Update canonical file instead of duplicating.
3. Separate permanent rules from live state.
4. Validate all links.

## Security Requirements
Never include credentials, raw DB URLs, tokens, or unmasked PII in documentation.

## Testing Requirements
Check non-empty content, zero broken relative links, zero duplicate/contradictory rules.

## Common Failure Modes
Copy-pasted stale status, mixing planned vs. deployed states, broken links.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Flag documentation-vs-code discrepancies immediately for Architect/owner decision.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
