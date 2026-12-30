# HostingRaja & DNS Recovery Runbook (ABF V5)

**Scope:** `abfindiagov.org` (Main) · `careers.abfindiagov.org` (Careers) · `partners.abfindiagov.org` (Planned)  
**Additional Cost:** **₹0** | **Status:** Manual recovery runbook (no live DNS/cPanel changes made)

## 1. Site Docroots & Isolation
- **`#main` (`abfindiagov.org`):** `public_html` (must remain Under Construction until owner authorizes launch)
- **`#careers` (`careers.abfindiagov.org`):** `careers.abfindiagov.org` (isolated from Main)
- **`#partners` (`partners.abfindiagov.org`):** `partners.abfindiagov.org` (`planned_not_deployed`)

## 2. Read-Only Configuration Snapshot (Manual Owner Export)
Export and store inside `E:\ABF_V5_DR_BACKUPS\metadata\` (never commit secrets):
- DNS zone records (`A`, `AAAA`, `CNAME`, `MX`, `TXT`, `NS`)
- cPanel `.htaccess`, PHP version/ini, SSL certificate expiry dates, cron jobs, email routing settings

## 3. Recovery Scenarios
1. **File corruption / accidental deletion (single site):** Run `main-rollback.yml` or `careers-rollback.yml` with exact verified `.tar.gz` archive name and SHA-256 check (`DRY_RUN=true` first).
2. **HostingRaja outage:** Wait for provider ETA; if prolonged, deploy static `dist/` builds from GitHub `main` to a ₹0 static fallback host (e.g., Cloudflare Pages free tier — requires separate owner approval to change DNS).
3. **DNS failure / subdomain misrouting:** Restore exported DNS zone records in registrar/DNS panel; verify HTTPS + live health check URLs.
4. **SSL expiration:** Re-issue AutoSSL / Let's Encrypt certificate via cPanel (₹0).
5. **Full hosting migration:** Provision new host → create isolated docroots → deploy verified builds → copy `.htaccess` → point DNS → verify TLS & health checks.
