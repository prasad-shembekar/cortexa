#!/usr/bin/env bash
set -euo pipefail
umask 077

: "${PGSERVICE:?Configure the PostgreSQL backup service}" "${PGSERVICEFILE:?}"
: "${BACKUP_S3_ENDPOINT:?}" "${BACKUP_BUCKET:?}" "${BACKUP_AGE_RECIPIENTS:?}"
: "${BACKUP_OBJECT_SOURCE:?}" "${BACKUP_OBJECT_DESTINATION:?}"
[[ "$BACKUP_S3_ENDPOINT" == https://* ]]
[[ "$BACKUP_BUCKET" =~ ^[a-z0-9][a-z0-9-]+$ ]]
[[ "$BACKUP_OBJECT_SOURCE" != "$BACKUP_OBJECT_DESTINATION" ]]

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
stamp=$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 6)
object="postgres/$stamp.dump.age"

pg_dump --format=custom --no-owner --no-acl --lock-wait-timeout=30s \
  | age --recipients-file "$BACKUP_AGE_RECIPIENTS" --output "$scratch/database.dump.age"
rclone copy "$BACKUP_OBJECT_SOURCE" "$BACKUP_OBJECT_DESTINATION" --immutable --transfers 4 --checkers 8
aws --endpoint-url "$BACKUP_S3_ENDPOINT" s3 cp --only-show-errors \
  "$scratch/database.dump.age" "s3://$BACKUP_BUCKET/$object"
sha256sum "$scratch/database.dump.age" | cut -d' ' -f1 > "$scratch/checksum"
aws --endpoint-url "$BACKUP_S3_ENDPOINT" s3 cp --only-show-errors \
  "$scratch/checksum" "s3://$BACKUP_BUCKET/$object.sha256"
printf '%s\n' "$stamp"
