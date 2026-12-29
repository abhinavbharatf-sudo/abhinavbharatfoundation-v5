# Rollback Policy (ABF V5)

- **Triggers:** Any post-deploy `verify-live.sh` failure (non-`200` on required SPA routes, non-`404` on `/assets/does-not-exist.js`), missing JS/CSS assets, blank page, or checksum mismatch.
- **CLI Usage (3 mandatory arguments):**
  - Dry-run (default): `bash deployment/rollback.sh <main|careers> <backup.tar.gz> <docroot>`
  - Live rollback: `DRY_RUN=false CONFIRM_PROD_MUTATION=YES_I_APPROVE bash deployment/rollback.sh <main|careers> <backup.tar.gz> <docroot>`
- **GitHub Actions Rollback (Manual Only):**
  - Main Website: `.github/workflows/main-rollback.yml` (`confirm_rollback`: `ROLLBACK-MAIN-LIVE`, Environment `production-main`).
  - Careers Portal: `.github/workflows/careers-rollback.yml` (`confirm_rollback`: `ROLLBACK-CAREERS-LIVE`, Environment `production-careers`).
- **Mandatory Integrity & Exclusions:**
  - `.sha256` verification is **mandatory** when `DRY_RUN=false`.
  - Archive must contain `index.html` and pass `tar -tzf`.
  - Always preserves `.htaccess`, `cgi-bin/`, `.well-known/`, `php.ini`, `.user.ini`, `.env*`, and `*.map`.
- **Post-Rollback Verification:** Re-runs `verify-live.sh` automatically against the restored domain only and preserves the failed deployment archive for forensic inspection.
- **Auto-Rollback Policy:** Live workflows do **not** blindly auto-rollback unless an explicit verified previous known-good archive is configured and owner-approved.
