# Local DR Scheduling Guide (Windows Task Scheduler — ₹0)

**Script:** `deployment/schedule-local-dr.ps1` (defaults to `-DryRun`; **NO task is registered automatically**)

## Commands
- Check status: `.\deployment\schedule-local-dr.ps1 -Action Status`
- Preview daily install: `.\deployment\schedule-local-dr.ps1 -Action Install -DryRun`
- Register (owner approval only): `.\deployment\schedule-local-dr.ps1 -Action Install -Apply -DailyTime "02:30"`
- Preview removal: `.\deployment\schedule-local-dr.ps1 -Action Remove -DryRun`

## Security Properties
- Uses existing DPAPI vault (`%LOCALAPPDATA%\ABF-V5-DR\backup-key.dpapi`).
- Passes **zero** credentials in Task Scheduler arguments.
- Prevents overlapping runs via `IgnoreNew` + `.locks/dr-operation.lock`.
- Writes secret-free JSON logs to `E:\ABF_V5_DR_BACKUPS\logs\`.
- Note: live unattended runs require runtime DB/Storage credentials to be supplied securely via DPAPI or skipped cleanly (`BLOCKED`) when absent.
