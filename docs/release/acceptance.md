# Cortexa v1.0.0 release acceptance

This is the working release record. [The implementation checklist](./implementation-checklist.md) tracks the roadmap and original brief at requirement level. [The checkpoint](./checkpoint.md) records the exact next unfinished task.

| Requirement | Status | Evidence |
| --- | --- | --- |
| A-01 Email verification | Implemented; external verification pending | Account migration, delivery worker, verification screen. PGLite with simulated mail tested delivery and confirmation. |
| A-02 Token expiration, hashing and single use | Implemented and verified | PGLite exercised expired, forged, wrong-purpose and concurrently reused tokens. |
| A-03 Verification resend | Implemented; external verification pending | Persisted cooldown and endpoint throttling. PGLite verified cooldown; live delivery pending. |
| A-04 Forgot password | Implemented; external verification pending | Recovery screen, durable action and generic response. PGLite tested nonexistent accounts; live delivery pending. |
| A-05 Secure password reset | Implemented and verified | PGLite rejected unusable links and checked the new password hash. |
| A-06 Session revocation | Implemented and verified | PGLite verified password-reset session revocation and rejection of a later sign-in using the old password hash. |
| A-07 Account settings | Implemented; external verification pending | Account screen, profile allowlist, theme, locale, time zone and password change. Authenticated real-service acceptance pending. |
| A-08 Account deletion | Implemented; external verification pending | Database and browser regressions cover request protection, shared attribution, private workspace purge and immediate removal of archive access. Check R2 object deletion against the staging bucket. |
| A-09 Personal data export | Implemented; external verification pending | Database integration covers a 5,001-record library, digest-verified files, excluded foreign data, expiring archives and single-use session-bound downloads. Browser smoke covers the native download with a simulated API. Verify the archive round trip on live R2. |
| A-10 Organization deletion and ownership transfer | Implemented; external verification pending | Database regressions verify transfer, owner reauthentication, immediate membership revocation, retained audit evidence and scoped cleanup intents. |
| A-14 Authentication and recovery abuse controls | Implemented; external verification pending | Redis-backed budgets apply across replicas and identify buckets with keyed hashes. Unit tests cover normalization, throttled responses, Redis outages and uniform bcrypt work on unknown sign-ins. Verify shared counters with a real staged Redis service. |
| B-01 Mention autocomplete | Implemented; external verification pending | Workspace-scoped suggestions and membership validation passed in PGLite. Real-service browser acceptance pending. |
| B-02 Deduplicated in-app delivery | Implemented and verified | PGLite verified one delivery when a reply also mentions its parent author. Other channels remain separate open tasks. |
| B-03 Workspace-aware notification links | Implemented; external verification pending | PGLite verified target scope and revoked-member inbox filtering. Real-service browser acceptance pending. |
| B-04 Notification preferences | Implemented; external verification pending | Account settings support independent email and browser push opt-in. Browser opt-out removes subscriptions and their outstanding deliveries. |
| B-05 Notification delivery adapters | Implemented; external verification pending | Workers send generic inbox alerts through Resend and encrypted Web Push. Database and simulated provider coverage exercise routing, preferences and revocation. Live delivery remains pending. |
| B-06 Activity feed | Implemented; external verification pending | Workspace and organization scope, source links, keyset pagination and revoked-member redaction are covered. |
| B-07 Audit and administrative controls | Implemented; external verification pending | Scoped audit, invitations, roles, ownership, deletion and name settings use existing organization pages. Database regressions cover role and foreign-workspace checks. |
| B-08/B-09 Rich history, comparison and restoration | Implemented; external verification pending | Database tests cover nested blocks, legacy metadata versions, same-workspace authorization, retained file reprocessing and erasure. Restored files remain pending until digest and malware checks succeed. |
| B-10 Bulk content operations | Implemented; external verification pending | Library and trash use atomic workspace-scoped mutations. Regression tests cover failed mixed-tenant batches, retries and search and activity events. |
| C-01 Configurable upload maximum | Implemented and verified | Unit coverage rejects uploads above the operator limit before writing to R2. |
| C-02 ClamAV integration | Implemented; external verification pending | TCP protocol contract verified with a simulated daemon. A real daemon and its active signature database remain prerequisites. |
| C-03 Quarantine transitions | Implemented; external verification pending | Worker tests exercise simulated detection and verify extraction and embedding are skipped. |
| C-04 Exact-byte release | Implemented and verified | Download tests reject quarantined files and objects differing from the scan-approved digest. |
| C-05 Fail-closed file access | Implemented and verified | PGLite confirms pending files cannot supply summary sources or vector results. |

