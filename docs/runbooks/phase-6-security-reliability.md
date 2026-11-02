# Phase 6 Security & Reliability Operations Runbook

**Status:** Draft — validate against the deployed environment before production use.

## 1. Incident triage

1. Record the UTC start time, affected service, environment, request IDs, and user-visible impact.
2. Check API liveness/readiness, worker process health, Redis connectivity, PostgreSQL connectivity, and OpenSearch connectivity.
3. Preserve application and worker logs before restarting services.
4. Do not copy access tokens, refresh tokens, passwords, signed URLs, or document contents into tickets or chat.
5. If credential compromise is suspected, revoke the affected user's refresh-token family (or all sessions), rotate exposed secrets, and preserve audit evidence.
6. Record the incident timeline, mitigation, recovery, and follow-up actions.

## 2. Database backup and restore drill

The repository does not currently define a production backup provider or retention policy. The platform owner must choose and document these before production.

For a PostgreSQL environment with approved credentials, use the platform's managed backup facility or an encrypted logical backup. Example operator commands:

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > information-os.dump
pg_restore --list information-os.dump
```

A restore drill must use an isolated, disposable database:

```bash
createdb information_os_restore_drill
pg_restore --clean --if-exists --no-owner \
  --dbname=information_os_restore_drill information-os.dump
```

After restore:

- Verify the expected schema and migration history.
- Compare row counts for users, contents, folders, attachments, and document chunks.
- Verify foreign-key integrity.
- Run API repository integration tests against the restored database.
- Record restore duration and data-loss window.
- Delete the disposable database and securely handle the backup artifact.

Never run destructive restore commands against production as a test.

## 3. Object-storage recovery

The current application stores attachment objects in Cloudflare R2 and metadata in PostgreSQL. A production runbook must specify bucket versioning/retention, lifecycle rules, encryption, access policy, and backup/export strategy based on the actual R2 account configuration.

Reconciliation procedure:

1. Export attachment metadata (ID, provider, path, content ID, size, checksum, creation time) from PostgreSQL.
2. Enumerate objects under the configured attachment prefix using an operator-approved R2/S3 inventory process.
3. Identify metadata rows with missing objects and objects with no metadata row.
4. Do not delete unmatched objects automatically. Quarantine candidates and require review.
5. Restore missing objects from the approved backup/export if available.
6. Record each repaired or quarantined object.

## 4. Queue and document-processing recovery

- Monitor waiting, active, delayed, failed, and stalled BullMQ jobs.
- Alert on sustained queue age, repeated failures, and worker heartbeat loss.
- Retry only idempotent jobs and preserve the original job payload and failure reason.
- Before manually replaying a job, verify the attachment still exists and belongs to the expected user.
- Confirm processing status and chunk counts after replay.
- Do not mark a document complete until extraction and chunk persistence succeed.
- Keep extracted text and document content out of logs.

The current queue implementation has retries and exponential backoff for attachment extraction. A durable transactional outbox for search synchronization remains an open engineering requirement; do not treat the queue itself as proof that PostgreSQL and OpenSearch cannot diverge.

## 5. Search reconciliation

PostgreSQL is authoritative; OpenSearch is derived data.

- Use a privileged maintenance procedure to reindex from PostgreSQL.
- Verify per-entity counts and sample tenant-scoped queries after reindex.
- Never expose a global reindex operation to ordinary authenticated users.
- Investigate stale/missing records before deleting index data.
- Record reindex start/end time, processed counts, failures, and operator.

## 6. Authentication response

If refresh-token exposure is suspected:

1. Revoke all refresh tokens for the affected account.
2. Clear the browser refresh cookie by using the API logout endpoint.
3. Invalidate access tokens by rotating signing secrets only when the incident scope justifies global invalidation; coordinate a planned restart.
4. Review origin/CORS configuration and recent auth failures.
5. Require the user to authenticate again after containment.

The browser refresh-cookie migration in this PR is pending automated and browser-level verification. Do not enable it in production until CI passes and the deployment uses HTTPS and same-site frontend/API origins.

## 7. Release acceptance evidence

Before production release, attach:

- Latest CI and dependency-audit run links.
- CodeQL SARIF artifact or enabled GitHub code-scanning results.
- Manual keyboard and screen-reader accessibility review.
- Authentication cookie and CSRF/origin regression results.
- Tenant-isolation regression results.
- Upload signature and archive-bomb regression results.
- Database backup/restore drill evidence.
- Object-storage recovery/reconciliation evidence.
- Queue retry and worker restart evidence.
- Reviewed incident contacts, service ownership, and escalation path.
