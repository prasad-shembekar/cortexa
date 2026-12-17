#!/usr/bin/env bash
set -euo pipefail
umask 077

bundle=${1:?Release artifact directory required}
: "${DEPLOY_HOST:?}" "${DEPLOY_USER:?}" "${DEPLOY_KEY:?}" "${DEPLOY_KNOWN_HOSTS:?}"
[[ "$DEPLOY_HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]]
[[ "$DEPLOY_USER" =~ ^[a-z_][a-z0-9_-]*$ ]]
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ && "$GITHUB_RUN_ID" =~ ^[0-9]+$ && "$GITHUB_RUN_ATTEMPT" =~ ^[0-9]+$ ]]
(
  cd "$bundle"
  sha256sum --strict --check SHA256SUMS
)
keys=$(mktemp -d)
trap 'rm -rf -- "$keys"' EXIT
printf '%s\n' "$DEPLOY_KEY" > "$keys/key"
printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > "$keys/known_hosts"
ssh_options=(-i "$keys/key" -o BatchMode=yes -o StrictHostKeyChecking=yes
  -o "UserKnownHostsFile=$keys/known_hosts" -o ConnectTimeout=15)
target="$DEPLOY_USER@$DEPLOY_HOST"
incoming=".cortexa-release/releases/$GITHUB_SHA-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
ssh "${ssh_options[@]}" "$target" "umask 077; mkdir -p .cortexa-release/releases; mkdir '$incoming'"
scp -r "${ssh_options[@]}" "$bundle/"* "$target:$incoming/"
ssh "${ssh_options[@]}" "$target" "cd '$incoming' && sha256sum --strict --check SHA256SUMS && bash rollout-release.sh apply ."
