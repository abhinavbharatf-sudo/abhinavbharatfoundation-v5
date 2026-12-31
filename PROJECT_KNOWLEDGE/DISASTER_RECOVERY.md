# Disaster Recovery Reference

**Locked Checkpoint:** Branch `feat/abf-v5-dr-final-checkpoint-20261231` @ `3bb54fcb39a30b3050083d85fbe3fefc777ae4bf` | Tag `abf-v5-dr-checkpoint-20261231`  
**Operational Base:** `main` @ `44c4a8d` (PR #6 + PR #7 merged)  
**Additional Cost:** ₹0

## Capabilities Verified

- **Laptop-Independent Remote Daily Backup:** `.github/workflows/prod-daily-backup.yml` (`cron: '0 21 * * *'` = `02:30 IST`, 30-day GitHub Actions artifact retention, PGDG PG17, `env -i` isolation, AES-256-GCM, `sha256sum -c`).
- **Manual Run #2 Verified:** Run ID `52923747849`, Artifact ID `18313041369`, `4m 58s`, live decrypted (`TOC_ENTRIES=1566`, `sidecar_sha256_verified: true`).
- **Automated DR Suite:** `45/45 PASS` (`deployment/__tests__/*.test.mjs`).
- **Local DR Backup Vault:** `E:\ABF_V5_DR_BACKUPS\` (12/12 `.enc` SHA-256 verified) + DPAPI key at `%LOCALAPPDATA%\ABF-V5-DR\backup-key.dpapi` (never commit to Git).
- **Pending Verification:** First automatic *scheduled* cron run (`2027-01-01 02:30 IST`) has not yet executed and must be observed before claiming scheduled execution is empirically proven.

See existing runbooks under `documentation/` for restore and compromise procedures.
