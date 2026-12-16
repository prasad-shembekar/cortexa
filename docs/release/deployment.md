# Cortexa release deployment

Use a dedicated Docker host per environment, a private R2 bucket per environment, and separately managed PostgreSQL 17 with pgvector, Redis, and OpenSearch reachable from each host. The repository supplies a non-root API, web and worker image, a migration image, and a same-origin Caddy proxy. The proxy is the only service with host ports. Budget for the host, managed data services, object storage and traffic, and metered AI/OCR calls. Size production from observed workloads and confirm provider pricing before provisioning.

The Compose configuration covers application rollout on the host. Managed service provisioning, snapshots, recovery rehearsal, an approval-gated registry deploy workflow, and verification with production-equivalent provider credentials remain release gates. Use [the release matrix](./acceptance.md) to track those gates.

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

Restore the preceding pinned image manifest and rerun `compose up -d --wait` only after confirming that those binaries support the migrated schema. Keep the same project and environment names to retain Caddy certificate volumes. For an incompatible migration, stop application writes, restore the managed backup to a separate database, validate it, and switch application configuration to the recovery database with the compatible image set. Rebuild derived indexes once the authoritative database is stable. Record the write gap and test the procedure in staging before public release.

If liveness passes but readiness fails, check host-to-provider connectivity, credentials, certificates, and migration status. If readiness passes but extraction or indexing lags, inspect the worker logs and the relevant outbox runbook under [operations](../runbooks/).

Use `pnpm --filter api document-processing:inspect --limit 25` from a trusted operator shell with the production runtime database configuration. After restoring queue capacity, use `pnpm --filter api document-processing:replay --event-id ID --actor OPERATOR --reason REASON` to replay one eligible event with a persistent audit record.

Research reserves a conservative cost estimate at approval using the configured `RESEARCH_*_RATE_MICRO_USD` rates per million tokens and the `RESEARCH_DAILY_MAX_MICRO_USD` workspace budget. Set rate ceilings for the deployed chat and embedding models. Use `pnpm --filter api retrieval:evaluate observations.json 8` with graded relevance, observed rankings and latency, and optional manually annotated citation support. Scores on production-like data and real-provider costs remain staging acceptance.

Configure Stripe in the target environment with its own API key, webhook secret, recurring price IDs and portal configuration. Set `BILLING_APP_ORIGIN` to the deployed origin and register `/v1/billing/stripe/webhook` for Checkout, subscription and invoice changes. Keep the worker online and verify owner Checkout, trial and renewal, plan changes through the portal, payment failure, and out-of-order delivery in test mode. [Stripe webhooks](https://docs.stripe.com/webhooks) · [Stripe billing portal](https://docs.stripe.com/customer-management)
