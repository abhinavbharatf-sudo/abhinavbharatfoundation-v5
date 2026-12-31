# Module Registry

| Module | Location | Current Lifecycle State | Doc Link |
| :--- | :--- | :--- | :--- |
| Main Website | `public-main-domain/`, `src/pages/` | **Deployed** (Under Construction preserved; CI Run `53004075844` `PASS` on `222f5ec`) | [MAIN_WEBSITE.md](../PROJECT_MODULES/MAIN_WEBSITE.md) |
| Careers Portal (RMS) | `src/careers/` | **Deployed** (Production; 429 suite: `419 pass, 0 fail, 10 skip`; CI Run `53004075966` `PASS`) | [CAREERS.md](../PROJECT_MODULES/CAREERS.md) |
| Universal Governance | `AGENTS.md`, `scripts/governance*.mjs`, `.github/workflows/governance-ci.yml` | **Active on `main`** (PR #8 @ `222f5ec`; `16/16` checks, `19/19` negative tests) | [AGENTS.md](../AGENTS.md) |
| EDBP | `src/edbp/`, `supabase/` *(branch `feat/edbp-production-readiness` @ `d0617d1`)* | **Tested / Staging Deployed** (pending webhook secret & auth JWT bridge; Production `NOT AUTHORIZED`) | [EDBP.md](../PROJECT_MODULES/EDBP.md) |
| MAHA-AGRI / EDP | `src/modules/` | **Frontend Implemented** (external NestJS backend `UNVERIFIED`) | [MAHA_AGRI.md](../PROJECT_MODULES/MAHA_AGRI.md) |
| Shared Services | `src/lib/`, `src/services/`, `src/components/` | **Deployed** (hardcoded CRM admin login removed in `0fa7394`) | [SHARED_SERVICES.md](../PROJECT_MODULES/SHARED_SERVICES.md) |
| Disaster Recovery | `deployment/`, `.github/workflows/prod-daily-backup.yml` | **Checkpoint Locked / Manual Run #2 Verified** (first scheduled cron `NOT VERIFIED`; R-02 `BLOCKED`) | [DISASTER_RECOVERY.md](DISASTER_RECOVERY.md) |
| Partners Subdomain | `deployment/sites.json` (`partners`) | **Planned** (`planned_not_deployed`) | [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) |
