# Offsite Backup Provider Selection & Setup (`ABF V5`)

> **Status:** Adapter code (`deployment/replicate-backup-offsite.mjs --provider s3-compatible`) is **IMPLEMENTED** and syntactically/locally tested. Live remote replication is **BLOCKED_EXTERNAL_DEPENDENCY** until the owner provisions a private bucket and supplies credentials via GitHub Secrets / secure environment variables. **No accounts or paid subscriptions have been created.**

---

## 1. Provider Evaluation & Comparison

| Criteria | Cloudflare R2 | Backblaze B2 | AWS S3 | Google Cloud Storage |
| :--- | :--- | :--- | :--- | :--- |
| **Free Tier** | 10 GB-month storage, 1M Class A ops, 10M Class B ops, **0 egress fees** | 10 GB storage, daily free egress (3× average storage) | 5 GB (12 months only, new accounts) | 5 GB Standard (select US regions only) |
| **Encryption at Rest / In Transit** | Automatic AES-256-GCM at rest; TLS 1.2+ in transit | AES-256 SSE-B2 / SSE-C at rest; TLS 1.2+ in transit | SSE-S3 / SSE-KMS at rest; TLS 1.2+ in transit | Google-managed AES-256 / CMEK at rest; TLS 1.2+ in transit |
| **Private Bucket Support** | Private by default (no public access unless explicitly enabled) | Private by default | Private by default (Block Public Access enforced) | Private by default (Uniform Bucket-Level Access) |
| **S3-Compatible API / CLI** | Native S3 API (SigV4), `aws` CLI / `rclone` / `wrangler` | Native S3-compatible API (SigV4), `b2` CLI / `aws` CLI / `rclone` | Reference S3 API (SigV4), `aws` CLI | XML S3-compat interoperability (HMAC keys), `gcloud` / `rclone` |
| **Storage Pricing (approx.)** | ~$0.015 / GB-month | ~$0.006 / GB-month | ~$0.023 / GB-month (Standard) | ~$0.020 / GB-month (Standard) |
| **Egress Pricing** | **$0.00 / GB** (zero egress) | $0.01 / GB beyond free tier | ~$0.09 / GB (first 10 TB/month) | ~$0.12 / GB (internet egress) |
| **IAM / Least-Privilege** | Bucket-scoped API tokens (`Object Read & Write`) | Bucket-scoped Application Keys (prefix & read/write caps) | Fine-grained IAM policies + Bucket Policies + KMS | Fine-grained IAM + HMAC service account keys |
| **Portability** | High (standard S3 SigV4 endpoint, zero egress penalty to migrate) | High (standard S3 SigV4 endpoint, low egress cost) | High (canonical S3 API, highest exit egress cost) | Medium (requires HMAC interop keys, high exit egress cost) |

### Recommended Choice: **Cloudflare R2** (Runner-up: **Backblaze B2**)

**Justification:**
1. **Zero egress fees** — Critical for disaster recovery restore drills and future provider migration (no vendor lock-in penalty when pulling multi-GB backups out).
2. **Always-on 10 GB free tier** — Easily covers compressed site archives and database dumps during initial production DR activation without immediate billing.
3. **Native S3 SigV4 API** — Works directly with the zero-dependency `deployment/replicate-backup-offsite.mjs --provider s3-compatible` adapter using `OFFSITE_REGION=auto`.
4. **Private by default & AES-256 encryption** — Meets security baseline out of the box with no extra KMS surcharge.
5. **Runner-up (Backblaze B2):** Consider B2 if very large long-term archives (>100 GB) are expected, where B2's ~$0.006/GB-month storage rate plus S3 Object Lock immutability is cost-effective.

> **Note:** For any S3-compatible provider (Cloudflare R2, Backblaze B2, AWS S3, or MinIO), `replicate-backup-offsite.mjs` uses standard path-style HTTPS AWS Signature Version 4 (`SigV4`) and requires zero provider-specific SDKs.

---

## 2. Required Environment Variables / GitHub Secrets

Configure these in **GitHub Actions Repository/Environment Secrets** (or a root-only `.env` file on the backup runner). **Never commit values to Git or print them in logs.**

