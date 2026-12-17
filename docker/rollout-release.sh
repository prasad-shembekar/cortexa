#!/usr/bin/env bash
set -euo pipefail
umask 077

mode=${1:-}
bundle=${2:-}
settings=${CORTEXA_RELEASE_SETTINGS:-/etc/cortexa}
state=${CORTEXA_RELEASE_STATE:-"$HOME/.cortexa-release"}

if [[ "$mode" != apply && "$mode" != rollback ]]; then
  echo 'Usage: rollout-release.sh apply BUNDLE | rollback' >&2
  exit 2
fi

mkdir -p "$state"
exec 9>"$state/rollout.lock"
flock -n 9 || { echo 'Another release is in progress.' >&2; exit 1; }

if [[ "$mode" == rollback ]]; then
  restore="$state/previous"
  if [[ -e "$state/pending" ]]; then restore="$state/current"; fi
  [[ -r "$restore" ]] || { echo 'No previous verified release is available.' >&2; exit 1; }
  read -r bundle < "$restore"
  if [[ "${CORTEXA_ROLLBACK_SCHEMA_COMPATIBLE:-}" != yes ]]; then
    echo 'Confirm schema compatibility with CORTEXA_ROLLBACK_SCHEMA_COMPATIBLE=yes.' >&2
    exit 1
  fi
fi

bundle=$(realpath "$bundle")
[[ -f "$bundle/images.env" && -f "$bundle/compose.release.yml" ]]
for target in API WORKER WEB MIGRATE; do
  grep -Eq "^CORTEXA_${target}_IMAGE=ghcr\.io/[a-z0-9][a-z0-9._/-]*/cortexa-${target,,}@sha256:[a-f0-9]{64}$" "$bundle/images.env"
done
[[ $(wc -l < "$bundle/images.env") -eq 4 ]]

compose=(docker compose --project-name cortexa --env-file "$settings/host.env"
  --env-file "$bundle/images.env" -f "$bundle/compose.release.yml")
if [[ -f "$settings/enable-scanner" ]]; then
  compose+=(-f "$bundle/compose.scanner.yml")
fi
if [[ -f "$settings/enable-observability" ]]; then
  compose+=(-f "$bundle/compose.observability.yml")
fi
if [[ -f "$settings/enable-provider-ca" ]]; then
  compose+=(-f "$bundle/compose.provider-ca.yml")
fi
# Host settings are operator-managed Compose configuration rather than shell code.
domain=$(sed -nE 's/^CORTEXA_DOMAIN=([a-zA-Z0-9.-]+)$/\1/p' "$settings/host.env")
[[ "$domain" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}$ ]]

# Keep host process variables from overriding the checksum-verified image selection.
unset CORTEXA_API_IMAGE CORTEXA_WORKER_IMAGE CORTEXA_WEB_IMAGE CORTEXA_MIGRATE_IMAGE
"${compose[@]}" config --quiet
"${compose[@]}" --profile release pull
if [[ "$mode" == apply ]]; then
  migration_url=$(<"$settings/migration-database-url")
  [[ -n "$migration_url" ]]
  printf '%s\n' "$bundle" > "$state/pending"
  DATABASE_URL="$migration_url" "${compose[@]}" run --rm -T -e DATABASE_URL migrate
fi
"${compose[@]}" up -d --wait --wait-timeout 180
"${compose[@]}" exec -T api node -e "
  fetch('http://127.0.0.1:3001/health/ready', {signal: AbortSignal.timeout(10000)})
    .then(response => { if (!response.ok) process.exitCode = 1 })
    .catch(() => { process.exitCode = 1 })
"
for route in /health/live / /login; do
  curl --fail --silent --show-error --retry 5 --retry-all-errors --max-time 20 "https://${domain}${route}" >/dev/null
done

if [[ -r "$state/current" ]]; then
  read -r current < "$state/current"
  if [[ "$current" != "$bundle" ]]; then
    printf '%s\n' "$current" > "$state/previous.new"
    mv "$state/previous.new" "$state/previous"
  fi
fi
printf '%s\n' "$bundle" > "$state/current.new"
mv "$state/current.new" "$state/current"
rm -f -- "$state/pending"
