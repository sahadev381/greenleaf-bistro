# Nightly backup entrypoint (Windows Task Scheduler).
# Loads server/.env, creates an AES-256-GCM encrypted snapshot, and
# uploads to S3-compatible storage when S3_BUCKET is configured.
$ErrorActionPreference = 'Stop'
$ServerDir = Split-Path -Parent $PSScriptRoot
Set-Location $ServerDir

if (Test-Path .env) {
  foreach ($line in Get-Content .env) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
      $key = $Matches[1]
      $val = $Matches[2].Trim().Trim('"')
      if (-not (Test-Path "env:$key")) { [Environment]::SetEnvironmentVariable($key, $val, 'Process') }
    }
  }
}

bun scripts/backup.ts
if ($LASTEXITCODE -ne 0) { throw 'Backup failed' }

if ($env:S3_BUCKET -and (Get-Command aws -ErrorAction SilentlyContinue)) {
  $latest = Get-ChildItem backups/*.json.enc | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($latest) {
    $s3Uri = "s3://$($env:S3_BUCKET)/greenleaf/$($latest.Name)"
    if ($env:S3_ENDPOINT) {
      aws s3 cp $latest.FullName $s3Uri --endpoint-url $env:S3_ENDPOINT
    } else {
      aws s3 cp $latest.FullName $s3Uri
    }
    if ($LASTEXITCODE -ne 0) { throw 'S3 upload failed' }
    Write-Host "Uploaded $($latest.Name) to $s3Uri"
  }
}
