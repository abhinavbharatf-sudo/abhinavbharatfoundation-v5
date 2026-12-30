# CI/CD Security & Incident Response Architecture (ABF V5)

- **Least Privilege:** All workflows declare `permissions: contents: read`.
- **No Untrusted Secret Exposure:** Never use `pull_request_target` with checkout of fork code. All active v2 deploy, rollback, and dry-run workflows require `environment:` manual reviewer approval (`production-main` or `production-careers`).
- **Concurrency & Isolation:** `prod-main` and `prod-careers` run under separate concurrency groups (`cancel-in-progress: false`) and separate docroots (`/home/abhinavb/public_html` vs. `/home/abhinavb/careers.abfindiagov.org`).
- **Action Pinning:** All active v2 workflows (`reusable-build.yml`, `main-*.yml`, `careers-*.yml`) pin external Actions to verified 40-char commit SHAs, and `reusable-build.yml` and dry-run workflows set `persist-credentials: false` on checkout. The neutralized legacy `.github/workflows/deploy.yml` still references version tags (`@v4`, `@v4.3.5`) and has no `environment:` gate; it is manual-only fail-closed (`APPROVE-LEGACY-FTP-DEPLOY`).
- **Separate Credentials:** Separate `production-main` and `production-careers` Environments with pinned `SSH_KNOWN_HOSTS` (`StrictHostKeyChecking=yes`, `BatchMode=yes`). Ephemeral SSH keys are deleted with `if: always()` cleanup steps.
- **Quarantined Supabase Guard:** `deployment/preflight.sh` and `.github/workflows/reusable-build.yml` fail closed on quarantined ref `dmtetjahbxedugszztla`, non-HTTPS / localhost `VITE_API_BASE_URL`, or production Turnstile test sitekeys (`1x`/`2x`/`3x`).
- **Canonical Project Refs:** Single source of truth in `src/lib/config/supabaseProjects.ts` (Production `ehqpudikkkedgmsvycks`, Staging `vlpschmvotaunsxcunnn`).
- **Legacy FTP Neutralized:** `.github/workflows/deploy.yml` is manual-only fail-closed (automatic push / `repository_dispatch` triggers removed).

## Current DR Readiness Status (Honest Baseline)
- **Implemented & Script-Level Verified:** Deployment, rollback, backup/restore, local-mirror offsite replication, and safe pruning scripts exist under `deployment/`.
- **Gated Pending Owner Provisioning:** Remote Supabase Storage API export (`backup-supabase-storage.mjs` exits `2`) and remote offsite replication adapters (`s3-compatible`/`rclone` in `replicate-backup-offsite.mjs` exit `1`) are intentionally gated.
- **UNVERIFIED in Production:** Actual Production backup availability, live offsite replication destination, and live Production restore/rollback execution remain **UNVERIFIED** pending owner-approved infrastructure and credentials.

## Cyberattack / Account Compromise Recovery Sequence (10 Steps)
1. Isolate the compromised service (disable live deploy/rollback workflows and block unauthorized access).
2. Identify the scope and timeline of compromise.
3. Preserve forensic evidence (logs, docroot/artifact snapshots, commit hashes) **before** overwriting anything.
4. Revoke and rotate compromised credentials (GitHub PATs/SSH keys, cPanel passwords, Supabase `service_role`/anon keys, DB password, Turnstile/WhatAPI secrets) via authorized IR process.
5. Verify clean Git source history on `main`, archive `.sha256` checksums, and `build-SHA256SUMS.txt`.
6. Restore into an **isolated** environment first (never directly onto Production).
7. Validate security (RLS, immutable audit triggers, headers, secret scan) and application functionality.
8. Obtain explicit owner authorization (`CONFIRM_PROD_MUTATION=YES_I_APPROVE`; plus `ALLOW_PRODUCTION_RESTORE=YES_I_APPROVE_PROD_RESTORE` for Production DB restore).
9. Perform controlled Production recovery.
10. Conduct post-incident review, update runbooks, and confirm escalation closure.

## Incident Response Runbooks
- [GitHub Account / Repository Compromise Runbook](RUNBOOK_GITHUB_COMPROMISE.md)
- [HostingRaja / cPanel Compromise Runbook](RUNBOOK_HOSTINGRAJA_COMPROMISE.md)
- [Supabase Compromise Runbook](RUNBOOK_SUPABASE_COMPROMISE.md)
