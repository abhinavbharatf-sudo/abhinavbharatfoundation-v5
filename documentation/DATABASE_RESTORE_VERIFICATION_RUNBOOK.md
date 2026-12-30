# Database Restore Verification Runbook (ABF V5)

**Source Backup:** `E:\ABF_V5_DR_BACKUPS\database\prod_ehqpudikkkedgmsvycks_20261230T160039Z.dump.enc`  
**Vault:** `C:\Users\anura\AppData\Local\ABF-V5-DR\backup-key.dpapi` (DPAPI-CurrentUser)  
**Target Production (NEVER RESTORE HERE):** `ehqpudikkkedgmsvycks`

## 1. Local Environment Feasibility
- **Installed:** PostgreSQL 18.4 client/server (`C:\Program Files\PostgreSQL\18\bin`) — verified TOC (`1,566` entries, `161` tables, `148` data sections, `177` functions, `175` policies) and `111` public functions restored.
- **Missing on Laptop:** `docker`, `supabase` CLI, `wsl` (full 161-table restore needs Supabase `auth` schema & extensions).

## 2. Temporary Supabase Free Restore-Test Project (APPROVAL GATE — ₹0)
**Do NOT create automatically.** When approved by owner:
1. Create a brand-new disposable **Supabase Free** project (never use Production `ehqpudikkkedgmsvycks`, Staging `vlpschmvotaunsxcunnn`, or quarantined `dmtetjahbxedugszztla`).
2. Decrypt the `.dump.enc` file into a restricted temp directory via `encrypt-backup.mjs decrypt` + DPAPI vault.
3. Restore via `pg_restore` using `PGHOST`/`PGPORT`/`PGUSER`/`PGPASSWORD`/`PGDATABASE`/`PGSSLMODE=require` env vars (zero password on argv).
4. Verify table counts (`161`), data sections (`148`), `auth` schema, extensions, functions, triggers, indexes, RLS policies, and FK integrity without printing PII.
5. Delete the decrypted plaintext dump immediately and pause/delete the temporary Free project after recording evidence.
