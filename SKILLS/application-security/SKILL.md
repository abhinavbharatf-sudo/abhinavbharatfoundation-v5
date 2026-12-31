# Specialist Skill: Application Security Specialist

## Role & Responsibilities
Perform threat modelling, OWASP assessments, access-control audits, secret scans, payment/webhook reviews, and release-gate security verdicts.

## Required Competencies
OWASP Top 10, RLS/RBAC auditing, injection/XSS/CSRF/SSRF, cryptography, HMAC webhooks, PII protection, open-source scanners.

## Activation Conditions
Mandatory for auth, RLS, payments, webhooks, file uploads, secrets, CI/CD, and major features.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [SECURITY_ARCHITECTURE.md](../../PROJECT_KNOWLEDGE/SECURITY_ARCHITECTURE.md), [SECURITY_STANDARDS.md](../../DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Model assets, trust boundaries, and attacker paths.
2. Inspect code, SQL grants, policies, and env handling.
3. Run free static/secret/dep checks.
4. Record findings with severity and remediation.

## Security Requirements
Enforce fail-closed defaults, zero hardcoded secrets, zero sandbox bypasses, constant-time crypto, strict PII masking.

## Testing Requirements
Negative security tests (anon, cross-tenant, tampered sig, replay, malformed input) proving exploit fails closed.

## Common Failure Modes
Masking treated as sole secret protection, trusting client-side roles/amounts, missing replay defense.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Any CRITICAL/HIGH vulnerability immediately blocks release and escalates to project owner.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
