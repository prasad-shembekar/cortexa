#!/usr/bin/env bash
set -euo pipefail
umask 077

stamp=${1:?Provide a completed backup identifier}
target=${2:?Provide the dedicated recovery database name}
: "${PGSERVICE:?Configure a separate PostgreSQL recovery service}" "${PGSERVICEFILE:?}"
: "${BACKUP_S3_ENDPOINT:?}" "${BACKUP_BUCKET:?}" "${BACKUP_AGE_IDENTITY:?}"
[[ "$stamp" =~ ^[0-9]{8}T[0-9]{6}Z-[a-f0-9]{12}$ ]]
[[ "$target" =~ ^cortexa_recovery_[a-z0-9_]{1,40}$ ]]
[[ "$BACKUP_S3_ENDPOINT" == https://* ]]
[[ "$BACKUP_BUCKET" =~ ^[a-z0-9][a-z0-9-]+$ ]]

identity=$(psql --dbname "service=$PGSERVICE" --no-psqlrc --set ON_ERROR_STOP=1 --tuples-only --no-align \
  --command 'SELECT current_database()')
[[ "$identity" == "$target" ]] || { echo 'Recovery connection points at a different database.' >&2; exit 1; }
empty=$(psql --dbname "service=$PGSERVICE" --no-psqlrc --set ON_ERROR_STOP=1 --tuples-only --no-align \
  --command "SELECT NOT EXISTS (SELECT 1 FROM pg_class JOIN pg_namespace ON pg_namespace.oid = relnamespace WHERE nspname = 'public' AND relkind IN ('r', 'p', 'm'))")
[[ "$empty" == t ]] || { echo 'Recovery database already contains application data.' >&2; exit 1; }

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
object="postgres/$stamp.dump.age"
for file in checksum database.dump.age; do
  remote="$object"
  if [[ "$file" == checksum ]]; then remote="$object.sha256"; fi
  aws --endpoint-url "$BACKUP_S3_ENDPOINT" s3 cp --only-show-errors \
    "s3://$BACKUP_BUCKET/$remote" "$scratch/$file"
done
expected=$(<"$scratch/checksum")
actual=$(sha256sum "$scratch/database.dump.age" | cut -d' ' -f1)
[[ "$expected" == "$actual" ]] || { echo 'Backup checksum verification failed.' >&2; exit 1; }
age --decrypt --identity "$BACKUP_AGE_IDENTITY" --output "$scratch/database.dump" "$scratch/database.dump.age"
pg_restore --dbname "service=$PGSERVICE" --single-transaction --no-owner --no-acl "$scratch/database.dump"
printf 'Restored %s into %s.\n' "$stamp" "$target"
