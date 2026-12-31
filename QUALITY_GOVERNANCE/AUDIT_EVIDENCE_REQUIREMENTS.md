# Audit Evidence Requirements

Every audit or verification report MUST include:

1. Exact repository, branch, and full commit SHA.
2. Exact commands executed and raw exit codes (no paraphrased "passed").
3. Test totals: `tests`, `pass`, `fail`, `skipped`, `duration_ms`.
4. Explicit environment identifier (`local`, `Staging: vlpschmvotaunsxcunnn`, etc.).
5. Separate attribution for **Implementer**, **Reviewer**, and **Approver**.
6. Clear separation between mocked/synthetic tests and live Staging verification.
7. Masked PII and redacted secrets (zero plaintext credentials).
