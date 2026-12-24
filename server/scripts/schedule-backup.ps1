# Installs a Windows Scheduled Task for the nightly encrypted backup.
# Run once as administrator of the bistro mini-PC:
#   powershell -ExecutionPolicy Bypass -File scripts/schedule-backup.ps1
# Requires server/.env with DATABASE_URL, BACKUP_PASSPHRASE, and (optionally) S3_* credentials.

$Repo = Split-Path -Parent $PSScriptRoot
$TaskName = 'GreenleafNightlyBackup'
$Action = New-ScheduledTaskAction `
  -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\backup.ps1`"" `
  -WorkingDirectory $Repo

$Trigger = New-ScheduledTaskTrigger -Daily -At '11:30PM'
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Force
Write-Host "Scheduled task '$TaskName' registered (daily 23:30)."
