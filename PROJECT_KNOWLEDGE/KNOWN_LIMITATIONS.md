# Known Limitations & Open Gaps

1. **First Scheduled DR Cron Run (`NOT VERIFIED`):** Configured on `main` (`cron: '0 21 * * *'` = `02:30 IST` next day), but not yet empirically observed. Manual Run #2 (`52923747849`) succeeded.
2. **Offline Recovery Keys (`BLOCKED` — Owner Action):** Owner must maintain offline copies of both GitHub `BACKUP_ENCRYPTION_KEY` and local `%LOCALAPPDATA%\ABF-V5-DR\backup-key.dpapi` (local DPAPI file presence verified on disk; offline copies unverified).
3. **EDBP Staging Test-Mode Secret:** `RAZORPAY_WEBHOOK_SECRET` is not yet set on Staging (`STAGING_SUPABASE_REF`); `edbp-razorpay-webhook` currently fails closed with HTTP `500`. Production is `NOT AUTHORIZED`.
4. **Shared OTP Auth Bridge:** Careers and EDBP still need a unified Supabase Auth JWT session bridge (existing `whatsapp` v13 Edge Function untouched).
5. **Pre-existing TypeScript Baseline:** Advisory ratchet (`scripts/check-typecheck-baseline.mjs`) tracks **753** pre-existing errors repo-wide (down from `1065`); **0 new regressions** are allowed.
6. **GitHub Free Artifact Quota:** `500 MB` total cap (`~36 MiB/30d` at current `0` Storage objects). Re-evaluate when real Production Storage uploads grow.
7. **Missing Backend Source in This Repo (`NOT VERIFIED`):** NestJS backend files referenced in legacy services live outside this web-only repository.
8. **External Deployment Env & Auth History (`NOT VERIFIED`):** Live deployed `VITE_SUPABASE_URL` build-time value is outside this repo, and Production Auth logs prior to the 24-hour Free-plan retention limit are unavailable.
9. **Operational Documentation References:** Six operational runbook files under `documentation/` still contain 27 legacy Supabase references; modification requires separate authorization.
10. **Resolved Item — Careers Frozen Baseline Hash Test:** `src/careers/portal/__tests__/dualLayoutArchitecture.test.mjs` CRLF/LF hash mismatch was resolved via per-file `.gitattributes` EOL rules (`19/19` negative tests and `419/419` executable Careers tests passing on Windows and Linux CI).
