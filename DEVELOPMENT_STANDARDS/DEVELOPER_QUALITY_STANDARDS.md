# Developer Quality Standards

Every developer and AI agent is evaluated on **engineering correctness**, not speed or raw code volume.

## Minimum Expectations

1. Read existing code completely before proposing changes.
2. Preserve working architecture; make minimal, targeted changes (SOLID, DRY, KISS).
3. Identify root causes rather than patching symptoms.
4. Actively hunt for edge cases, race conditions, RLS bypasses, and regressions before submission.
5. Prove every claim with reproducible commands, outputs, and exit codes.
6. Never silently introduce dependencies, paid APIs, or vendor-locked abstractions.

Evaluated objectively using [DEVELOPER_SCORECARD.md](../QUALITY_GOVERNANCE/DEVELOPER_SCORECARD.md).
