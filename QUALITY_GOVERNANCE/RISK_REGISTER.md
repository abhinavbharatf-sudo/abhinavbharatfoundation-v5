# ABF V5 Risk Register

| ID | Risk | Severity | Status | Mitigation |
| :--- | :--- | :---: | :--- | :--- |
| R-01 | Supabase Free plan lacks managed backups/PITR | HIGH | Mitigated (pending 1st cron proof) | Laptop-independent daily encrypted GitHub Actions backup (`prod-daily-backup.yml`) |
| R-02 | Encryption key loss renders backups unrecoverable | CRITICAL | Open Owner Action | Store offline copies of `BACKUP_ENCRYPTION_KEY` and `backup-key.dpapi` |
| R-03 | GitHub Free 500 MB artifact cap as Storage grows | MEDIUM | Monitored | Current usage ~36 MiB/30d; evaluate free offsite tier if approaching ~16.6 MB/day |
| R-04 | Shared OTP/Auth JWT bridge pending for EDBP | HIGH | Open (Staging) | Keep EDBP public submission gated until unified JWT session bridge verified |
| R-05 | Staging `RAZORPAY_WEBHOOK_SECRET` not configured | MEDIUM | Mitigated (fails closed 500) | Set test-mode secret on Staging prior to live webhook E2E |
| R-06 | Pre-existing TS errors & 1 CRLF hash test | LOW | Monitored | Baseline ratchet enforces 0 new TS regressions |
