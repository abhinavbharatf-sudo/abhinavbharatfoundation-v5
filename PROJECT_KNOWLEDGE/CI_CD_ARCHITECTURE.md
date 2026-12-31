# CI/CD Architecture

Existing workflows in `.github/workflows/` (preserved untouched):

| Workflow | Purpose |
| :--- | :--- |
| `main-ci.yml`, `careers-ci.yml` | Per-portal CI checks |
| `reusable-build.yml` | Shared build pipeline |
| `main-deploy-dryrun.yml`, `careers-deploy-dryrun.yml` | Safe non-destructive deployment dry-runs |
| `main-deploy-live.yml`, `careers-deploy-live.yml` | Live HostingRaja SSH/Rsync deployments |
| `main-rollback.yml`, `careers-rollback.yml` | Per-portal rollback workflows |
| `deploy.yml` | Legacy FTP workflow (neutralized, manual-only, fail-closed) |
| `prod-daily-backup.yml` | Laptop-independent daily full Production DB + 10-bucket Storage backup (`0 21 * * *` = `02:30 IST`) |

## Enforcement Rules

- Never push directly to `main`. Use feature branches and pull requests.
- Never bypass CI failures or weaken workflow permissions (`contents: read` minimum).
- Never modify DR workflows or live deploy workflows without explicit owner approval.
