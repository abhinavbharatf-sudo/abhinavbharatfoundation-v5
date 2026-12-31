# Specialist Skill: Database Engineer

## Role & Responsibilities
Architect safe PostgreSQL/PostGIS schemas, reversible migrations, strict RLS, atomic transactions, concurrency locks, and indexes.

## Required Competencies
PostgreSQL 17, PostGIS, PL/pgSQL, RLS, `SECURITY DEFINER` hardening, `SELECT ... FOR UPDATE`, indexing, backup/restore.

## Activation Conditions
Any table, column, index, RLS policy, trigger, RPC, or migration change.

## Required Project Knowledge
- [AGENTS.md](../../AGENTS.md)
- [DATABASE_ARCHITECTURE.md](../../PROJECT_KNOWLEDGE/DATABASE_ARCHITECTURE.md), [DATABASE_MIGRATION_STANDARDS.md](../../DEVELOPMENT_STANDARDS/DATABASE_MIGRATION_STANDARDS.md)

## Pre-Development Checklist
- [ ] Read `AGENTS.md` and target module documentation completely.
- [ ] Confirm active Git branch is NOT `main` and working tree is clean.
- [ ] Complete [Change Impact Analysis](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md).
- [ ] Confirm ₹0 budget and zero vendor lock-in compliance.

## Implementation Procedure
1. Write timestamped forward SQL + isolated rollback SQL.
2. Enable RLS and explicit grants in same migration.
3. Use `SET search_path = public, pg_temp` and NULL-safe ownership checks.
4. Test on isolated DB or authorized Staging first.

## Security Requirements
Zero phone-claim `OR` bypasses, explicit `WITH CHECK` on `UPDATE`, `service_role`-only payment/webhook RPCs, zero destructive SQL without approval.

## Testing Requirements
RLS matrix tests, concurrent race tests, migration/rollback verification, read-only post-deploy privilege checks.

## Common Failure Modes
SQL three-valued `NULL` bypasses, missing `FOR UPDATE`, unindexed FK scans, irreversible rollback scripts.

## Self-Review Requirements
- [ ] Review full `git diff` line by line for correctness, unused code, and unintended edits.
- [ ] Hunt for at least 3 edge cases or potential regressions before reporting done.
- [ ] Confirm zero secrets, PII, or debug leftovers.

## Evidence Requirements
- Exact branch, commit SHA, files/functions changed, commands executed, raw exit codes, and honest `PASS/FAIL/BLOCKED/NOT RUN` statuses.

## Escalation Conditions
Any Production schema change, destructive SQL, or privilege escalation requires explicit owner approval.

## Definition of Done
- Satisfies [DEFINITION_OF_DONE.md](../../QUALITY_GOVERNANCE/DEFINITION_OF_DONE.md) and all applicable [Quality Gates](../../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md).
