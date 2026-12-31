# Code Review Standards

Every PR must be reviewed against:

1. **Architecture Fit:** Preserves existing patterns and module boundaries.
2. **Correctness & Edge Cases:** Handles null, empty, concurrent, and error states.
3. **Security:** RLS, auth, validation, injection, secrets, payment/webhook safety.
4. **Regression Risk:** Unrelated files untouched; Change Impact Analysis accurate.
5. **Test Quality:** Tests assert real behavior (not mocked-away tautologies or skipped tests).
6. **Maintainability:** Clean typing, readable names, concise diffs, updated docs.

## Independence Rule

For high-risk changes (auth, RLS, payments, DB migrations, CI/CD, DR), the **implementer cannot be the sole final approver**. Record Implementer, Reviewer, and Approver separately.
