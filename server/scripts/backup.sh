#!/bin/sh
# Cron/nightly entrypoint (run from server/ with DATABASE_URL + BACKUP_PASSPHRASE set).
set -e
cd "$(dirname "$0")/.."
bun scripts/backup.ts
# Optional S3-compatible upload when configured:
# requires AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, S3_BUCKET, S3_ENDPOINT
if [ -n "$S3_BUCKET" ] && command -v aws >/dev/null 2>&1; then
  LATEST=$(ls -1t backups/*.json.enc | head -n 1)
  aws s3 cp "$LATEST" "s3://$S3_BUCKET/greenleaf/$(basename "$LATEST")" ${S3_ENDPOINT:+--endpoint-url "$S3_ENDPOINT"}
fi
