# Cortexa release deployment

Use a dedicated Docker host per environment, a private R2 bucket per environment, and separately managed PostgreSQL 17 with pgvector, Redis, and OpenSearch reachable from each host. The repository supplies a non-root API, web and worker image, a migration image, and a same-origin Caddy proxy. The proxy is the only service with host ports. Budget for the host, managed data services, object storage and traffic, and metered AI/OCR calls. Size production from observed workloads and confirm provider pricing before provisioning.

The Compose configuration covers application rollout on the host. Managed service provisioning, recovery rehearsal, environment protection and live verification remain release gates. Use [the release matrix](./acceptance.md) to track those gates.

## Prepare each environment

1. Point the environment hostname to the host and allow inbound TCP 80 and 443. Restrict shell administration to the operations network.
2. Create a database with pgvector support. Use TLS with certificate verification for managed database, Redis and OpenSearch connections, and private networking where the providers support it. Use a direct database URL with schema permissions for migrations and a separate pooled application URL with table permissions when the provider supports this. The commands below take the migration URL separately.
3. Give the application credentials access only to its private R2 bucket. Set a separate lifecycle and backup policy per environment. Keep the host's Compose interpolation file separate from its runtime credential file. Use [the configuration template](../../.env.example) as a reference. Remove unused blank optional URL entries before loading the runtime file.
4. Build, test, and publish the four image targets from one approved commit. Record immutable digests in a file based on [the Compose template](../../docker/.env.release.example). Images must originate from the same commit. Keep the default web build argument `NEXT_PUBLIC_API_URL=/v1` for this topology.
5. Keep an independently restorable database backup and the preceding release's image manifest before changing an existing environment.

