#!/usr/bin/env bash
set -euo pipefail

[[ "${CORTEXA_RECOVERY_TEST:-}" == 1 && "${PGHOST:-}" == 127.0.0.1 ]]
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch"/{bin,source,objects,remote}
export PATH="$scratch/bin:$PATH"
export FIXTURE_REMOTE="$scratch/remote"
export PGSERVICEFILE="$scratch/pg_service.conf"
export BACKUP_S3_ENDPOINT=https://fixture.example.test
export BACKUP_BUCKET=fixture-bucket
export BACKUP_OBJECT_SOURCE="$scratch/source"
export BACKUP_OBJECT_DESTINATION="$scratch/objects"
export BACKUP_AGE_RECIPIENTS="$scratch/recipients"
export BACKUP_AGE_IDENTITY="$scratch/identity"

cat > "$scratch/bin/aws" <<'BASH'
#!/usr/bin/env bash
set -euo pipefail
[[ "$1" == --endpoint-url && "$2" == https://fixture.example.test && "$3" == s3 && "$4" == cp ]]
source=$6
target=$7
if [[ "$source" == s3://fixture-bucket/* ]]; then source="$FIXTURE_REMOTE/${source#s3://fixture-bucket/}"; fi
if [[ "$target" == s3://fixture-bucket/* ]]; then target="$FIXTURE_REMOTE/${target#s3://fixture-bucket/}"; fi
mkdir -p -- "$(dirname "$target")"
cp -- "$source" "$target"
BASH
cat > "$scratch/bin/rclone" <<'BASH'
#!/usr/bin/env bash
set -euo pipefail
[[ "$1" == copy ]]
cp -- "$2/"* "$3/"
BASH
chmod +x "$scratch/bin/"*

age-keygen -o "$BACKUP_AGE_IDENTITY" 2>/dev/null
age-keygen -y "$BACKUP_AGE_IDENTITY" > "$BACKUP_AGE_RECIPIENTS"
printf 'private fixture\n' > "$BACKUP_OBJECT_SOURCE/attachment.txt"
for name in source restored corrupt; do
  database="cortexa_recovery_ci_$name"
  createdb --maintenance-db=postgres "$database"
  printf '[%s]\nhost=%s\ndbname=%s\nuser=%s\n' "$name" "$PGHOST" "$database" "$PGUSER" >> "$PGSERVICEFILE"
done
PGSERVICE=source psql --no-psqlrc -v ON_ERROR_STOP=1 -c "CREATE TABLE marker(value text); INSERT INTO marker VALUES ('verified');"
operations=$(dirname "$0")
stamp=$(PGSERVICE=source bash "$operations/backup.sh")
cmp "$BACKUP_OBJECT_SOURCE/attachment.txt" "$BACKUP_OBJECT_DESTINATION/attachment.txt"
PGSERVICE=restored bash "$operations/restore.sh" "$stamp" cortexa_recovery_ci_restored
[[ $(PGSERVICE=restored psql --no-psqlrc -Atc 'SELECT value FROM marker') == verified ]]
printf 'purposely invalid\n' > "$FIXTURE_REMOTE/postgres/$stamp.dump.age.sha256"
if PGSERVICE=corrupt bash "$operations/restore.sh" "$stamp" cortexa_recovery_ci_corrupt; then exit 1; fi
[[ $(PGSERVICE=corrupt psql --no-psqlrc -Atc "SELECT to_regclass('public.marker') IS NULL") == t ]]
