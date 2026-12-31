# Specialist Skill: Backend Developer

## Role & Responsibilities
Design and maintain NestJS/TypeScript/Edge Function APIs, business logic, auth guards, structured errors, and idempotent integrations.

## Required Competencies
TypeScript, NestJS, Deno Edge Functions, REST design, JWT verification, rate limiting, idempotency, error handling.

## Activation Conditions
New API endpoints, Edge Functions, payment/OTP services, or workflow business logic.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [API_ARCHITECTURE.md](../../PROJECT_KNOWLEDGE/API_ARCHITECTURE.md), [AUTHENTICATION_AUTHORIZATION.md](../../PROJECT_KNOWLEDGE/AUTHENTICATION_AUTHORIZATION.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Define strict request/response schemas.
2. Enforce auth guard & ownership checks before logic.
3. Implement idempotent writes and explicit error codes.
4. Never log sensitive payloads.

## Security Requirements
Fail closed on missing env/secrets, constant-time HMAC verification, rate limit sensitive routes, zero sandbox bypasses.

## Testing Requirements
Unit, integration, negative auth, invalid payload, and duplicate-event tests with exact exit codes.

## Common Failure Modes
Missing auth guard, non-atomic read-then-write, hardcoded fallback secrets, leaking stack traces.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Any auth, payment, webhook, or cross-module API change escalates to Security Specialist + Independent Reviewer.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
