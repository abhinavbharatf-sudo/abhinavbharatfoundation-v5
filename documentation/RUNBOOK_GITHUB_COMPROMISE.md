# Incident Response Runbook — GitHub Compromise (ABF V5)

## 1. Emergency Containment
- Disable GitHub Actions workflows in repository Settings → Actions → General (prevent unauthorized deploys).
- Revoke all active GitHub sessions, PATs, OAuth tokens, and suspicious deploy keys.
- Lock branch protection on `main` (require PR + review, block force-push/deletion).

## 2. Investigation & Evidence Preservation
- Export GitHub Audit Log (member logins, secret updates, workflow runs, push events).
- Identify unauthorized commits, tags, workflow edits, or artifact uploads.
- Preserve logs offline before rotating or deleting compromised artifacts.

## 3. Credential Rotation
- Rotate `SSH_PRIVATE_KEY` (generate new ED25519 pair, remove old key from HostingRaja `authorized_keys`).
- Rotate `VITE_SUPABASE_ANON_KEY` and any exposed Supabase / Turnstile / WhatAPI secrets.
- Review and remove any unauthorized GitHub Repository/Environment Secrets or Variables.

## 4. Clean Recovery
- Identify the last verified clean commit SHA (`main`).
- Verify commit integrity & diff against a clean offline checkout.
- Rebuild frontend artifacts only from verified clean source with rotated credentials.
- Never deploy compromised artifacts or unverified PRs.

## 5. Post-Recovery Verification
- Verify `RELEASE_SHA.txt` on `https://abfindiagov.org/` and `https://careers.abfindiagov.org/`.
- Verify `HTTP 200` on required routes and `HTTP 404` on missing assets.
- Re-enable workflows only after owner sign-off and complete post-incident review.
