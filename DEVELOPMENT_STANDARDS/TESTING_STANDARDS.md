# Testing Standards

## Required Test Layers

- **Unit Tests:** Pure logic, workflow transitions, validators, security helpers (`node --test`).
- **Integration Tests:** RPC contracts, API error handling, mock/isolated DB checks.
- **Concurrency & Negative Tests:** Race conditions, unauthorized access, tampered payloads, duplicates.
- **Regression Tests:** Re-run existing affected suites (`src/careers/portal/__tests__/*.test.mjs`, `deployment/__tests__/*.test.mjs`, `src/edbp/__tests__/*.test.mjs`).
- **Type & Build:** `node scripts/check-typecheck-baseline.mjs` and `npm run build`.
- **E2E (Staging Only):** Browser/API flows strictly against authorized Staging (`STAGING_SUPABASE_REF`) with synthetic data.

## Result Classification

Every check MUST be reported honestly as one of: `PASS` | `FAIL` | `BLOCKED` | `NOT RUN` | `NOT APPLICABLE`.  
Never fabricate results or skip failing tests to turn CI green.
