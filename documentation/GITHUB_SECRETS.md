# Required GitHub Secrets & Environments Specification (v2 — P3-02 Clarified)

## Scope Separation Rule
- **Pull requests & CI build jobs** never mount `production-main` or `production-careers` deployment credentials.
- **Public frontend build values** (`VITE_*`) are compiled into client JS — never place server secrets, service-role keys, or SSH keys in any `VITE_*` variable.
- **Zero secrets in logs, artifacts, or manifests.**

## Repository-Level Build Secrets/Variables (Used by `reusable-build.yml`)
- `VITE_API_BASE_URL` — HTTPS backend API base URL (no `localhost`).
- `VITE_SUPABASE_URL` — Target Supabase project URL (must NOT match quarantined ref `dmtetjahbxedugszztla`).
- `VITE_SUPABASE_ANON_KEY` — Public anon key only.
- `VITE_TURNSTILE_SITE_KEY` — Production Cloudflare Turnstile sitekey (`careers.abfindiagov.org` allowlisted).

## Environment: `production-main` (Manual Reviewer Required; `main` Branch Only)
- `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS` (scoped to `production-main`; consumed by `main-deploy-live.yml` and `main-rollback.yml`)

## Environment: `production-careers` (Manual Reviewer Required; `main` Branch Only)
- `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KNOWN_HOSTS` (scoped to `production-careers`; consumed by `careers-deploy-live.yml` and `careers-rollback.yml`)
