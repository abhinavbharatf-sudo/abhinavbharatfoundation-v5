<#
.SYNOPSIS
  Safe Windows Task Scheduler helper for ABF V5 zero-cost local DR backups.
  Defaults to -DryRun so NO task is ever registered or removed without explicit owner approval.
.EXAMPLE
  .\schedule-local-dr.ps1 -Action Status
  .\schedule-local-dr.ps1 -Action Install -DryRun
  .\schedule-local-dr.ps1 -Action Install -Apply -DailyTime "02:30"
  .\schedule-local-dr.ps1 -Action Remove -DryRun
#>
param(
  [ValidateSet('Status', 'Install', 'Remove')]
  [string]$Action = 'Status',
  [string]$TaskName = 'ABF-V5-Local-DR-Daily',
  [string]$DailyTime = '02:30',
  [string]$BackupRoot = 'E:\ABF_V5_DR_BACKUPS',
  [string]$ScriptPath = 'E:\abf-v5-cicd-workspace\deployment\local-dr-backup.mjs',
  [switch]$Apply,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
if (-not $Apply) { $DryRun = $true }

if ($Action -eq 'Status') {
  $task = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  if (-not $task) {
    Write-Output (@{ task_name = $TaskName; registered = $false; mode = 'STATUS' } | ConvertTo-Json)
    exit 0
  }
  $info = Get-ScheduledTaskInfo -TaskName $TaskName
  Write-Output (@{
    task_name = $TaskName
    registered = $true
    state = [string]$task.State
    last_run_time = [string]$info.LastRunTime
    last_task_result = $info.LastTaskResult
    next_run_time = [string]$info.NextRunTime
  } | ConvertTo-Json)
  exit 0
}

if ($Action -eq 'Install') {
  if ($DailyTime -notmatch '^\d{2}:\d{2}$') {
    throw "Invalid DailyTime format (expected HH:mm)"
  }
  # Zero credentials passed in Task Scheduler arguments; uses DPAPI vault + runtime env only.
  $taskArgs = "`"$ScriptPath`" --mode live-prod --backup-root `"$BackupRoot`""
  if ($DryRun) {
    Write-Output (@{
      mode = 'DRY_RUN'
      action = 'WOULD_INSTALL_TASK'
      task_name = $TaskName
      daily_time = $DailyTime
      execute = 'node.exe'
      arguments = $taskArgs
      secrets_in_args = $false
      note = 'Pass -Apply explicitly only after owner approval.'
    } | ConvertTo-Json)
    exit 0
  }
  $act = New-ScheduledTaskAction -Execute 'node.exe' -Argument $taskArgs
  $trg = New-ScheduledTaskTrigger -Daily -At $DailyTime
  $set = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable
  Register-ScheduledTask -TaskName $TaskName -Action $act -Trigger $trg -Settings $set -Description 'ABF V5 zero-cost local encrypted DR backup (DPAPI vault)' -Force | Out-Null
  Write-Output (@{ mode = 'APPLIED'; action = 'INSTALLED'; task_name = $TaskName; daily_time = $DailyTime } | ConvertTo-Json)
  exit 0
}

if ($Action -eq 'Remove') {
  if ($DryRun) {
    Write-Output (@{ mode = 'DRY_RUN'; action = 'WOULD_REMOVE_TASK'; task_name = $TaskName } | ConvertTo-Json)
    exit 0
  }
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  Write-Output (@{ mode = 'APPLIED'; action = 'REMOVED'; task_name = $TaskName } | ConvertTo-Json)
  exit 0
}
