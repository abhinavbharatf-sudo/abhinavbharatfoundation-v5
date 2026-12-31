# Specialist Skill: Independent Code Reviewer

## Mandate & Independence Rule
- Provide an unbiased, separate evaluation of changes **without** self-approving work you implemented.
- Mandatory for all high-risk changes: auth, OTP, RBAC, RLS, SQL migrations, payments/webhooks, CI/CD, DR, and `main` release candidates.
- Record **Implementer**, **Reviewer**, and **Approver** separately in every review report.

## Evidence-First Review Procedure
1. Read the stated objective and inspect the complete `git diff` (not just the summary).
2. Verify [CHANGE_IMPACT_ANALYSIS.md](../../QUALITY_GOVERNANCE/CHANGE_IMPACT_ANALYSIS.md) covers affected modules (`src/careers/`, `src/lib/`, `src/modules/`, `deployment/`, `.github/workflows/`).
3. Check correctness, edge cases (`null`, concurrent races, partial failures, rollback paths), and strict TypeScript typing.
4. Check security invariants from [SECURITY_STANDARDS.md](../../DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md): zero raw Supabase refs, zero secrets/PII, fail-closed guards, zero unapproved dependencies.
5. Verify test evidence matches claims: exact commands, raw counts (`tests`/`pass`/`fail`/`skipped`), exit codes — reject fabricated or over-mocked claims (`UNVERIFIED` ≠ `PASS`).
6. Score honestly using the canonical 100-point [DEVELOPER_SCORECARD.md](../../QUALITY_GOVERNANCE/DEVELOPER_SCORECARD.md) when evaluating developer readiness.
7. Verify zero modifications to protected assets (`main`, DR checkpoint/tag/workflows, `PROD_SUPABASE_REF`, `QUARANTINED_SUPABASE_REF`).

## Common Failure Modes to Catch
- Generator boilerplate claiming unverified endpoints, tables, or tests exist.
- Pre-existing baseline failures hidden via skipped tests or suppressed assertions.
- Security checks matching comments instead of executable code.
- External NestJS backend behavior assumed from frontend call sites alone.

## Review Output Format
- **Verdict:** `APPROVE` | `REQUEST CHANGES` | `BLOCK`
- **Findings:** Ranked `CRITICAL` / `HIGH` / `MEDIUM` / `LOW` with exact `file:line`.
- **Gate Check:** Status for each applicable gate in [RELEASE_APPROVAL.md](../../DEVELOPMENT_STANDARDS/RELEASE_APPROVAL.md).
- **Escalation:** Any unresolved `CRITICAL`/`HIGH` finding escalates directly to the human owner.
