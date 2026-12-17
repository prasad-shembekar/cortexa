#!/usr/bin/env bash
set -euo pipefail

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
export CORTEXA_RELEASE_SETTINGS="$scratch/settings"
export CORTEXA_RELEASE_STATE="$scratch/state"
export ROLLOUT_TEST_LOG="$scratch/calls"
mkdir -p "$scratch/bin" "$CORTEXA_RELEASE_SETTINGS"
export PATH="$scratch/bin:$PATH"

cat > "$scratch/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$ROLLOUT_TEST_LOG"
if [[ "$*" == *' -e DATABASE_URL migrate' ]]; then
  [[ "$DATABASE_URL" == 'postgresql://fixture' ]]
fi
EOF
cat > "$scratch/bin/curl" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
[[ "${FAIL_SMOKE:-}" != 1 ]]
EOF
chmod +x "$scratch/bin/"*
printf 'CORTEXA_DOMAIN=fixture.example.com\n' > "$CORTEXA_RELEASE_SETTINGS/host.env"
printf 'postgresql://fixture\n' > "$CORTEXA_RELEASE_SETTINGS/migration-database-url"

for version in first second; do
  mkdir -p "$scratch/$version"
  touch "$scratch/$version/compose.release.yml"
  for target in API WORKER WEB MIGRATE; do
    printf 'CORTEXA_%s_IMAGE=ghcr.io/example/cortexa/cortexa-%s@sha256:%064d\n' "$target" "${target,,}" 1
  done > "$scratch/$version/images.env"
done

rollout=$(dirname "$0")/rollout-release.sh
bash "$rollout" apply "$scratch/first"
if FAIL_SMOKE=1 bash "$rollout" apply "$scratch/second"; then exit 1; fi
[[ $(<"$CORTEXA_RELEASE_STATE/current") == "$scratch/first" ]]
CORTEXA_ROLLBACK_SCHEMA_COMPATIBLE=yes bash "$rollout" rollback
[[ ! -e "$CORTEXA_RELEASE_STATE/pending" ]]
bash "$rollout" apply "$scratch/second"
[[ $(<"$CORTEXA_RELEASE_STATE/previous") == "$scratch/first" ]]
if bash "$rollout" rollback; then exit 1; fi
before=$(grep -c ' -e DATABASE_URL migrate' "$ROLLOUT_TEST_LOG")
CORTEXA_ROLLBACK_SCHEMA_COMPATIBLE=yes bash "$rollout" rollback
[[ $(<"$CORTEXA_RELEASE_STATE/current") == "$scratch/first" ]]
[[ $(grep -c ' -e DATABASE_URL migrate' "$ROLLOUT_TEST_LOG") == "$before" ]]
