# CI/CD Security & Incident Response Architecture (ABF V5)

- **Least Privilege:** All workflows declare `permissions: contents: read`.
- **No Untrusted Secret Exposure:** Never use `pull_request_target` with checkout of fork code. Deployment and rollback jobs require `environment:` manual reviewer approval.
- **Action Pinning:** All external Actions pinned to verified 40-char commit SHAs.
- **Separate Credentials:** Separate `production-main` and `production-careers` Environments with pinned `SSH_KNOWN_HOSTS` (`StrictHostKeyChecking=yes`).
- **Quarantined Supabase Guard:** `preflight.sh` and `reusable-build.yml` fail closed on quarantined ref `dmtetjahbxedugszztla` or test Turnstile keys (`1x`/`2x`/`3x`).
- **Canonical Project Refs:** Single source of truth in `src/lib/config/supabaseProjects.ts` (Production `ehqpudikkkedgmsvycks`, Staging `vlpschmvotaunsxcunnn`).
- **Legacy FTP Neutralized:** `deploy.yml` is manual-only fail-closed.

## Cyberattack / Account Compromise Recovery Sequence (10 Steps)
1. Isolate the compromised service (disable live deploys/workflows).
2. Identify the scope and timeline of compromise.
3. Preserve forensic evidence (logs, archives, commit hashes).
4. Revoke compromised credentials (GitHub PATs/SSH keys, cPanel passwords, Supabase `service_role`/anon keys, Turnstile secret) via authorized IR process.
5. Verify clean Git source history on `main` and backup SHA-256 checksums.
6. Restore into an **isolated** environment first (never directly onto Production).
7. Validate security (RLS, triggers, headers, secret scan) and application functionality.
8. Obtain explicit owner authorization.
9. Perform controlled Production recovery.
10. Conduct post-incident review and update runbooks.

## Incident Response Runbooks
- [GitHub Account / Repository Compromise Runbook](RUNBOOK_GITHUB_COMPROMISE.md)
- [HostingRaja / cPanel Compromise Runbook](RUNBOOK_HOSTINGRAJA_COMPROMISE.md)
- [Supabase Compromise Runbook](RUNBOOK_SUPABASE_COMPROMISE.md)
