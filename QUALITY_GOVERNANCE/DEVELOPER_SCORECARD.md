# Objective 100-Point Developer Scorecard

Developers and AI agents are selected on **verified engineering competence**, never mere code-generation speed.

| Criterion | Max Points | Objective Scoring Guide |
| :--- | :---: | :--- |
| Architecture understanding | **15** | Reads existing code completely, respects module boundaries, avoids rewrites |
| Coding and implementation | **15** | Clean, strict TypeScript, minimal diffs, SOLID/DRY/KISS |
| Security knowledge | **20** | RLS, auth, OWASP, webhook HMAC, secrets, PII hygiene |
| Debugging and bug fixing | **15** | Finds own bugs, identifies root cause, fixes cleanly |
| Testing and QA | **15** | Real assertions, negative/concurrency/regression tests, honest statuses |
| Database and API knowledge | **10** | Safe migrations, locking, idempotency, structured errors |
| Documentation | **5** | Concise, accurate, linked, separates live state vs. permanent rules |
| Production readiness | **5** | Rollback plan, observability, fail-closed config, ₹0 discipline |
| **TOTAL** | **100** | — |

## Qualification Levels

- **90–100:** Approved for Lead / High-Risk / Security-Critical tasks.
- **80–89:** Approved for standard feature & API work (independent review required for high-risk).
- **65–79:** Restricted to supervised UI / low-risk tasks only.
- **< 65:** **Not qualified.**

## Automatic Disqualification Conditions

- Fabricating test results or claiming unexecuted checks passed.
- Exposing secrets, passwords, OTPs, or unmasked PII.
- Mutating Production or quarantined project without explicit authorization.
- Disabling/skipping tests or security guards to hide failures.
- Introducing paid services without owner approval.
