# Incident Response Runbook — HostingRaja / cPanel Compromise (ABF V5)

## 1. Emergency Containment
- Immediately disable `main-deploy-live.yml` and `careers-deploy-live.yml`.
- Rotate the cPanel account password, revoke any compromised FTP/API credentials, and terminate unauthorized SSH/FTP sessions.
- Remove and revoke compromised SSH public keys from `~/.ssh/authorized_keys`.

## 2. Investigation & Evidence Preservation
- Snapshot compromised docroot contents (`/home/abhinavb/public_html`, `/home/abhinavb/careers.abfindiagov.org`) and access/error logs **before** overwriting (forensic copy only — do not execute).
- Check `.htaccess`, `php.ini`, `.user.ini`, `cgi-bin/`, and `.well-known/` for injected PHP/JS files or redirects.

## 3. Backup Integrity Validation
- Do **not** blindly trust backups stored solely on the compromised cPanel account.
- Verify the **offsite backup copy** and `.sha256` manifest (`sha256sum -c`) and confirm `tar -tzf` succeeds.

## 4. Clean Recovery
- Generate a fresh ED25519 deploy key pair and update GitHub Environment secrets (`production-main`, `production-careers`).
- Restore clean verified files using `deployment/rollback.sh <main|careers> <verified-backup.tar.gz> <docroot>` with `DRY_RUN=false CONFIRM_PROD_MUTATION=YES_I_APPROVE` (or rebuild fresh from verified `main`).
- Verify `Main` remains Under Construction and `Careers` serves `/` independently.

## 5. Post-Recovery Verification
- Confirm DNS (`A` records), SSL certificates, `.htaccess` SPA routing, `verify-live.sh` (`HTTP 200`/`404`), and `RELEASE_SHA.txt`.
- Monitor access logs and schedule post-incident review.
