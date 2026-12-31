# Security Architecture

## Defense-in-Depth Layers

1. **Environment Isolation:** Explicit project-ref allowlists (`PROD_SUPABASE_REF`) and unconditional blocklists (`QUARANTINED_SUPABASE_REF`, `STAGING_SUPABASE_REF` on prod scripts).
2. **Data Access Control:** PostgreSQL RLS + least-privilege table/function grants + NULL-safe ownership checks.
3. **Credential Hygiene:** Zero secrets in Git, CLI argv, logs, or manifests. Use `env -i` isolation, `PGPASSWORD` env vars, Windows DPAPI `CurrentUser` vault for local backups, and GitHub Environment `dr-backup` secrets for remote backups.
4. **Cryptographic Integrity:** AES-256-GCM encryption with 32-byte keys, unique IVs, authenticated headers, and SHA-256 sidecar verification.
5. **Webhook Security:** Constant-time HMAC-SHA256 verification over raw body + `UNIQUE (event_id)` replay protection.
6. **PII Protection:** Mask candidate names, mobile numbers, emails, application numbers, and IDs in exported reports and screenshots.

See [SECURITY_STANDARDS.md](../DEVELOPMENT_STANDARDS/SECURITY_STANDARDS.md) and [SECURITY_GATE_POLICY.md](../QUALITY_GOVERNANCE/SECURITY_GATE_POLICY.md).
