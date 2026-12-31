# System Architecture

## Repository Layout (`origin/main` @ `44c4a8d`)

- `src/` — React 18 + TypeScript + Vite + Tailwind CSS SPA (hostname-aware routing via `src/lib/config/hostnameRouting.ts`).
- `public-main-domain/` — Isolated static main-domain homepage assets.
- `deployment/` — Backup, encryption (AES-256-GCM), retention, rollback, multi-site registry (`sites.json`), Windows DPAPI vault, and `__tests__/`.
- `.github/workflows/` — CI, dry-run/live deploy, rollback, and `prod-daily-backup.yml`.
- `documentation/` — Existing operational runbooks, security policies, and DR guides.
- `scripts/` — Advisory TypeScript baseline ratchet (`check-typecheck-baseline.mjs`).

## Known Architectural Discrepancy (Recorded Honestly)

- The web repository (`abhinavbharatfoundation-v5`) contains the React/Vite frontend, CI/CD, and DR tooling.
- Separate NestJS backend code and legacy Supabase migrations historically existed in an external local workspace outside this repository. Do not assume files exist here without verifying via `git ls-tree`.
- On `feat/edbp-production-readiness`, new `supabase/migrations/` and `supabase/functions/edbp-razorpay-webhook/` artifacts exist separately from `main`.

See [MODULE_REGISTRY.md](MODULE_REGISTRY.md) and [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).
