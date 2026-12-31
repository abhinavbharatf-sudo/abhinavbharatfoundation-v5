# Database Architecture

## Environments

- **Production:** `ehqpudikkkedgmsvycks` (`ap-south-1`, PostgreSQL `17.12.0.009`, Free plan — 0 managed backups, 0 PITR; protected by ABF remote daily DR).
- **Staging:** `vlpschmvotaunsxcunnn` (`ap-south-1`, PostgreSQL `17.12.0.002`, clean baseline with 70 core tables + 11 EDBP tables deployed on Staging).
- **Quarantined:** `dmtetjahbxedugszztla` (`INACTIVE`, permanently blocked).

## Core Principles

1. **Row Level Security (RLS):** Every user-facing table MUST enable RLS with explicit `USING` and `WITH CHECK` clauses anchored to `auth.uid()`. Never use phone-claim `OR` bypasses.
2. **SECURITY DEFINER Hardening:** Every `SECURITY DEFINER` function MUST declare `SET search_path = public, pg_temp` and reject NULL `auth.uid()` explicitly before ownership comparisons.
3. **Concurrency Safety:** Seat/slot allocation MUST acquire row-level locks (`SELECT ... FOR UPDATE`) inside an atomic transaction.
4. **Immutable Auditability:** Consent, booking, and payment capture transitions write immutable audit logs.
5. **Reversible Migrations:** Every forward migration requires a scoped rollback script touching only that module's objects.

See [DATABASE_MIGRATION_STANDARDS.md](../DEVELOPMENT_STANDARDS/DATABASE_MIGRATION_STANDARDS.md).
