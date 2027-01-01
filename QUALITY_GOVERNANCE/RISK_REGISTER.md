# ABF V5 Risk Register

| ID | Risk | Severity | Status | Mitigation |
| :--- | :--- | :---: | :--- | :--- |
| R-01 | Supabase Free plan lacks managed backups/PITR | HIGH | `NOT VERIFIED` (first scheduled cron pending) | Laptop-independent daily encrypted GitHub Actions backup (`prod-daily-backup.yml`, `cron: '0 21 * * *'` = `02:30 IST` next day) |
| R-02 | Encryption key loss renders backups unrecoverable | CRITICAL | `BLOCKED` (Owner Action Required) | Store offline copies of `BACKUP_ENCRYPTION_KEY` and `%LOCALAPPDATA%\ABF-V5-DR\backup-key.dpapi` (local DPAPI file presence verified; offline copies unverified) |
| R-03 | GitHub Free 500 MB artifact cap as Storage grows | MEDIUM | Monitored | Current usage ~36 MiB/30d; evaluate free offsite tier if approaching ~16.6 MB/day |
| R-04 | Shared OTP/Auth JWT bridge pending for EDBP | HIGH | Open (Staging) | Keep EDBP public submission gated until unified JWT session bridge verified |
| R-05 | Staging `RAZORPAY_WEBHOOK_SECRET` not configured | MEDIUM | Mitigated (fails closed `HTTP 500`) | Set test-mode secret on Staging prior to live webhook E2E |
| R-06 | Pre-existing 753 TS baseline errors | LOW | Monitored | Baseline ratchet enforces `0` new TS regressions; frozen baseline EOL test **RESOLVED** |
| R-07 | 27 legacy Supabase refs in 6 operational `documentation/` files | LOW | Pending Separate Authorization | Do not edit operational runbooks without explicit owner approval |
