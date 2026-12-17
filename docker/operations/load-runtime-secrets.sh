#!/usr/bin/env bash
set -euo pipefail
umask 077

environment=${1:-}
settings=${2:-/etc/cortexa}
[[ "$environment" == staging || "$environment" == production ]]
[[ -d "$settings" ]]
scratch=$(mktemp -d "$settings/.secrets.XXXXXX")
trap 'rm -rf -- "$scratch"' EXIT

for name in runtime-env migration-database-url; do
  aws secretsmanager get-secret-value --secret-id "cortexa/$environment/$name" \
    --query SecretString --output text > "$scratch/$name"
  [[ -s "$scratch/$name" && $(<"$scratch/$name") != None ]]
done
grep -Eq '^DATABASE_URL=.+' "$scratch/runtime-env"
grep -Eq '^NODE_ENV=production$' "$scratch/runtime-env"
[[ $(wc -l < "$scratch/migration-database-url") -eq 1 ]]
grep -Eq '^postgres(ql)?://' "$scratch/migration-database-url"
mv -- "$scratch/runtime-env" "$settings/runtime.env"
mv -- "$scratch/migration-database-url" "$settings/migration-database-url"
