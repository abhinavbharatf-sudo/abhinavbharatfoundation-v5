# Release Approval Policy

No change may be merged to `main` or deployed to Production without:

1. All applicable [Quality Gates](../QUALITY_GOVERNANCE/QUALITY_GATE_POLICY.md) = `PASS` (or justified `NOT APPLICABLE`).
2. Zero open `CRITICAL` or `HIGH` bugs / security vulnerabilities.
3. Passing typecheck baseline, build, and relevant regression suites with attached exit codes.
4. Verified rollback plan and (for DB/Production changes) verified recent encrypted DR backup.
5. Independent review completed for high-risk changes.
6. **Explicit written human owner approval** in the active review thread.
