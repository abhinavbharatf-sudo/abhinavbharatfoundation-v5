# Bug Management Standard

## Mandatory 10-Step Lifecycle

1. **Detect** — Surface defect via testing, review, monitoring, or audit.
2. **Reproduce** — Capture minimal reliable reproduction steps and environment.
3. **Classify** — Assign severity using [BUG_SEVERITY_MATRIX.md](../QUALITY_GOVERNANCE/BUG_SEVERITY_MATRIX.md).
4. **Root Cause** — Identify exact underlying defect (not just symptom).
5. **Assign** — Assign accountable developer/specialist.
6. **Fix** — Implement minimal, safe fix.
7. **Regression Test** — Add automated test proving bug cannot recur.
8. **Retest** — Execute fix + affected suite; capture exit codes.
9. **Independent Verify** — Separate reviewer verifies CRITICAL/HIGH fixes.
10. **Close** — Close only with linked evidence.

## Release-Blocking Rule

- **CRITICAL** and **HIGH** bugs strictly block release.
- Developers **cannot** mark their own unverified CRITICAL/HIGH fixes as resolved.
