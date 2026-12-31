# Known Limitations & Open Gaps

1. **First Scheduled DR Cron Run:** Configured on `main` (`44c4a8d`, `0 21 * * *` = `02:30 IST`), but not yet empirically observed.
2. **Offline Recovery Keys:** Owner must maintain offline copies of both GitHub `BACKUP_ENCRYPTION_KEY` and local `%LOCALAPPDATA%\ABF-V5-DR\backup-key.dpapi`.
3. **EDBP Staging Test-Mode Secret:** `RAZORPAY_WEBHOOK_SECRET` is not yet set on Staging (`vlpschmvotaunsxcunnn`); `edbp-razorpay-webhook` currently fails closed with HTTP `500`.
4. **Shared OTP Auth Bridge:** Careers and EDBP still need a unified Supabase Auth JWT session bridge (existing `whatsapp` v13 Edge Function untouched).
5. **Pre-existing Careers Test Failure:** `src/careers/portal/__tests__/dualLayoutArchitecture.test.mjs` reports a CRLF/LF hash mismatch on `original-header/Header.tsx`.
6. **Pre-existing TypeScript Baseline:** Advisory ratchet (`scripts/check-typecheck-baseline.mjs`) tracks `753` pre-existing warnings/errors repo-wide (down from `1065`); **0 new regressions** are allowed.
7. **GitHub Free Artifact Quota:** `500 MB` total cap (`~36 MiB/30d` at current `0` Storage objects). Re-evaluate when real Production Storage uploads grow.
8. **Missing Backend Source in This Repo:** NestJS backend files referenced in legacy services live outside this web-only repository.
