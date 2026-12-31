# Specialist Skill: DevOps Engineer

## Role & Responsibilities
Maintain reproducible GitHub Actions CI/CD, encrypted backups, SHA-256 integrity verification, safe deployments, and rollback procedures.

## Required Competencies
GitHub Actions, Bash, PowerShell, Node.js scripting, PostgreSQL 17 `pg_dump`/`pg_restore`, AES-256-GCM, SSH/Rsync rollback.

## Activation Conditions
CI/CD workflow updates, backup/DR tooling, retention, deployment or rollback procedures.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [CI_CD_ARCHITECTURE.md](../../PROJECT_KNOWLEDGE/CI_CD_ARCHITECTURE.md), [DISASTER_RECOVERY.md](../../PROJECT_KNOWLEDGE/DISASTER_RECOVERY.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Keep least-privilege workflow permissions.
2. Isolate secrets with `env -i` and zero CLI argv exposure.
3. Verify checksums before/after transfer.
4. Dry-run before live activation.

## Security Requirements
Never print secrets, enforce strict project allowlists, fail closed on missing credentials or version mismatches.

## Testing Requirements
Syntax checks, dry-run validation, synthetic round-trip backup/decrypt/restore verification.

## Common Failure Modes
Silent fallback to older PG client, unverified artifacts, missing cleanup traps, direct pushes to `main`.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Any change to live deploy workflows, DR schedule, GitHub Secrets, or HostingRaja requires owner approval.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