| Requirement area | Status | Implementation and evidence | Remaining gate |
| --- | --- | --- | --- |
| Identity and session management | Implemented; external verification pending | Recovery, verification, profile preferences, session management, account erasure and personal archive export are implemented. | Complete live staging acceptance for email delivery, authenticated account workflows and R2 export and cleanup. Organization lifecycle is tracked separately under A-10. |
| Organizations, knowledge and collaboration | Implemented; external verification pending | Team administration, workspace settings, activity, delivery preferences, collaboration, rich content history, bulk operations, library transfer and organization archives. | Live mail and push, private R2 archive and attachment round trip, and authenticated team journeys. |
| Document intelligence | Implemented; external verification pending | Scan-gated extraction and previews, classification, batch import, workspace quotas, audited queue recovery and quarantine retention. | Verify the live daemon, native worker, private object storage and queue in staging. |
| AI knowledge workflows | Implemented; external verification pending | Workspace-aware RAG, saved summaries and tags, source-backed knowledge graph, private memory, approved research and retrieval evaluation harness. | Run live AI and retrieval quality acceptance on the staging corpus. |
| Monetization and developer platform | Implemented; external verification pending | Organization billing, document and AI budgets, metering, scoped developer keys, signed outbound webhooks and encrypted GitHub and Notion connections. | Live Stripe, GitHub, Notion and receiver checks. |
| Public and application UX | Implemented; external verification pending | Public product, plan comparison and guide pages, dashboard onboarding and application journeys. Browser smoke and axe cover public entry points and application navigation. | Run authenticated staging journeys, mobile acceptance and live checkout. |
| Container and deployment | Implemented; external verification pending | Non-root images, Terraform baseline and hosted validation, secret loader, release manifests, approval-gated promotion, migrations, probes and rollback. | Managed services, host and credentials, protected environments, registry publication and live promotion and recovery rehearsal. |
| Security, reliability and operations | Implemented; external verification pending | Nonce CSP, role and session controls, rotation, audited queue retention, structured logs, tracing, Prometheus, Grafana, Alertmanager, backup and recovery. | Review latest hosted security evidence and run authenticated isolation, alert routing, soak and backup drills in staging. |
| Provider acceptance and public launch | Blocked by an external prerequisite | Deployment instructions list the application host and credential requirements. | Complete the engineering gates first, then configure services and run the staging and production sign-off. |

The local production web build handled 80 requests across the public landing and sign-in routes at 84 ms p95. The 20-second soak sampled 20 requests at 26 ms p95. Both ran on localhost. Staging performance and recovery objectives require real-service acceptance.

## Hosted release regression — 2026-12-17

Evidence at code commit `e4be8e3d9070d944adbe42fd8cdf8c5398f6dddf`: [CI run 50046448556](https://github.com/prasad-shembekar/cortexa/actions/runs/50046448556). Quality, HTTP E2E, build, browser smoke, accessibility, repository integration and encrypted backup/isolated restore passed. Security, production images and managed infrastructure workflows passed. The PostgreSQL 17 client correction resolved the earlier backup version mismatch. Two-user real API isolation status at review: pending. These are hosted fixture results, not live staging acceptance.

External sign-off remains blocked until managed services, provider credentials, deployment host/domain/TLS, protected environments and registry access are configured. Run live AI/retrieval, OCR/scanner, email/push, billing, integration/webhook, private storage, queue, monitoring, performance and recovery acceptance before production approval. Do not merge or deploy without authorization.
