# Quality Gate Policy

A passing build **alone** never proves quality. Every applicable gate MUST be recorded as `PASS`, `FAIL`, `BLOCKED`, `NOT RUN`, or `NOT APPLICABLE`.

| Gate | Requirement | Blocking Rule |
| :---: | :--- | :--- |
| 1 | Requirements & Architecture Review | Missing spec blocks dev |
| 2 | Change Impact Analysis | Missing CIA blocks high-risk PR |
| 3 | Code Quality Review | Unresolved major defect blocks merge |
| 4 | Security Review | Open CRITICAL/HIGH vuln blocks release |
| 5 | Unit Testing | Any failure blocks merge |
| 6 | Integration Testing | Any failure blocks release |
| 7 | Regression Testing | New failure vs. baseline blocks merge |
| 8 | Type & Build Verification | New TS regression or build fail blocks merge |
| 9 | Independent QA & Code Review | Mandatory for high-risk changes |
| 10 | Documentation & Evidence | Missing exit codes/evidence blocks closure |
| 11 | Human Release Approval | Required before `main` merge / deploy |
