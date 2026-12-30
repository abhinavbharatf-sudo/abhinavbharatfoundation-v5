# Incident Response Runbook — GitHub Compromise (ABF V5)

## 1. Detection and Containment
- Watch for unexpected workflow runs, branch-protection changes, unauthorized commits/tags, new deploy keys, or secret/variable modifications.
- Disable GitHub Actions workflows in repository **Settings → Actions → General** (prevents unauthorized runs across active v2 workflows and neutralized legacy `deploy.yml`).
- Revoke all active GitHub sessions, PATs, OAuth tokens, GitHub App installations, and suspicious deploy keys.
- Lock branch protection on `main` (require PR + review, block force-push and branch deletion).

## 2. Evidence Preservation
- Export GitHub Audit Log (member logins, secret/variable updates, workflow runs, push/tag events) **before** rotating or deleting compromised artifacts.
- Snapshot unauthorized commits, tags, workflow diffs, and downloaded release artifacts offline in a read-only forensic directory (do not execute).
- Record affected commit SHAs, timestamps (UTC), and suspected blast radius.

## 3. Credential Revocation and Rotation
- Rotate `SSH_PRIVATE_KEY` for both `production-main` and `production-careers` Environments (generate new ED25519 key pairs; remove old public keys from HostingRaja `~/.ssh/authorized_keys`).
- Rotate `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY` (if needed), and any exposed Supabase, Turnstile (`TURNSTILE_SECRET_KEY`), or WhatAPI (`WHATAPI_API_KEY`) secrets.
- Review and remove any unauthorized GitHub Repository/Environment Secrets, Variables, or Actions caches.
- Note: legacy `.github/workflows/deploy.yml` references `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD`, and `FTP_SERVER_DIR`; rotate/delete those secrets if they were ever exposed.

## 4. Recovery from Known-Good Backups / Source
- Identify the last verified clean commit SHA on `main` from offline/protected history.
- Rebuild frontend artifacts only from verified clean source with rotated credentials via `reusable-build.yml` (or restore verified clean website backups via `deployment/rollback.sh` per [ROLLBACK_POLICY.md](ROLLBACK_POLICY.md)).
- Never deploy compromised artifacts, unverified PRs, or builds from an untrusted runner state.

## 5. Integrity Verification
- Verify commit signatures/diffs against a clean offline checkout.
- Verify `abf-release.tar.gz.sha256` and `build-SHA256SUMS.txt` on every rebuilt release artifact.
- If rolling back from an archive, verify the archive's `.sha256` manifest (`sha256sum -c`) and `tar -tzf` contents (must include `index.html`); prefer an offsite-verified backup copy if repository/hosting integrity is in doubt.

## 6. Post-Recovery Validation
- Verify `RELEASE_SHA.txt` on `https://abfindiagov.org/` and `https://careers.abfindiagov.org/` matches the approved clean commit SHA.
- Run `bash deployment/verify-live.sh https://abfindiagov.org main` and `bash deployment/verify-live.sh https://careers.abfindiagov.org careers` (`HTTP 200` on required routes, `HTTP 404` on `/assets/does-not-exist.js`).
- Verify `SECURITY.md` guardrails (least-privilege `contents: read`, SHA-pinned v2 actions, `environment:` manual approval gates, legacy `deploy.yml` still neutralized).
- Re-enable workflows only after explicit owner sign-off.

## 7. Escalation and Responsibility
- **Repository Owner / Approving Authority:** Authorizes containment actions, credential rotation, Production deployments/rollbacks, and re-enabling workflows.
- **Incident Lead:** Coordinates timeline tracking, evidence preservation, audit log export, and post-incident review.
- **Engineering / Release Operator:** Executes clean rebuilds, integrity checks, and isolated verification; must **not** apply Production mutations without explicit owner approval.
- **Escalation:** Escalate immediately to the Repository Owner and hosting/database administrators if unauthorized access touched `SSH_PRIVATE_KEY`, Supabase secrets, or Production docroots (chain into the HostingRaja or Supabase runbooks as required).

> **Readiness Note:** Active v2 workflows are hardened with `contents: read`, SHA pinning, and manual `environment:` approval gates; actual Production recovery from verified offsite backups remains **UNVERIFIED** pending owner-provisioned offsite storage and live drill sign-off.
