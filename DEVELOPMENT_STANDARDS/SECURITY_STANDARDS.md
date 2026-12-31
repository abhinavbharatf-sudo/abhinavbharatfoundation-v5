# Security Standards

## Mandatory Controls

- **Auth & Access Control:** Enforce `auth.uid()` + role checks on every protected route, RPC, and RLS policy.
- **RLS:** Enable on every table; include `USING` + `WITH CHECK`; prohibit phone-claim `OR` bypasses.
- **Injection:** Parameterized queries / Supabase query builder only; never concatenate untrusted input into SQL or shell commands (no `eval`).
- **XSS / CSRF / SSRF:** Escape untrusted content, avoid `dangerouslySetInnerHTML`, enforce strict allowlists for outbound URLs, use HTTPS only.
- **File Uploads:** Restrict MIME type, size, and private storage paths; sanitize filenames.
- **Rate Limiting & Sessions:** Protect OTP, login, and payment endpoints; enforce short-lived tokens and expiry checks.
- **Payments & Webhooks:** Constant-time HMAC-SHA256 over raw body, replay protection via `UNIQUE (event_id)`, `service_role`-only settlement RPCs.
- **Secrets & PII:** Never commit `.env`, keys, dumps, DPAPI vaults, or tokens. Mask PII in logs/reports/screenshots.
- **Security Headers:** Maintain strict CSP/HSTS/X-Content-Type-Options on hosting layer.

## Compatible Free Security Tools (Evaluated — Do Not Install Blindly)

| Tool | Purpose | License / Cost | Notes |
| :--- | :--- | :--- | :--- |
| `npm audit` | Dependency vulnerabilities | Built into npm / ₹0 | Available now |
| ESLint security rules | Static JS/TS checks | MIT / ₹0 | Compatible with existing ESLint 9 |
| Gitleaks | Secret scanning in Git | MIT / ₹0 | Verify binary before CI adoption |
| Trivy | Filesystem/container/dep scan | Apache-2.0 / ₹0 | Good free CI option |
| OSV-Scanner | Open-source vuln DB scan | Apache-2.0 / ₹0 | Lightweight CLI |
| Semgrep Community Edition | Static security rules | LGPL-2.1 / ₹0 | Check rule pack licensing before use |
