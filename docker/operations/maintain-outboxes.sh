#!/usr/bin/env bash
set -euo pipefail

settings=${CORTEXA_RELEASE_SETTINGS:-/etc/cortexa}
state=${CORTEXA_RELEASE_STATE:-"$HOME/.cortexa-release"}
exec 9>"$state/rollout.lock"
flock -n 9 || exit 0
read -r bundle < "$state/current"
compose=(docker compose --project-name cortexa --env-file "$settings/host.env"
  --env-file "$bundle/images.env" -f "$bundle/compose.release.yml")

"${compose[@]}" exec -T worker node dist/modules/search-outbox/search-outbox-operations.js prune
"${compose[@]}" exec -T worker node dist/modules/document-processing/document-processing-operations.js prune
"${compose[@]}" exec -T worker node dist/modules/search/embedding-outbox-operations.js prune
"${compose[@]}" exec -T worker node dist/modules/search-outbox/dead-letter-retention.cli.js --prune-resolved --apply
