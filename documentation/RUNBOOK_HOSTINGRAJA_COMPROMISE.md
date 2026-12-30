# Incident Response Runbook — HostingRaja / cPanel Compromise (ABF V5)

## 1. Detection and Containment
- Watch for unexpected file changes in docroots, defacement, injected PHP/JS files, unknown `.htaccess` redirects, unauthorized SSH/FTP logins, or `verify-live.sh` failures.
- Immediately disable `main-deploy-live.yml` and `careers-deploy-live.yml` (and keep legacy `deploy.yml` disabled/manual-only).
- Rotate the cPanel account password, revoke compromised FTP/API credentials, and terminate active unauthorized SSH/FTP sessions.
- Remove compromised SSH public keys from `~/.ssh/authorized_keys`.

## 2. Evidence Preservation
- Snapshot compromised docroot contents (`/home/abhinavb/public_html`, `/home/abhinavb/careers.abfindiagov.org`), `.htaccess`, `php.ini`, `.user.ini`, `cgi-bin/`, `.well-known/`, and server access/error logs **before** running `rollback.sh` (which uses `rsync -a --delete` and does **not** auto-snapshot the docroot).
- Store forensic copies offline/read-only and do not execute any captured files.
- Check for injected PHP/JS files, cron jobs, web shells, or unauthorized redirects.

## 3. Credential Revocation and Rotation
- Generate fresh ED25519 deploy key pairs and update GitHub Environment secrets (`production-main` and `production-careers`).
- Re-verify and re-pin `SSH_KNOWN_HOSTS` if the host key changed.
- Rotate any FTP credentials (`FTP_SERVER` / `FTP_USERNAME` / `FTP_PASSWORD`) or cPanel API tokens if previously configured.
- If `.env*` or client secrets could have been read on the server, escalate to the [Supabase Compromise Runbook](RUNBOOK_SUPABASE_COMPROMISE.md) and rotate exposed Supabase / Turnstile / WhatAPI keys.

## 4. Recovery from Known-Good Backups
- Do **not** trust backups stored solely on the compromised cPanel account.
- Prefer an **offsite-verified** known-good archive (note: `replicate-backup-offsite.mjs` currently verifies `local-mirror`; live remote offsite provider adapters remain gated pending owner provisioning).
- Dry-run first: `bash deployment/rollback.sh <main|careers> <verified-backup.tar.gz> <docroot>`
- After explicit owner approval, restore clean files using:
  `DRY_RUN=false CONFIRM_PROD_MUTATION=YES_I_APPROVE bash deployment/rollback.sh <main|careers> <verified-backup.tar.gz> <docroot>`
  (or rebuild fresh from verified clean `main` after rotating deploy keys).
- Keep `main` (`/home/abhinavb/public_html`) and `careers` (`/home/abhinavb/careers.abfindiagov.org`) isolated.

## 5. Integrity Verification
- Verify the backup archive's `.sha256` manifest (`sha256sum -c`) and `.offsite-receipt.json` (if offsite copy exists).
- Confirm `tar -tzf <backup.tar.gz>` succeeds and contains `index.html`.
- Review preserved hosting configuration files (`.htaccess`, `php.ini`, `.user.ini`, `cgi-bin/`, `.well-known/`) manually because `rollback.sh` excludes them from overwrite.

## 6. Post-Recovery Validation
- Confirm DNS (`A` records), SSL certificates, and `.htaccess` SPA routing rules are clean.
- Confirm `verify-live.sh` passes for both domains (`HTTP 200` on required routes, `HTTP 404` on `/assets/does-not-exist.js`); note `rollback.sh` exits with code `2` if post-rollback verification fails.
- Verify `RELEASE_SHA.txt` separately on `https://abfindiagov.org/RELEASE_SHA.txt` and `https://careers.abfindiagov.org/RELEASE_SHA.txt`.
- Monitor access/error logs and complete post-incident review before re-enabling deploy workflows.

## 7. Escalation and Responsibility
- **Hosting Account Owner / Approving Authority:** Contacts HostingRaja support, rotates cPanel password, authorizes Production rollback/rebuild, and approves re-enabling deploy workflows.
- **Incident Lead:** Coordinates forensic snapshotting, log preservation, and escalation to GitHub/Supabase owners if secrets or source may be affected.
- **Engineering / Release Operator:** Validates clean backups, executes dry-run and owner-approved rollback, and runs post-recovery checks.

> **Readiness Note:** `rollback.sh` and manual rollback workflows are implemented, but live offsite backup availability on an independent failure domain and real Production HostingRaja recovery readiness remain **UNVERIFIED** pending owner provisioning and drill sign-off.