For invitation email, configure Resend with a verified sending domain and set all four invitation mail variables together. The token key must be 32 random bytes represented as 64 hexadecimal characters. Keep the sending identity, application origin, and token key stable while deliveries are pending. The worker retries transient failures under [Resend's idempotency key](https://resend.com/changelog/idempotency-keys) within a 20-hour delivery window. A failed delivery can be remediated by revoking the invitation and creating a new one.

The same configuration delivers account verification and password recovery mail. Production requires email verification for registrations. If mail is unavailable, new registrations return an explicit service-unavailable response. Accounts present before the account-lifecycle migration retain their existing sign-in access. Verification links expire after one hour, recovery links after 30 minutes, and the originating browser never sends the email-link fragment in its page request. Rotate the token key during a maintenance window and request fresh links for messages still queued under the old key.

### Malware scanner

Provide a private ClamAV daemon reachable only by application workers. Set `CLAMAV_HOST` and `CLAMAV_PORT`. Keep signatures current and restrict daemon access with network controls. Configure `StreamMaxLength` and `MaxFileSize` at or above `UPLOAD_MAX_BYTES`; set appropriate archive recursion and expanded-size limits and enable `AlertExceedsMax` and `AlertEncrypted` so uninspectable data does not silently pass. [ClamAV daemon configuration reference](https://github.com/Cisco-Talos/clamav/blob/main/docs/man/clamd.conf.5.in)

To run ClamAV on the application host, pin `CORTEXA_CLAMAV_IMAGE` to an approved ClamAV image digest and append `-f docker/compose.scanner.yml` wherever you invoke the release Compose manifest. Only the worker joins the private scanner bridge. The scanner publishes no host port and keeps signatures in a persistent volume. Allow its signature updater to reach its upstream mirrors, and confirm the first signature refresh and readiness before testing uploads. [ClamAV Docker reference](https://docs.clamav.net/manual/Installing/Docker.html)

While verification is pending or the scanner is unavailable, users cannot download attachments or use them in text previews or AI retrieval. A positive verdict quarantines the object. The worker queues quarantined bytes for deletion after `QUARANTINED_ATTACHMENT_RETENTION_DAYS`, which defaults to 30. Set it to 0 when the environment requires manual retention. The attachment retains its quarantine status after cleanup. The migration requeues previously completed R2 uploads for scanning, so deploy the scanner and worker before reopening attachment downloads. Verify clean and detected fixture behavior in staging and monitor processing failures.

Set `DOCUMENT_OCR_ENGINE=tesseract` on the worker for local OCR with the packaged English language data. For a remote OCR service, use `DOCUMENT_OCR_ENGINE=http` and an HTTPS `DOCUMENT_OCR_ENDPOINT`. Exercise both a scanned PDF and an image in staging, and verify a clean PDF produces a private first-page thumbnail and preview.

Attachment deletion removes database access and queues search and managed R2 cleanup in the same transaction. Run the worker continuously to process the cleanup queue. Alert when the oldest `ManagedObjectDeletion.createdAt` exceeds the environment's deletion target. Pending rows survive restarts and retry indefinitely with backoff during storage outages. Keep the worker's object deletion permissions in place until that queue drains.

Uploads reserve a cleanup job before writing bytes to R2. A successful attachment transaction consumes the reservation. If an upload fails or a process stops before committing, the worker may collect the object after the 15-minute reservation expires. Account for this normal reservation window when setting the queue age alert.

Set `WORKSPACE_ATTACHMENT_MAX_BYTES` and `WORKSPACE_DOCUMENT_JOBS_PER_DAY` to size workspace budgets. Defaults are 5 GiB and 250 requests per UTC day. Storage includes current attachments, retained versions and uploads awaiting completion or object cleanup. User-initiated uploads, retries and file restoration consume processing requests.

Account deletion revokes sign-in access immediately and queues deletion of personal workspace data. Shared records retain a pseudonymous author. Monitor the age of pending `AccountErasure.requestedAt` rows, the R2 deletion queue, and search outbox dead letters. Include deletion of a populated personal workspace and preservation of shared work in staging acceptance. Retain backup copies according to the environment's retention policy.

The archive worker uses its temporary filesystem for the metadata snapshot and compressed archive, with a 4 GiB limit on each. Size worker scratch space accordingly and keep it private. Archives expire after 24 hours and reuse the R2 cleanup queue. Staging acceptance should exercise a library above the interactive snapshot limit, a clean attachment, a quarantined attachment, and deletion while an archive is ready.

Version history retains scan-approved originals in private R2. Keep objects referenced by version history outside time-based bucket expiry rules. A restored attachment must match its recorded digest and pass malware scanning again before release. Workspace erasure queues retained objects for cleanup. Quarantine also revokes affected version files and the active personal archive.

Browser push uses a VAPID public key, private key and contact URI. Set `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY` and `WEB_PUSH_SUBJECT` on both API and worker. Keep the private key in the runtime secret store. The worker accepts subscriptions for Google FCM, Mozilla and Apple Web Push, sends fixed inbox alerts, and delivers only while the subscription session and recipient's workspace membership are active. Verify opt-in, a workspace mention, opt-out and session revocation using a real supported browser. [Web Push library](https://github.com/web-push-libs/web-push) · [Browser subscription](https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe)

```sh
for component in api worker web migrate; do
  docker build --file docker/Dockerfile --target "$component" --tag "cortexa:$component" .
done
```

## Run the release

Configure GitHub environments named `staging` and `production` with required reviewers, prevent self-review, and restrict deployment to `main`. Set environment variables `DEPLOY_HOST` and `DEPLOY_USER` and secrets `DEPLOY_KEY` and `DEPLOY_KNOWN_HOSTS`. Use separate deployment accounts and host keys. Install Docker Compose v2, Bash, curl, flock and the standard core utilities on each host. Give the deployment account read access to the host configuration files and pull access to the four registry packages.

Place Compose settings in `/etc/cortexa/host.env` and the direct migration URL in `/etc/cortexa/migration-database-url`. Compose settings hold the hostname, pinned proxy image and the path to the application runtime secrets. Keep the four application digests in the release artifact. Create `/etc/cortexa/enable-scanner` to apply the optional local scanner overlay.

Dispatch **Publish and promote Cortexa** on `main` after CI and Security succeed. By default it builds GHCR candidates, scans the exact digests, attaches SBOM and build provenance, and produces the checksummed `cortexa-release` artifact. Select promotion to run the protected staging job, then approve production after staging acceptance. Both jobs deploy the same digests. The runner checks local dependency readiness and the public health and sign-in routes before recording a verified release. [GitHub environment protections](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) · [Docker build attestations](https://docs.docker.com/build/metadata/attestations)

### Manual release

On the intended host, set `CORTEXA_MIGRATION_DATABASE_URL` through the host's secret mechanism. Run the same sequence independently in staging and production with the appropriate digests and credentials. Record approval and staging test evidence before using the production manifest.

```sh
compose() {
  docker compose --env-file /etc/cortexa/release.env -f docker/compose.release.yml "$@"
}

compose config --quiet
compose --profile release pull
DATABASE_URL="${CORTEXA_MIGRATION_DATABASE_URL:?Missing migration URL}" compose run --rm -T -e DATABASE_URL migrate
compose up -d --wait
compose exec -T api node -e "fetch('http://localhost:3001/health/ready').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
curl --fail --show-error "https://$CORTEXA_DOMAIN/health/live"
curl --fail --show-error "https://$CORTEXA_DOMAIN/login"
```

Confirm that the same-origin proxy routes `/v1/` to the API. Sign in with a staging account, create private content, and verify a second organization cannot read it. Upload a permitted file and verify the worker completes processing, private download works for the member, and search results and assistant citations stay within the selected workspace. Check session revocation and audit visibility with a member and an administrator.

## Roll back

On the affected host, run `CORTEXA_ROLLBACK_SCHEMA_COMPATIBLE=yes bash ~/.cortexa-release/releases/RELEASE_DIRECTORY/rollout-release.sh rollback` after confirming the previous binaries support the current schema. The script restores the preceding verified image bundle, skips migrations and repeats smoke checks.

Restore the preceding pinned image manifest and rerun `compose up -d --wait` only after confirming that those binaries support the migrated schema. Keep the same project and environment names to retain Caddy certificate volumes. For an incompatible migration, stop application writes, restore the managed backup to a separate database, validate it, and switch application configuration to the recovery database with the compatible image set. Rebuild derived indexes once the authoritative database is stable. Record the write gap and test the procedure in staging before public release.

If liveness passes but readiness fails, check host-to-provider connectivity, credentials, certificates, and migration status. If readiness passes but extraction or indexing lags, inspect the worker logs and the relevant outbox runbook under [operations](../runbooks/).

Use `pnpm --filter api document-processing:inspect --limit 25` from a trusted operator shell with the production runtime database configuration. After restoring queue capacity, use `pnpm --filter api document-processing:replay --event-id ID --actor OPERATOR --reason REASON` to replay one eligible event with a persistent audit record.

Research reserves a conservative cost estimate at approval using the configured `RESEARCH_*_RATE_MICRO_USD` rates per million tokens and the `RESEARCH_DAILY_MAX_MICRO_USD` workspace budget. Set rate ceilings for the deployed chat and embedding models. Use `pnpm --filter api retrieval:evaluate observations.json 8` with graded relevance, observed rankings and latency, and optional manually annotated citation support. Scores on production-like data and real-provider costs remain staging acceptance.

Configure Stripe in the target environment with its own API key, webhook secret, recurring price IDs and portal configuration. Set `BILLING_APP_ORIGIN` to the deployed origin and register `/v1/billing/stripe/webhook` for Checkout, subscription and invoice changes. Keep the worker online and verify owner Checkout, trial and renewal, plan changes through the portal, payment failure, and out-of-order delivery in test mode. [Stripe webhooks](https://docs.stripe.com/webhooks) · [Stripe billing portal](https://docs.stripe.com/customer-management)

## Monitor a release

Enable the observability overlay by adding `/etc/cortexa/enable-observability`. Pin `CORTEXA_PROMETHEUS_IMAGE`, `CORTEXA_GRAFANA_IMAGE` and `CORTEXA_ALERTMANAGER_IMAGE` in `host.env`. Set `CORTEXA_METRICS_TOKEN_FILE` to the API’s `METRICS_SCRAPE_TOKEN` file and configure separate files for `CORTEXA_GRAFANA_PASSWORD_FILE` and `CORTEXA_ALERTMANAGER_CONFIG_FILE`. Prometheus and Grafana bind to host loopback. Connect over the operations network or an SSH tunnel. The public proxy rejects the scrape route.

Use the dashboard for latency, errors, queue delays and 24-hour AI cost. Verify alert delivery and escalation in staging. Configure `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` with an HTTPS OTLP/HTTP endpoint. Set `OTEL_TRACES_BEARER_TOKEN` and `OTEL_TRACE_SAMPLE_RATE` if needed. Traces use route templates and status, with a shared trace across approved research and worker execution. Error logs record request and trace identifiers. [OTLP transport](https://opentelemetry.io/docs/specs/otlp/)

## Backup and recovery

Run the supplied systemd backup timer or invoke `docker/operations/backup.sh` under the backup service account with an encrypted PostgreSQL connection, an age recipients file and dedicated bucket credentials. The script encrypts the custom PostgreSQL archive, copies application objects into private backup storage and publishes an integrity marker. Pause writes and object deletion during a consistency-critical snapshot unless the provider supplies equivalent point-in-time guarantees. Initial objectives are four hours to restore read and write access and a recovery point within 24 hours. Verify both in staging.

Use `docker/operations/restore.sh ID cortexa_recovery_NAME` with a separate PostgreSQL recovery service and the age identity. The script checks the named target is empty, verifies the backup, then restores transactionally. Use an encrypted local scratch volume for the decrypted archive. Restore private objects into an isolated recovery bucket, start the matching application build and verify attachment authorization before switching traffic. [PostgreSQL dump and restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

Queue a fresh OpenSearch index build with `pnpm --filter api recovery:queue --kind content --workspace ID --apply`. Repeat for `folder` and each recovered workspace. Continue with the returned `nextCursor` using `--after ID` until it is absent. The same commands can reconcile missing or stale records with the current PostgreSQL data. Use `--kind embedding` to fill missing vectors under the active model. Use `--refresh` to explicitly regenerate valid vectors. Dry-run is the default. Pause between pages when queue delays approach their alert threshold. Drain a retired embedding model’s queue before changing the worker configuration.
