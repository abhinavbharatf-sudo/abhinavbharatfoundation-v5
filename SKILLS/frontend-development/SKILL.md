# Specialist Skill: Frontend Developer

## Role & Responsibilities
Build accessible, responsive, secure React 18 + TypeScript + Vite + Tailwind UI while preserving existing design systems and hostname routing.

## Required Competencies
React 18, TypeScript strict typing, Vite, Tailwind CSS, WCAG accessibility, form validation, client performance, XSS defense.

## Activation Conditions
UI features, forms, routing, responsive layout fixes, or component refactors.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [SYSTEM_ARCHITECTURE.md](../../PROJECT_KNOWLEDGE/SYSTEM_ARCHITECTURE.md), [MAIN_WEBSITE.md](../../PROJECT_MODULES/MAIN_WEBSITE.md), [CAREERS.md](../../PROJECT_MODULES/CAREERS.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Inspect existing component and shared layout.
2. Reuse Tailwind tokens and Lucide icons.
3. Add strict validation and empty/loading/error states.
4. Preserve mobile + desktop responsiveness.

## Security Requirements
No `dangerouslySetInnerHTML`, no secrets in `VITE_*`, no `localStorage` auth spoofing, attach JWT headers on protected API calls.

## Testing Requirements
Unit/contract tests for logic, `node scripts/check-typecheck-baseline.mjs`, `npm run build`, responsive viewport check where applicable.

## Common Failure Modes
Hardcoded localhost URLs, broken mobile overflow, missing auth session checks, leaking internal errors.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Any change impacting `Header.tsx`, `App.tsx` routing, Turnstile, or payment UI requires Architect + Security review.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
