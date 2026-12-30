# Storage Recovery Runbook (ABF V5)

**Source Backup Root:** `E:\ABF_V5_DR_BACKUPS\storage\` (10/10 encrypted `.tar.gz.enc` archives, `SHA256_OK=true`)  
**Current Reconciled Production Count:** **`0` objects across all 10 private buckets** (verified via live read-only SQL `SELECT count(*) FROM storage.objects` = `0`).

## Approved Private Buckets (10)
`appointment-letters`, `candidate-docs`, `candidate-documents`, `certificates`, `grievance-attachments`, `health-cards`, `job-postings`, `soil-reports`, `vault-files`, `workforce-identity`.

## Isolated Recovery Procedure
1. Verify `.sha256` sidecar for each bucket's `.tar.gz.enc` file.
2. Decrypt into a disposable temp directory using `encrypt-backup.mjs decrypt` + DPAPI vault (never overwrite source backups).
3. Extract with `tar -xzf` and verify `storage-<bucket>-manifest.json`, object counts, paths, sizes, and per-object SHA-256 hashes.
4. Confirm private bucket access rules (`public: false`) and `dr_storage_exporter` least-privilege RLS policies (`14` policies on `storage.objects`) before any approved restore.
5. **Never** restore into Production or Staging without explicit owner authorization.
6. Delete the extracted plaintext temp directory immediately after verification.