| Variable / Secret | Required | Default | Description / Example |
| :--- | :---: | :---: | :--- |
| `OFFSITE_BUCKET` | **Yes** | — | Private bucket name (lowercase, e.g., `abf-v5-prod-backups`) |
| `OFFSITE_ENDPOINT` | **Yes** | — | HTTPS S3-compatible endpoint (e.g., `https://<account-id>.r2.cloudflarestorage.com` for R2, `https://s3.us-west-004.backblazeb2.com` for B2) |
| `OFFSITE_ACCESS_KEY_ID` | **Yes** | — | Bucket-scoped S3 Access Key ID |
| `OFFSITE_SECRET_ACCESS_KEY` | **Yes** | — | Bucket-scoped S3 Secret Access Key |
| `OFFSITE_REGION` | No | `auto` | Signing region (`auto` for Cloudflare R2, e.g., `us-west-004` for B2, `ap-south-1` for AWS S3) |
| `OFFSITE_PREFIX` | No | *(empty)* | Optional safe key prefix (e.g., `prod/hostingraja` or `prod/supabase-db`); traversal segments (`..`) are rejected |

### Test-Only Flag
- `OFFSITE_ALLOW_INSECURE_TEST=1` — **DO NOT set in production.** Permits plaintext `http://` **only** when `OFFSITE_ENDPOINT` points to loopback (`127.0.0.1`, `localhost`, or `::1`) for automated local mock-server tests.

### Usage

```bash
# Dry-run validation (verifies env, HTTPS endpoint, archive & SHA-256 without uploading)
node deployment/replicate-backup-offsite.mjs \
  --archive /path/to/backup.tar.gz \
  --provider s3-compatible \
  --dry-run

# Live replication (preflight HEAD -> PUT archive[.enc] + .sha256 + optional .manifest.json + optional .meta.json + .offsite-receipt.json -> post-upload HEAD verification)
node deployment/replicate-backup-offsite.mjs \
  --archive /path/to/backup.tar.gz.enc \
  --provider s3-compatible
```

---

## 3. IAM Least-Privilege & Bucket Security Checklist

- [ ] **Private bucket only:** Block all public access, disable anonymous listings, and do not attach a public custom domain.
- [ ] **Encryption at rest:** Verify server-side encryption (AES-256 / SSE) is enabled (default on R2/B2/S3/GCS).
- [ ] **Encryption in transit:** Enforce HTTPS/TLS 1.2+ only (the script independently refuses plaintext `http://` endpoints).
- [ ] **Bucket-scoped credentials:** Restrict the API token / Application Key / IAM user strictly to the single backup bucket (and optional prefix).
- [ ] **Minimal actions only:** Grant only `PutObject` and `GetObject`/`HeadObject` on backup objects. **Do NOT grant `DeleteObject` or account-wide admin permissions** to the replication key. *(Note: Cloudflare R2's built-in "Object Read & Write" template permits delete by default; pair with Bucket Lock / Lifecycle Retention rules to protect stored archives.)*
- [ ] **Separate failure domain:** Store backups in a separate provider/account from HostingRaja and Supabase so a single compromised credential cannot destroy both live data and backups.
- [ ] **Immutability / Retention (recommended):** Enable Bucket Versioning or Object Lock / Lifecycle Retention rules so backups cannot be silently overwritten or prematurely deleted.
- [ ] **Credential rotation:** Rotate `OFFSITE_ACCESS_KEY_ID` / `OFFSITE_SECRET_ACCESS_KEY` periodically and immediately after any suspected exposure.
- [ ] **No secrets in logs:** The script never prints credentials, `Authorization` headers, or presigned URLs.

---

## 4. Verification Guarantees of `replicate-backup-offsite.mjs`

1. Validates pre-replication SHA-256 of the archive against `<archive>.sha256` before any network call.
2. Enforces `https://` endpoint and rejects embedded URL credentials or query strings.
3. Uses AWS Signature Version 4 (`SigV4`) with exact payload SHA-256 (`x-amz-content-sha256`).
4. Runs preflight `HEAD` checks on every target key and **refuses to overwrite** any existing artifact.
5. Uploads archive (`.tar.gz`, `.dump`, `.tar.gz.enc`, or `.dump.enc`) + `.sha256` + optional `.manifest.json` + optional `.meta.json` + `.offsite-receipt.json`.
6. Runs post-upload `HEAD` verification checking HTTP `200` and exact `Content-Length` match.
7. Fails closed (non-zero exit code) on missing env vars, invalid URLs, checksum mismatch, overwrite conflict, or HTTP error. *(Note: Multi-artifact S3 `PUT` is not transactional; if a later sidecar `PUT` fails, earlier uploaded objects remain in the bucket and must be reviewed/cleaned manually before retrying.)*
