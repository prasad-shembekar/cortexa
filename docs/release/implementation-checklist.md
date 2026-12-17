# Cortexa v1.0.0 implementation checklist

PR [#47](https://github.com/prasad-shembekar/cortexa/pull/47) · existing branch `codex/cortexa-v1-production-release`.

Statuses are **Implemented and verified**, **Implemented; external verification pending**, **Incomplete implementation**, **Failing verification**, and **External prerequisite blocked**. A dash means evidence or an implementation link has yet to be recorded. Open rows include tasks whose existing implementation still needs reconciliation against the feature completion gate. Verification and release gates are tracked separately from their product implementation. Supplemental rows preserve additional source wording where it is not an exact duplicate.

## Continuation checkpoint

See [the current checkpoint](./checkpoint.md). Supplemental rows map overlapping requirements to primary implementation and evidence. Mixed rows remain open for their outstanding parts.

## A — Identity and account lifecycle

Default dependency for this group: Existing session model.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| A-01 | Email verification. New production registrations enter a verification-required state. Redeeming the email-bound link enables sign-in. | `20261215130000_account_lifecycle` | Account lifecycle API and mail worker; verify/recovery routes | Origin and endpoint limits; user/purpose checks, only hashes persisted, transactional consume | Targeted tests authored; hosted verification and configured Resend remain pending | Implemented; external verification pending |
| A-02 | Verification token expiration, hashing and single-use enforcement. Store only a hash, bind purpose and current email, expire on schedule, consume transactionally, reject replay. | `20261215130000_account_lifecycle` | Account lifecycle API and mail worker; verify/recovery routes | Origin and endpoint limits; user/purpose checks, only hashes persisted, transactional consume | Targeted tests authored; hosted verification and configured Resend remain pending | Implemented; external verification pending |
| A-03 | Verification email resend with rate limiting. Resend an eligible account’s link after a per-account cooldown. Return a generic response and replace the prior token. | `20261215130000_account_lifecycle` | Account lifecycle API and mail worker; verify/recovery routes | Origin and endpoint limits; user/purpose checks, only hashes persisted, transactional consume | Targeted tests authored; hosted verification and configured Resend remain pending | Implemented; external verification pending |
| A-04 | Forgot-password workflow. Request recovery without revealing account existence. Queue a time-limited link for an eligible account. | `20261215130000_account_lifecycle` | Account lifecycle API and mail worker; verify/recovery routes | Origin and endpoint limits; user/purpose checks, only hashes persisted, transactional consume | Targeted tests authored; hosted verification and configured Resend remain pending | Implemented; external verification pending |
| A-05 | Secure password reset. Require the reset-purpose token and a server-validated password. Reject invalid, expired, wrong-purpose and replayed links. | `20261215130000_account_lifecycle` | Account lifecycle API and mail worker; verify/recovery routes | Origin and endpoint limits; user/purpose checks, only hashes persisted, transactional consume | Targeted tests authored; hosted verification and configured Resend remain pending | Implemented; external verification pending |
| A-06 | Session revocation after password changes. Revoke every previous session and reject a sign-in racing with the password update. | `20261215130000_account_lifecycle` | Account lifecycle API and mail worker; verify/recovery routes | Origin and endpoint limits; user/purpose checks, only hashes persisted, transactional consume | Targeted tests authored; hosted verification and configured Resend remain pending | Implemented; external verification pending |
| A-07 | Edit account profile and preferences; change password with reauthentication and session revocation. | Existing User and AuthSession models | Auth profile and password routes; Account settings page and theme tokens | JWT subject scope, strict DTOs and origin check | Local build and typecheck; authenticated real-service browser verification pending | Implemented; external verification pending |
| A-08 | Account deletion | Account erasure and archive migrations | Account settings, workspace purge and managed object deletion | Password confirmation, sole-owner protection, immediate session invalidation, pseudonymous shared attribution and durable private purge | Database and browser regressions cover authorization and cleanup. Real-service staging acceptance remains open. | Implemented; external verification pending |
| A-09 | Export personal data, including large libraries and original file contents. | PersonalArchive migration and managed object cleanup | Account settings, durable archive worker and native download | Personal scope, scan digest verification, private objects, single-use session-bound download tickets and 24-hour retention | Database regression covers 5,001 records, foreign-data exclusion, object verification, ticket replay and revoked sessions. Browser smoke covers download. Live R2 is pending. | Implemented; external verification pending |
| A-10 | Delete organizations safely and transfer ownership without orphaning a team. | OrganizationErasure migration and existing membership and audit models | Organization settings and shared workspace purge | Owner reauthentication, exact tenant name, verified recipient in production, immediate access revocation and durable scoped cleanup | Database tests verify transfer, deletion denial, scoped purge and retained audit. Real-service staging acceptance remains open. | Implemented; external verification pending |
| A-11 | Secure session cookies and CSRF protection | `20261215110000_auth_sessions` | Auth controller/repository and session security page | Cookie and origin checks; session owner validation and replay coverage | Verified at `8baa5aba`; staging browser/device acceptance pending | Implemented; external verification pending |
| A-12 | Existing refresh-token family and replay protections | `20261215110000_auth_sessions` | Auth controller/repository and session security page | Cookie and origin checks; session owner validation and replay coverage | Verified at `8baa5aba`; staging browser/device acceptance pending | Implemented; external verification pending |
| A-13 | Session and device management | `20261215110000_auth_sessions` | Auth controller/repository and session security page | Cookie and origin checks; session owner validation and replay coverage | Verified at `8baa5aba`; staging browser/device acceptance pending | Implemented; external verification pending |
| A-14 | Authentication and recovery abuse protections | Existing Redis | Shared budgets for sign-in, registration, resend, recovery and confirmation | Keyed account and IP buckets, fail-closed behavior, generic responses and uniform bcrypt cost on unknown accounts | Unit regressions cover normalized keys, rejection, Redis outage and sign-in work. Real Redis acceptance is pending. | Implemented; external verification pending |

## B — Knowledge and collaboration

Default dependency for this group: A tenancy and identity.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| B-01 | Autocomplete active team members in a new comment or reply. | Existing OrganizationMember model | Content history service and discussion UI | Scope candidate search to the content's selected workspace; reject revoked members | PGLite candidate and rejection coverage; real-service browser acceptance pending | Implemented; external verification pending |
| B-02 | Notify each eligible recipient once per comment, including a reply that mentions its parent author. | `20261215140000_workspace_notifications` | Content history transaction and inbox | Membership validation and unique delivery key | PGLite verifies combined mention and reply delivery; email and push are separate open requirements | Implemented; external verification pending |
| B-03 | Open the target discussion in its original workspace. Hide notifications after membership revocation or content deletion. | `20261215140000_workspace_notifications` | NotificationService and inbox navigation | Composite content/workspace foreign key, membership-filtered inbox and normal route authorization | PGLite verifies the target and revoked-member inbox; real-service browser acceptance pending | Implemented; external verification pending |
| B-04 | Let users control email and push notification delivery. | Notification email and browser push migrations | Account settings, session-bound subscriptions and opt-out cancellation | Default off; verified email and active push session with current workspace access | Database and browser tests cover opt-in, opt-out and scoped subscriptions. Live browser delivery remains pending. | Implemented; external verification pending |
| B-05 | Deliver preferences-aware email and push reliably. | Same migrations | Resend and standards-based encrypted Web Push workers | Bounded retries, lease isolation, deduplication, current membership and generic payloads | Simulated provider tests check format and revoked recipients. Live delivery remains pending. | Implemented; external verification pending |
| B-06 | Complete activity feed | WorkspaceActivity migration | Paginated workspace and organization feeds for content, blocks, comments and files | Tenant and cursor checks, cross-workspace links, membership removal and hidden trashed titles | Database and browser regressions cover workspace and organization scope. Real-service acceptance is pending. | Implemented; external verification pending |
| B-07 | Organization audit and administrative controls | AuditLog and membership models | Organization audit, invitation and membership management, transfer, deletion and audited name changes | Scoped audit list and role and workspace checks | Database and browser regressions cover controls. Real-service acceptance remains pending. | Implemented; external verification pending |
| B-08 | Rich content, block and attachment version snapshots | ContentVersion and ContentVersionFile | Transactional snapshots capture content, editor blocks and file metadata. Scan-approved managed originals remain available until workspace erasure. | Scope checks, safe attachment projections and quarantined-file revocation | Database tests cover version capture, retention and archival export. Live object storage and scanning remain pending. | Implemented; external verification pending |
| B-09 | Meaningful version comparison and restoration | Same models | Paginated history, on-demand differences and transactional restore through the editor | Tenant-scoped access, legacy compatibility and re-scanning against the original digest | Database and browser regressions cover comparison and restoration. Live R2 and ClamAV verification remains pending. | Implemented; external verification pending |
| B-10 | Bulk content operations | Existing content, version, activity and outbox models | Library and trash selection for archive, unarchive, move, trash and restore | All-or-nothing workspace authorization, scoped targets and idempotent retries | Database tests cover mixed-tenant rejection and side effects. Browser smoke exercises archive and restore. Real-service acceptance is pending. | Implemented; external verification pending |
| B-11 | Content relationships and backlinks | ContentLink migration | Related information panel, directed links, backlinks and personal export | Paired workspace foreign keys, scoped cursors, idempotent writes and trashed-target filtering | Database and browser regressions exercise link creation, deletion and visibility. Live acceptance is pending. | Implemented; external verification pending |
| B-12 | Import and export workflows | Shared archive worker and library data models | Portable JSON and archive imports with original files, personal and organization archive downloads | Scoped administrator export and new IDs and scan approvals on import | Archive parsing unit tests, file round-trip database regression and browser transfer and download journeys | Implemented; external verification pending |
| B-13 | Universal capture and browser-extension workflows required by the original roadmap | Existing content and editor models | Quick capture form, authenticated capture endpoint and Chromium extension | User review before submission, scoped transactional writes and HTTP(S) source validation | Browser smoke and extension URL tests pass. Installed-extension and staging acceptance remain pending. | Implemented; external verification pending |
| B-14 | Complete workspace and organization settings | Existing organization and workspace models plus E and F | Audited names, descriptions, default workspace, developer settings and billing controls | Owner/admin authorization, single default and foreign workspace rejection | Database and browser settings regressions plus E/F coverage | Implemented |

## C — Document intelligence

Default dependency for this group: B resource access.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| C-01 | Enforce configurable limits before object storage | — | AttachmentService and environment validation | Signature validation and a hard multipart ceiling | Oversize upload regression | Implemented and verified |
| C-02 | Scan managed uploads through ClamAV | `20261216100000_attachment_quarantine` | ClamAvScanner and private Compose overlay | Configured server-side daemon; fail-closed framing and timeout | Simulated TCP daemon contract passes; live signatures and daemon acceptance pending | Implemented; external verification pending |
| C-03 | Persist scan states and quarantine detected uploads | Same migration | DocumentProcessingProcessor and attachment UI | Quarantine blocks releases and user-triggered retries | Worker regression with simulated detection; live acceptance pending | Implemented; external verification pending |
| C-04 | Release only the exact scan-approved bytes | Same migration | Download service verifies the approved digest | Scoped lookup and digest validation | Unit tests reject quarantined and changed bytes | Implemented and verified |
| C-05 | Block unscanned downloads, previews, summaries, chunks and vectors | Same migration | Attachment, assistant, search and embedding code | Scan-state and tenant predicates | PGLite verifies pending sources are excluded from vector and summary retrieval | Implemented and verified |
| C-06 | Production OCR provider integration | Worker | Bounded HTTP adapter and worker-image Tesseract adapter | Adapter tests | Native worker and provider acceptance | Implemented; external verification pending |
| C-07 | Document thumbnail generation | Attachments | Private, digest-bound first-page PDF and raster thumbnails | Renderer and database regression | Native worker acceptance | Implemented; external verification pending |
| C-08 | Document preview generation | Attachments | On-demand larger first-page PDF and raster preview, alongside existing extracted text | Renderer, database and browser regressions | Native worker acceptance | Implemented; external verification pending |
| C-09 | Bulk ingestion | Attachment batch migration | Multi-file import and retry in attachment panel | Creator- and workspace-scoped manifest; existing upload validation and scan flow | Database and browser regression | Implemented; external verification pending |
| C-10 | Batch processing status | Same as C-09 | Durable recent imports with live attachment scan and extraction state | Batch progress uses the current attachment state | Database and browser regression | Implemented; external verification pending |
| C-11 | Automatic document classification | Classification migration | Worker labels scan-approved attachments; historical backfill uses extracted text | Digest scoped; clear on quarantine | Classifier, database and browser regression | Implemented; external verification pending |
| C-12 | Processing and storage quotas | Workspace quota migration | Shared upload, retry and restore budget; attachment panel usage | Concurrent reservations serialize per workspace | Database and browser regression | Implemented; external verification pending |
| C-13 | Retry and failure recovery | Existing outbox and queue | Dispatcher backoff, BullMQ bounded retries, and workspace-scoped retry for failed processing | Quarantined attachments cannot be retried | Dispatcher, processor and batch regression | Implemented; external verification pending |
| C-14 | Dead-letter inspection and replay | Existing outbox and replay audit | Operator CLI lists bounded event metadata and replays one eligible event | Reject quarantine, deleted content and duplicate replay | Database replay and audit regression | Implemented; external verification pending |
| C-15 | Storage lifecycle management | Quarantine retention migration | Worker queues expired quarantines for durable R2 cleanup and preserves quarantine status | Managed keys only; protects retained unquarantined versions | Database retention and retry regression | Implemented; external verification pending |
| C-16 | Derived-data cleanup after deletion | Attachment/chunk/preview foreign keys | Database cascade, search outbox and private object cleanup | Trash and quarantine block retrieval | Preview deletion, attachment deletion and tenant erasure regressions | Implemented; external verification pending |
| C-17 | Complete document management frontend | See C-06 through C-16 | Uploads and batches, extraction and visual previews, classification, retry, quarantine and quota status | Private download and preview controls | Browser attachment and import flows | Implemented; external verification pending |

## D — AI knowledge platform

Default dependency for this group: C trusted ingestion; B tenancy.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| D-01 | Persisted summaries | Document summary migration | Shared saved summary on document detail | Scoped document access and private responses | Database and browser regressions | Implemented; external verification pending |
| D-02 | Configurable summary settings | See D-01 | Overview, brief, or decisions and actions | Validated presets | Browser style selection | Implemented; external verification pending |
| D-03 | Summary regeneration | See D-01 | Regenerate from currently approved excerpts | Reject concurrent source changes | Database regeneration regression | Implemented; external verification pending |
| D-04 | Source provenance | See D-01 | Content, attachment and excerpt identifiers resolved from the current approved snapshot | Only approved chunks contribute | Database citation regression | Implemented; external verification pending |
| D-05 | Citation navigation | See D-04 | Excerpt citation links navigate to the attachment | Scoped attachment detail | Browser citation regression | Implemented; external verification pending |
| D-06 | Workspace authorization | See D-01 | Existing workspace scope on summary reads and writes | Cross-workspace and revoked-member denial | Database authorization regression | Implemented; external verification pending |
| D-07 | Stale-summary handling when source content changes | See D-01 | Fingerprint source snapshot; show regeneration when stale | Hide stale answer and clear it on quarantine or file deletion | Database race and browser stale state | Implemented; external verification pending |
| D-08 | Automatic tagging | Document tag review migration | Worker proposes category labels and matching workspace tags from extracted text | Approval applies tags in the selected workspace | Database and browser review regressions | Implemented; external verification pending |
| D-09 | Automatic categorization | See C-11 and D-08 | Shared attachment classification with user override | Clean attachments only | Classification tests and browser correction | Implemented; external verification pending |
| D-10 | User review and correction | See D-08 | Edit and apply or dismiss a suggestion; correct or reset the category | Scoped review and duplicate-review rejection | Database and browser regressions | Implemented; external verification pending |
| D-11 | Idempotent background processing | See D-08 | Per-file scan digest and database claim prevent duplicate suggestions | Quarantine invalidates generated suggestions | Database worker regression | Implemented; external verification pending |
| D-12 | Entity extraction | Document graph migration | Model extracts typed entities from approved passages | Validate exact quoted source and entity names | Parser and database tests with a simulated provider | Implemented; external verification pending |
| D-13 | Relationship extraction | See D-12 | Model extracts directed relations with both names in the same quote | Reject unsupported source IDs and self-relations | Parser and database regression | Implemented; external verification pending |
| D-14 | Entity and relationship persistence | See D-12 | Persist source-backed graph observations | Composite chunk and content foreign key | Database regression | Implemented; external verification pending |
| D-15 | Entity deduplication | See D-12 | Workspace view groups observations by normalized entity kind and name | Retain distinct supporting sources | Parser and database regression | Implemented; external verification pending |
| D-16 | Workspace-scoped graph queries | See D-12 | Workspace and document graph queries with entity filter | Membership, live content and current scan digest | Sibling-workspace denial regression | Implemented; external verification pending |
| D-17 | Interactive graph visualization | See D-12 | Select and explore the neighborhood of an entity | Uses scoped graph queries | Browser graph journey | Implemented; external verification pending |
| D-18 | Relationship exploration | See D-17 | Expand directional relationships and supporting quotes | Uses scoped graph queries | Browser graph journey | Implemented; external verification pending |
| D-19 | Source navigation | See D-17 | Links navigate to the cited document attachment | Uses existing scoped document detail | Browser citation and graph journey | Implemented; external verification pending |
| D-20 | Graph updates and cleanup when source documents change | See D-12 | Refresh builds from the current fingerprint; obsolete observations disappear with their source chunks | Quarantine and digest changes hide evidence immediately | Database invalidation and cascade regression | Implemented; external verification pending |
| D-21 | Workspace-scoped memory | Assistant memory migration | Private entries per user and selected workspace | Current workspace membership and author checks | Database isolation regression | Implemented; external verification pending |
| D-22 | User-controlled memory settings | See D-21 | Explicit opt-in and retention settings | Disabled by default | Database and browser regressions | Implemented; external verification pending |
| D-23 | Memory inspection | See D-21 | Assistant memory panel lists notes, source and expiration | Private responses and scoped lookup | Browser inspection | Implemented; external verification pending |
| D-24 | Memory editing and deletion | See D-21 | Edit and delete individual notes | Reject cross-user edits and deletes | Database and browser regressions | Implemented; external verification pending |
| D-25 | Provenance | See D-21 | Optional source from assistant citations and a document link | Composite workspace foreign key and scoped source lookup | Cross-workspace source denial | Implemented; external verification pending |
| D-26 | Retention controls | See D-21 | 7, 30, 90 or 365 days and bounded worker cleanup | Expired entries cannot reappear after preference changes | Database retention regression | Implemented; external verification pending |
| D-27 | Privacy safeguards | See D-21 | Explicit saving, account erasure, personal export | Notes remain private and disabled memory is excluded from retrieval | Database and assistant tests | Implemented; external verification pending |
| D-28 | Tenant isolation | See D-21 | Same user and workspace boundary on read, write and relevance | Revoked-member and sibling workspace denial | Database authorization regression | Implemented; external verification pending |
| D-29 | Appropriate memory retrieval within assistant workflows | See D-21 | Relevant notes are used as private context for cited assistant answers | Keep private notes out of factual evidence and citations | Assistant provider request test | Implemented; external verification pending |
| D-30 | Multi-step research execution | Research workflow migration | Approved plan runs bounded workspace searches and synthesizes a cited brief | Workspace-only retrieval | Worker, database and browser regressions | Implemented; external verification pending |
| D-31 | Persisted workflow and execution state | See D-30 | Persisted run state, attempts, execution lease and result | Scoped status changes | Database workflow regression | Implemented; external verification pending |
| D-32 | Asynchronous execution | See D-30 | Worker claims queued runs and recovers expired leases | Compare-and-set execution | Database workflow regression | Implemented; external verification pending |
| D-33 | Execution history | See D-30 | Recent runs and timestamped execution history | Only creator within the current workspace | Browser workflow regression | Implemented; external verification pending |
| D-34 | Tool permission boundaries | See D-30 | Only scoped workspace retrieval and brief synthesis | Checks membership, live content and scan clearance | Database authorization regression | Implemented; external verification pending |
| D-35 | Approval gates | See D-30 | Explicit approval before any provider call | Scoped approval and bounded reservation | Database and browser regression | Implemented; external verification pending |
| D-36 | Cancellation | See D-30 | Cancel a pending, queued or running plan | Late results cannot commit after cancellation | Database cancellation regression | Implemented; external verification pending |
| D-37 | Timeouts and retry limits | See D-30 | Bounded attempts, lease and execution deadline | Persist retry and terminal state | Database retry regression | Implemented; external verification pending |
| D-38 | Execution audit trails | See D-30 | Durable ordered lifecycle events | Private history | Database workflow regression | Implemented; external verification pending |
| D-39 | Token and cost budgets | See D-30 | Input and output bounds, attempt cap and daily estimated cost cap | Atomic workspace budget reservation | Database quota regression and configured provider rates | Implemented; external verification pending |
| D-40 | Grounded research outputs | See D-30 | Cited synthesis from verified chunks | Invalidate stale source snapshots | Database provider simulation | Implemented; external verification pending |
| D-41 | Source citations | See D-40 | Source citations link to the approved attachment | Check source digest before serving a saved brief | Database and browser regression | Implemented; external verification pending |
| D-42 | User-facing workflow and execution interfaces | See D-30 | Assistant research panel with plans, approvals, history and results | Scoped API throughout | Browser workflow regression | Implemented; external verification pending |
| D-43 | Recall@K | — | Retrieval evaluator computes recall at a configured cutoff | Explicit relevance fixtures | Unit and pgvector integration evidence | Implemented; external verification pending |
| D-44 | Precision@K | See D-43 | Precision at the same cutoff | No duplicate credit | Unit and pgvector integration evidence | Implemented; external verification pending |
| D-45 | Mean Reciprocal Rank | See D-43 | Mean reciprocal rank | Observed rank and graded expected sources | Unit and pgvector integration evidence | Implemented; external verification pending |
| D-46 | nDCG@K | See D-43 | Normalized discounted cumulative gain | Explicit graded relevance | Unit and pgvector integration evidence | Implemented; external verification pending |
| D-47 | Citation correctness | See D-43 | Citation correctness from annotated supporting sources | Missing annotations report no score | Unit evaluator and representative staging fixtures | Implemented; external verification pending |
| D-48 | Retrieval latency | See D-43 | Observed retrieval latency and p50/p95 metrics | Measure supplied observations | Timed pgvector fixture and staging load acceptance | Implemented; external verification pending |
| D-49 | Grounded response quality | See D-43 | Grounded claim rate from annotated claims and sources | Unsupported citations lower the score | Unit evaluator and representative staging fixtures | Implemented; external verification pending |

## E — Billing and monetization

Default dependency for this group: A organization roles.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| E-01 | Configurable plans and pricing | Organization billing migration | Configured recurring Pro and optional Team Stripe prices | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-02 | Free and paid entitlements | Organization billing migration | Free limits plus Pro and Team entitlements enforced from current subscription state | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-03 | Trial lifecycle | Organization billing migration | Configurable first-subscription trial and trial expiry shown in billing | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-04 | Checkout | Organization billing migration | Owner-only hosted Checkout with persistent attempt idempotency | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-05 | Subscription creation | Organization billing migration | Worker reconciles active subscriptions from verified callbacks | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-06 | Renewal | Organization billing migration | Invoice and subscription changes refresh canonical periods | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-07 | Upgrade and downgrade | Organization billing migration | Owner portal manages plan changes and cancellation | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-08 | Customer billing portal | Organization billing migration | Owner-only portal for the stored Stripe customer | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-09 | Payment failure handling | Organization billing migration | Past-due and unpaid subscriptions receive free limits | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-10 | Secure webhook signature verification | Organization billing migration | Authenticate original bytes with timestamped Stripe signature and mode checks | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-11 | Idempotent webhook processing | Organization billing migration | Durable inbox deduplicates Stripe event IDs before processing | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-12 | Duplicate and out-of-order event handling | Organization billing migration | Per-customer lease and canonical provider read avoid stale snapshots | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-13 | Server-side feature gating | Organization billing migration | Resolve paid document entitlements server-side before accepting work | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-14 | Usage metering | Workspace AI usage migration | Durable admitted chat and embedding usage, shared document counters | Reserve capacity across sibling workspaces | Provider fixture and database regression | Implemented; external verification pending |
| E-15 | Storage usage tracking | Organization billing migration | Deduplicated current, retained and reserved storage usage | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-16 | AI token and cost tracking | See E-14 | Provider-reported tokens, estimated reservations and configured cost rates | Atomic workspace and organization budgets before provider calls | Provider fixture, database and worker regressions | Implemented; external verification pending |
| E-17 | Document processing quotas | See C-12 | Shared workspace quota enforcement | See C-12 | Plan-specific limits remain part of billing | Implemented; external verification pending |
| E-18 | Organization-level consumption limits | Organization billing migration | Organization-wide document limits across sibling workspaces | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-19 | Billing history | Organization billing migration | Scoped invoice history from synchronized billing records | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-20 | Subscription management UI | Organization billing migration | Organization billing panel and owner Checkout and portal actions | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |
| E-21 | Usage and quota dashboards | See E-14 | Organization storage, document requests and AI consumption in the billing panel | Authorized billing viewers only | Billing browser regression and metering tests | Implemented; external verification pending |
| E-22 | Authorized administrative billing visibility | Organization billing migration | Authorized admins can view billing and only owners can change it | Owner/admin and tenant scope as applicable | Database, provider simulation or browser regression | Implemented; external verification pending |

## F — Developer platform

Default dependency for this group: A tenancy; E entitlements where applicable.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| F-01 | Scoped API keys | Workspace API key migration | Organization-managed keys bound to one workspace and a permissions list | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-02 | Cryptographically secure key generation | Workspace API key migration | CSPRNG generates a public identifier and 256-bit secret | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-03 | Secure key hashing | Workspace API key migration | Store only a domain-bound SHA-256 digest and compare in constant time | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-04 | Expiration | Workspace API key migration | Enforce configured expiry on each request | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-05 | Rotation | Workspace API key migration | Atomic immediate revocation and one-time replacement | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-06 | Revocation | Workspace API key migration | Idempotent revocation, with creator role rechecked on every request | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-07 | API key usage tracking | Workspace API key migration | Request totals, last use and atomic per-key daily budgets | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-08 | Server-side scope enforcement | Workspace API key migration | Explicit per-route scopes and workspace context derived from the key | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-09 | Developer API documentation | Workspace API key migration | Developer API runbook and one-time secret management UI | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-10 | OpenAPI documentation | Workspace API key migration | Dedicated OpenAPI reference with key scheme and authentication scopes | Organization admin and key scopes | HTTP, database, unit or browser evidence | Implemented; external verification pending |
| F-11 | Signed outgoing webhooks | Outgoing webhook migration | Signed workspace activity and encrypted endpoint settings | Admin controls, pinned public HTTPS and no redirects | Unit and database regressions | Implemented; external verification pending |
| F-12 | Webhook delivery retries | See F-11 | Durable queue, bounded backoff and manual retry | Disconnect cancels outstanding deliveries | Database and browser regressions | Implemented; external verification pending |
| F-13 | Replay protection | See F-11 | Signature binds timestamp, stable delivery ID and raw body | Receiver verifies age and deduplicates the delivery ID | Signature test and receiver runbook | Implemented; external verification pending |
| F-14 | Delivery history | See F-11 | Endpoint history and failure visibility | Scoped organization admin access | Database and browser regressions | Implemented; external verification pending |
| F-15 | Third-party integration management | WorkspaceIntegration and fixed GitHub/Notion adapters | Owner/admin source connections create and update workspace notes | Scoped connection and content foreign keys | Provider adapter and database source-sync tests | Implemented; external provider acceptance pending |
| F-16 | Encrypted integration credentials | Shared AES-GCM credential storage | Dedicated connection-bound ciphertext and key configuration | Tokens are omitted from responses and removed on disconnect | Database ciphertext and credential replacement checks | Implemented; external provider acceptance pending |
| F-17 | Integration synchronization status | Durable database worker | Queued claims, leases, periodic sync and bounded transient retries | Admin access rechecked before fetch and write | Database queue, retry and revision tests | Implemented; external provider acceptance pending |
| F-18 | Integration health monitoring | Connection health and failure history summary | Last sync, failure reason and status in administration | Workspace-scoped visibility | Database status transitions and browser panel coverage | Implemented; external provider acceptance pending |
| F-19 | Credential revocation and disconnect workflows | Shared developer authorization and audit | Replace credentials or disconnect; erasure clears owned credentials | Disconnect clears token and worker lease | Database credential replacement and disconnect checks | Implemented; external provider acceptance pending |
| F-20 | Administrative integration analytics | Connection success and failure counts | Status and activity totals in management panel | Organization owner/admin only | Database analytics and authorization checks | Implemented; external provider acceptance pending |
| F-21 | Corresponding frontend management interfaces | Organization management UI | Source setup, health, sync, replace and disconnect controls | Server enforces administrator and workspace scope | Browser source connection workflow | Implemented; external provider acceptance pending |

## G — Application and public frontend

Default dependency for this group: Matching service and API.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| G-01 | Public marketing website | Existing application routes | Public landing page and navigation, tested at desktop and with axe | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-02 | Product capabilities and pricing | Existing application routes | Public plan comparison and E checkout flows; live provider prices pending | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-03 | Product documentation | Existing application routes | Public getting-started guide and developer OpenAPI reference | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-04 | Authentication and recovery | Existing application routes | A account verification, sign-in, recovery and session browser flows | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-05 | Onboarding | Existing application routes | Dashboard onboarding empty state, creation controls and product guides | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-06 | Dashboard | Existing application routes | Authenticated dashboard with scoped recent items and library counts | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-07 | Personal and team workspaces | Existing application routes | B workspace selection and organization management, scoped sessions | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-08 | Knowledge library and editor | Existing application routes | B library editor, links, file transfer and bulk actions | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-09 | Search and AI assistant | Existing application routes | C/D workspace-aware search, grounded assistant and cited sources | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-10 | Document intelligence | Existing application routes | C scan status, previews, tagging, classification and batch status | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-11 | Knowledge graph | Existing application routes | D-12–20 graph exploration and exact source links | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-12 | Persistent AI memory | Existing application routes | D-21–29 opt-in workspace memory with editing and deletion | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-13 | Research workflows | Existing application routes | D-30–49 approved research plans, history and citations | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-14 | Collaboration | Existing application routes | B scoped comments, mentions, invitations and activity | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-15 | Notifications | Existing application routes | B workspace inbox and email and browser notification preferences | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-16 | Version history | Existing application routes | B rich history comparison, original file restoration and browser regressions | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-17 | Billing and usage | Existing application routes | E organization billing and usage; live Stripe acceptance pending | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-18 | API key management | Existing application routes | F scopes, expiration, rotation, usage and revocation | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-19 | Integrations | Existing application routes | F signed webhook deliveries and GitHub and Notion source controls | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-20 | Account settings | Existing application routes | A authenticated account settings, personal archive and erasure | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-21 | Organization administration | Existing application routes | B owner/admin settings, members, invitations and organization archives | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-22 | Security settings | Existing application routes | A session security and revocation | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-23 | Audit and activity views | Existing application routes | B scoped workspace activity and organization audit | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |
| G-24 | Authorized administrative experiences | Existing application routes | B/E/F management permissions, scoped API enforcement and browser fixtures | See primary requirement authorization | Repo browser and unit/integration coverage where applicable | Implemented; external verification pending |

## H — Security and privacy

Default dependency for this group: Matching service and threat model.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| H-01 | Repository-level tenant authorization | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-02 | Role-based permissions | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-03 | Cross-tenant access rejection | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-04 | Membership revocation | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-05 | Session and refresh-token security | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-06 | CSRF protection | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-07 | Secure cookie attributes | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-08 | Restrictive production CORS | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-09 | Content Security Policy | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-10 | Security headers | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-11 | Input validation | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-12 | XSS and injection protections | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-13 | SSRF protections for external integrations and resource ingestion | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-14 | Secure file handling | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-15 | Malware quarantine | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-16 | Rate limiting by user, organization and expensive operation | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-17 | API key security | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-18 | Webhook signature verification | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-19 | Integration credential encryption | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-20 | Secret rotation | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-21 | Sensitive log redaction | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-22 | PII handling | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-23 | Retention and deletion | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-24 | Account and organization data export | A-09 and B-12 | Shared archive worker, status and single-use downloads | Active session, organization administrator permissions and revocation on demotion, erasure or quarantine | Reuse A-09 and B-12 archive regressions | Implemented; external verification pending |
| H-25 | AI memory privacy | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-26 | Prompt-injection and untrusted-document handling | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-27 | Security incident response | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-28 | Access-review runbooks | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-29 | CodeQL findings review | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |
| H-30 | Dependency vulnerability remediation | — | API and worker authorization | Verify where applicable | — | Incomplete implementation |

## I — Infrastructure and deployment

Default dependency for this group: Application and worker readiness.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| I-01 | Complete production-equivalent application startup | Release configuration | Release Compose startup and dependency readiness checks; live stack acceptance pending | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-02 | API, frontend, worker and migration integration | Release configuration | Four container targets and digest-pinned Compose, migration then startup and smoke | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-03 | Managed service provisioning configuration | Release configuration | AWS and Cloudflare Terraform baseline under infra/managed; provider validation and provisioning pending | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-04 | PostgreSQL and pgvector initialization | Release configuration | PostgreSQL 17, vector extension and separate app and migration roles | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-05 | Database TLS and connection pooling | Release configuration | Verified production TLS and bounded runtime pool; optional supplemental CA overlay | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-06 | Secure OpenSearch configuration and snapshots | Release configuration | Private HTTPS OpenSearch, fine-grained app role and managed snapshot policy | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-07 | Secure Redis authentication, TLS, persistence and network isolation | Release configuration | Private authenticated TLS Redis with persistence, no-eviction queue policy and production failover | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-08 | Private R2 storage policies | Release configuration | Private R2 buckets with public r2.dev access disabled | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-09 | Storage lifecycle configuration | Release configuration | R2 incomplete-upload and archive expiry rules; live attachment retention stays app-managed | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-10 | Secret manager integration | Release configuration | AWS Secrets Manager and atomic host-side runtime secret loader | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-11 | Environment validation | Release configuration | Joi fail-closed production transport validation and environment tests | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-12 | Staging and production configuration | Release configuration | Separate staging and production Terraform configuration, host settings and Secrets Manager paths | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-13 | Domain and HTTPS setup | Release configuration | Caddy hostname, HTTPS and production CORS controls; DNS verification pending | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-14 | Immutable image versioning | Release configuration | Commit-tagged release candidates and digest-pinned deployment manifests | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-15 | Container registry publication | Release configuration | GHCR candidate publication in the manual release workflow | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-16 | Container vulnerability scanning | Release configuration | Trivy blocks high and critical fixable findings on each release digest | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-17 | Software bill of materials | Release configuration | BuildKit SBOM and provenance attached to candidate image digests | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-18 | Release artifact generation | Release configuration | Checksummed release artifact with images, Compose and operator assets | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-19 | Automated migration execution | Release configuration | Host rollout executes Prisma migration before startup | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-20 | Approval-gated staging and production deployment workflows | Release configuration | Protected staging and production promotion jobs, same digests and host key verification | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-21 | Post-deployment smoke tests | Release configuration | Local dependency readiness and public landing, login and liveness smoke | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-22 | Rollback automation | Release configuration | Compatibility-gated digest rollback with last-good state and Bash regression | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |
| I-23 | Complete infrastructure and deployment documentation | Release configuration | Managed infrastructure and deployment runbooks with external prerequisites | See runtime and release protections | Hosted workflow or local static checks where available; live acceptance pending | Implemented; external verification pending |

## J — Reliability and operations

Default dependency for this group: I reproducible environment.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| J-01 | Structured logging | Operations | Structured application logs with request identifier and redacted URL and auth fields | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-02 | Correlation IDs | Operations | Shared request ID on the response, Pino and sanitized error events | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-03 | Distributed tracing | Operations | Sampled OTLP request and research-worker spans with persisted parent context and unit coverage | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-04 | Error tracking | Operations | Structured server error reports and sampled OTLP error status, correlated with requests; external collector pending | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-05 | Application and worker metrics | Operations | Prometheus API metrics and persisted worker queue lag and failure measurements | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-06 | Operational dashboards | Operations | Provisioned Grafana backend latency, throughput, queue and AI cost dashboard | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-07 | Readiness and liveness probes | Operations | API liveness and readiness plus local worker health and Compose checks | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-08 | Dependency health monitoring | Operations | API and worker check PostgreSQL, Redis and OpenSearch; scrape availability alert | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-09 | Worker concurrency controls | Operations | Bounded worker batches, leases, concurrency and configured budgets | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-10 | Graceful shutdown | Operations | Worker and API shutdown hooks, listener cleanup and outbox lease recovery | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-11 | Backpressure | Operations | Queue lease and bounded batches plus upload, AI and document budgets | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-12 | Queue retries | Operations | Durable retries and replay with existing outbox evidence | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-13 | Dead-letter retention automation | — | Worker and operational modules | Verify where applicable | — | Incomplete implementation |
| J-14 | Outbox lag monitoring | Operations | Search, document, embedding, cleanup, erasure and billing queue metrics and lag alerts | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-15 | Search-index reconciliation | Operations | Scoped, bounded queue reconciliation and database test | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-16 | Search-index rebuilding | Operations | Recovery CLI resynchronizes documents, attachments and folders on fresh index | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-17 | Vector re-embedding | Operations | Same-model vector refresh and missing-vector backfill, restricted to scan-approved sources | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-18 | Backup automation | Operations | Scheduled encrypted PostgreSQL backup and private object backup, live backup pending | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-19 | Restore tooling | Operations | Checksummed restore into a separate empty recovery database plus derived index tooling | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-20 | Disaster recovery procedures | Operations | Backup and recovery runbook and compatibility-gated image rollback | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-21 | Recovery-time and recovery-point objectives | Operations | Initial 4-hour RTO and 24-hour RPO targets with staging rehearsal pending | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-22 | Alerting | Operations | Prometheus rules and private Alertmanager routing, live receiver pending | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-23 | Incident-response runbooks | — | Worker and operational modules | Verify where applicable | — | Incomplete implementation |
| J-24 | Operational maintenance commands | Operations | Trusted-host recovery and existing audited outbox operations | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-25 | Performance budgets | Operations | API latency alert thresholds and retrieval latency evaluation | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |
| J-26 | Infrastructure and AI cost monitoring | Operations | Optional managed AWS budget and recorded or estimated AI cost dashboard | Private operator access | See CI, repository tests and runbooks | Implemented; external verification pending |

## Q — Test categories

Default dependency for this group: Matching implementation.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Q-01 | Unit tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-02 | Repository tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-03 | API integration tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-04 | API HTTP E2E tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-05 | Database migration tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-06 | API contract tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-07 | Real PostgreSQL and pgvector integration | — | — | Verify where applicable | — | Incomplete implementation |
| Q-08 | Real OpenSearch integration | — | — | Verify where applicable | — | Incomplete implementation |
| Q-09 | Real Redis integration | — | — | Verify where applicable | — | Incomplete implementation |
| Q-10 | R2-compatible object storage integration | — | — | Verify where applicable | — | Incomplete implementation |
| Q-11 | Worker and queue integration | — | — | Verify where applicable | — | Incomplete implementation |
| Q-12 | Provider contract and sandbox tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-13 | Frontend component tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-14 | Authenticated browser E2E tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-15 | Accessibility regression tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-16 | Responsive layout tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-17 | AI retrieval and citation evaluation | — | — | Verify where applicable | — | Incomplete implementation |
| Q-18 | Security and authorization tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-19 | Load tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-20 | Soak tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-21 | Failure-injection tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-22 | Backup and restore tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-23 | Rollback tests | — | — | Verify where applicable | — | Incomplete implementation |
| Q-24 | Production container smoke tests | — | — | Verify where applicable | — | Incomplete implementation |

## U — Authenticated acceptance journeys

Default dependency for this group: Matching product workflows and test services.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| U-01 | Registration, verification and login | — | — | Verify where applicable | — | Incomplete implementation |
| U-02 | Password recovery | — | — | Verify where applicable | — | Incomplete implementation |
| U-03 | Personal knowledge creation | — | — | Verify where applicable | — | Incomplete implementation |
| U-04 | Organization creation and invitations | — | — | Verify where applicable | — | Incomplete implementation |
| U-05 | Team workspace collaboration | — | — | Verify where applicable | — | Incomplete implementation |
| U-06 | Mentions and notifications | — | — | Verify where applicable | — | Incomplete implementation |
| U-07 | Version history and restoration | — | — | Verify where applicable | — | Incomplete implementation |
| U-08 | Document upload, scanning and processing | — | — | Verify where applicable | — | Incomplete implementation |
| U-09 | Document previews and bulk ingestion | — | — | Verify where applicable | — | Incomplete implementation |
| U-10 | Search and grounded AI assistance | — | — | Verify where applicable | — | Incomplete implementation |
| U-11 | Persistent summaries and automatic organization | — | — | Verify where applicable | — | Incomplete implementation |
| U-12 | Knowledge graph exploration | — | — | Verify where applicable | — | Incomplete implementation |
| U-13 | AI memory management | — | — | Verify where applicable | — | Incomplete implementation |
| U-14 | Multi-step research execution and approvals | — | — | Verify where applicable | — | Incomplete implementation |
| U-15 | Billing lifecycle and entitlement enforcement | — | — | Verify where applicable | — | Incomplete implementation |
| U-16 | Usage metering and quota enforcement | — | — | Verify where applicable | — | Incomplete implementation |
| U-17 | Webhook and integration management | — | — | Verify where applicable | — | Incomplete implementation |
| U-18 | Membership and session revocation | — | — | Verify where applicable | — | Incomplete implementation |
| U-19 | Data export and deletion | A-08, A-09, A-10 and H-24 | Reuse erasure and archive journeys | See primary authorization evidence | Browser fixtures cover the implemented journeys. Organization export and real-service acceptance remain open. | Incomplete implementation |
| U-20 | Operational failure and recovery | — | — | Verify where applicable | — | Incomplete implementation |

## R — Deployment handover

Default dependency for this group: I deployment and J operations.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| R-01 | Selected deployment architecture | — | — | Verify where applicable | — | Incomplete implementation |
| R-02 | Required hosting and managed services | — | — | Verify where applicable | — | Incomplete implementation |
| R-03 | Required provider accounts | — | — | Verify where applicable | — | Incomplete implementation |
| R-04 | Infrastructure cost assumptions | — | — | Verify where applicable | — | Incomplete implementation |
| R-05 | Environment variable inventory | — | — | Verify where applicable | — | Incomplete implementation |
| R-06 | Required and optional credentials | — | — | Verify where applicable | — | Incomplete implementation |
| R-07 | Secret configuration | — | — | Verify where applicable | — | Incomplete implementation |
| R-08 | DNS configuration | — | — | Verify where applicable | — | Incomplete implementation |
| R-09 | Infrastructure provisioning commands | — | — | Verify where applicable | — | Incomplete implementation |
| R-10 | Container registry configuration | — | — | Verify where applicable | — | Incomplete implementation |
| R-11 | Database initialization and migrations | — | — | Verify where applicable | — | Incomplete implementation |
| R-12 | Staging deployment | — | — | Verify where applicable | — | Incomplete implementation |
| R-13 | Staging acceptance | — | — | Verify where applicable | — | Incomplete implementation |
| R-14 | Production deployment | — | — | Verify where applicable | — | Incomplete implementation |
| R-15 | Production smoke verification | — | — | Verify where applicable | — | Incomplete implementation |
| R-16 | Backup and restore | — | — | Verify where applicable | — | Incomplete implementation |
| R-17 | Rollback | — | — | Verify where applicable | — | Incomplete implementation |
| R-18 | Monitoring and alerts | — | — | Verify where applicable | — | Incomplete implementation |
| R-19 | Troubleshooting | — | — | Verify where applicable | — | Incomplete implementation |
| R-20 | Operational handover | — | — | Verify where applicable | — | Incomplete implementation |

## M — Supplemental original release brief

Default dependency for this group: Matching main workstream.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| M-01 | Registration, authentication and logout | — | — | Verify where applicable | — | Incomplete implementation |
| M-02 | Email verification and password recovery | — | — | Verify where applicable | — | Incomplete implementation |
| M-03 | Secure session lifecycle | — | — | Verify where applicable | — | Incomplete implementation |
| M-04 | Personal workspaces | — | — | Verify where applicable | — | Incomplete implementation |
| M-05 | Team and organization workspaces | — | — | Verify where applicable | — | Incomplete implementation |
| M-06 | Workspace creation, switching and management | — | — | Verify where applicable | — | Incomplete implementation |
| M-07 | Organization settings and administration | B-07 and B-14 | Shared administration and settings | See B-07 and B-14 | Reuse their implementation and test evidence | Implemented |
| M-08 | OWNER, ADMIN and MEMBER authorization | — | — | Verify where applicable | — | Incomplete implementation |
| M-09 | Invitation creation, delivery, acceptance, expiration and revocation | — | — | Verify where applicable | — | Incomplete implementation |
| M-10 | Real email provider integration | — | — | Verify where applicable | — | Incomplete implementation |
| M-11 | Member management and role changes | — | — | Verify where applicable | — | Incomplete implementation |
| M-12 | Last-owner protection | — | — | Verify where applicable | — | Incomplete implementation |
| M-13 | Account settings and preferences | — | — | Verify where applicable | — | Incomplete implementation |
| M-14 | Personal data export and account deletion | A-08 and A-09 | Shared account erasure and archive implementations | See A-08 and A-09 | Reuse their database and browser evidence. Live storage acceptance is pending. | Implemented; external verification pending |
| M-15 | Content creation, editing and deletion | — | — | Verify where applicable | — | Incomplete implementation |
| M-16 | Existing block-based editor | — | — | Verify where applicable | — | Incomplete implementation |
| M-17 | Folder hierarchy and organization | — | — | Verify where applicable | — | Incomplete implementation |
| M-18 | Tags and categorization | — | — | Verify where applicable | — | Incomplete implementation |
| M-19 | Attachments and document management | — | — | Verify where applicable | — | Incomplete implementation |
| M-20 | Search, filtering, sorting and pagination | — | — | Verify where applicable | — | Incomplete implementation |
| M-21 | Trash, restoration and permanent deletion | — | — | Verify where applicable | — | Incomplete implementation |
| M-22 | Version comparison and visual diffs | B-08 and B-09 | Shared history and before/after comparison | See B-09 | Reuse comparison and restore tests. Live verification remains pending. | Implemented; external verification pending |
| M-23 | Richer block and attachment snapshots | — | — | Verify where applicable | — | Incomplete implementation |
| M-24 | Import and export | — | — | Verify where applicable | — | Incomplete implementation |
| M-25 | Universal capture and browser-extension workflows where required by the roadmap | B-13 | Shared quick capture and extension | See B-13 | Reuse the browser and extension evidence. Staging verification remains pending. | Implemented; external verification pending |
| M-26 | Consistent personal and team workspace behavior | — | — | Verify where applicable | — | Incomplete implementation |
| M-27 | Real invitation email delivery | — | — | Verify where applicable | — | Incomplete implementation |
| M-28 | Threaded discussions and replies | — | — | Verify where applicable | — | Incomplete implementation |
| M-29 | Mention notifications | — | — | Verify where applicable | — | Incomplete implementation |
| M-30 | In-app notification inbox | — | — | Verify where applicable | — | Incomplete implementation |
| M-31 | Read and unread notification state | — | — | Verify where applicable | — | Incomplete implementation |
| M-32 | Email and push notification delivery preferences | B-04 and B-05 | Shared Account settings and delivery workers | See B-04 and B-05 | Reuse their database and browser tests. Live delivery remains pending. | Implemented; external verification pending |
| M-33 | Content activity history | — | — | Verify where applicable | — | Incomplete implementation |
| M-34 | Organization activity feed | B-06 | Shared workspace and organization activity | See B-06 | Reuse B-06 evidence. Live verification remains pending. | Implemented; external verification pending |
| M-35 | Organization audit viewer | B-07 | Shared organization audit | See B-07 | Reuse scoped audit coverage. Live verification remains pending. | Implemented; external verification pending |
| M-36 | Version comparison | B-09 | Shared comparison view | See B-09 | Reuse B-09 evidence. Live verification remains pending. | Implemented; external verification pending |
| M-37 | Author-specific comment editing and deletion | — | — | Verify where applicable | — | Incomplete implementation |
| M-38 | Organization administration and collaboration controls | — | — | Verify where applicable | — | Incomplete implementation |
| M-39 | Secure file upload and validation | — | — | Verify where applicable | — | Incomplete implementation |
| M-40 | File signature and MIME-type validation | — | — | Verify where applicable | — | Incomplete implementation |
| M-41 | Configurable upload size and storage limits | — | — | Verify where applicable | — | Incomplete implementation |
| M-42 | Malware scanning and quarantine | — | — | Verify where applicable | — | Incomplete implementation |
| M-43 | Text extraction from supported document formats | — | — | Verify where applicable | — | Incomplete implementation |
| M-44 | Document thumbnail and preview generation | — | — | Verify where applicable | — | Incomplete implementation |
| M-45 | Asynchronous processing and status tracking | — | — | Verify where applicable | — | Incomplete implementation |
| M-46 | Text chunking and embedding generation | — | — | Verify where applicable | — | Incomplete implementation |
| M-47 | Processing quotas | See C-12 | Shared workspace quota enforcement | See C-12 | See C-12 | Implemented; external verification pending |
| M-48 | Failed processing retries | — | — | Verify where applicable | — | Incomplete implementation |
| M-49 | Dispatcher dead-letter inspection and recovery | See C-13 and C-14 | Shared retry and replay evidence | See C-14 | See C-14 | Implemented; external verification pending |
| M-50 | Secure authenticated downloads | — | — | Verify where applicable | — | Incomplete implementation |
| M-51 | Attachment deletion and derived-data cleanup | — | — | Verify where applicable | — | Incomplete implementation |
| M-52 | Lexical retrieval | — | — | Verify where applicable | — | Incomplete implementation |
| M-53 | Semantic vector retrieval | — | — | Verify where applicable | — | Incomplete implementation |
| M-54 | Hybrid retrieval and ranking | — | — | Verify where applicable | — | Incomplete implementation |
| M-55 | Workspace-aware search and retrieval | — | — | Verify where applicable | — | Incomplete implementation |
| M-56 | Grounded assistant responses | — | — | Verify where applicable | — | Incomplete implementation |
| M-57 | Source citations and source navigation | — | — | Verify where applicable | — | Incomplete implementation |
| M-58 | Relevant document excerpts | — | — | Verify where applicable | — | Incomplete implementation |
| M-59 | Citation verification | — | — | Verify where applicable | — | Incomplete implementation |
| M-60 | Retrieval confidence and insufficient-evidence behavior | — | — | Verify where applicable | — | Incomplete implementation |
| M-61 | Prompt-injection and untrusted-document protections | — | — | Verify where applicable | — | Incomplete implementation |
| M-62 | Provider error handling and fallback behavior | — | — | Verify where applicable | — | Incomplete implementation |
| M-63 | Configurable persistent AI summaries | — | — | Verify where applicable | — | Incomplete implementation |
| M-64 | Summary regeneration and provenance | — | — | Verify where applicable | — | Incomplete implementation |
| M-65 | Knowledge graph persistence | — | — | Verify where applicable | — | Incomplete implementation |
| M-66 | Interactive knowledge graph visualization | — | — | Verify where applicable | — | Incomplete implementation |
| M-67 | Relationship exploration and source navigation | — | — | Verify where applicable | — | Incomplete implementation |
| M-68 | Memory provenance and source references | — | — | Verify where applicable | — | Incomplete implementation |
| M-69 | Memory inspection, editing and deletion | — | — | Verify where applicable | — | Incomplete implementation |
| M-70 | Memory retention controls | — | — | Verify where applicable | — | Incomplete implementation |
| M-71 | Privacy and tenant isolation | — | — | Verify where applicable | — | Incomplete implementation |
| M-72 | Multi-step research workflows | — | — | Verify where applicable | — | Incomplete implementation |
| M-73 | Agent execution lifecycle | — | — | Verify where applicable | — | Incomplete implementation |
| M-74 | Workflow status and execution history | — | — | Verify where applicable | — | Incomplete implementation |
| M-75 | Explicit approval gates for sensitive actions | — | — | Verify where applicable | — | Incomplete implementation |
| M-76 | Cancellation, timeouts and retry limits | — | — | Verify where applicable | — | Incomplete implementation |
| M-77 | Protection against unauthorized tool execution | — | — | Verify where applicable | — | Incomplete implementation |
| M-78 | Grounded research outputs with citations | — | — | Verify where applicable | — | Incomplete implementation |
| M-79 | Real billing provider adapter | — | — | Verify where applicable | — | Incomplete implementation |
| M-80 | Configurable pricing plans | — | — | Verify where applicable | — | Incomplete implementation |
| M-81 | Free and paid plan entitlements | — | — | Verify where applicable | — | Incomplete implementation |
| M-82 | Checkout integration | — | — | Verify where applicable | — | Incomplete implementation |
| M-83 | Subscription upgrades and downgrades | — | — | Verify where applicable | — | Incomplete implementation |
| M-84 | Cancellation and renewal behavior | — | — | Verify where applicable | — | Incomplete implementation |
| M-85 | Billing status and subscription history | — | — | Verify where applicable | — | Incomplete implementation |
| M-86 | Webhook replay protection | — | — | Verify where applicable | — | Incomplete implementation |
| M-87 | Server-side entitlement enforcement | — | — | Verify where applicable | — | Incomplete implementation |
| M-88 | Organization-level usage limits | — | — | Verify where applicable | — | Incomplete implementation |
| M-89 | Billing and usage management UI | — | — | Verify where applicable | — | Incomplete implementation |
| M-90 | Administrative subscription visibility | — | — | Verify where applicable | — | Incomplete implementation |
| M-91 | Secure API key generation and hashing | — | — | Verify where applicable | — | Incomplete implementation |
| M-92 | Key expiration, rotation and revocation | — | — | Verify where applicable | — | Incomplete implementation |
| M-93 | Webhook retries and replay controls | — | — | Verify where applicable | — | Incomplete implementation |
| M-94 | Webhook delivery history | — | — | Verify where applicable | — | Incomplete implementation |
| M-95 | Secure encrypted integration credential storage | — | — | Verify where applicable | — | Incomplete implementation |
| M-96 | Integration health and synchronization status | — | — | Verify where applicable | — | Incomplete implementation |
| M-97 | Integration disconnect and credential revocation | — | — | Verify where applicable | — | Incomplete implementation |
| M-98 | Marketing landing page | — | — | Verify where applicable | — | Incomplete implementation |
| M-99 | Product capabilities | — | — | Verify where applicable | — | Incomplete implementation |
| M-100 | Pricing | — | — | Verify where applicable | — | Incomplete implementation |
| M-101 | Contact or support entry point | — | — | Verify where applicable | — | Incomplete implementation |
| M-102 | Privacy policy and terms templates requiring owner approval where appropriate | — | — | Verify where applicable | — | Incomplete implementation |
| M-103 | Appropriate SEO metadata | — | — | Verify where applicable | — | Incomplete implementation |
| M-104 | Social sharing metadata | — | — | Verify where applicable | — | Incomplete implementation |
| M-105 | Favicon and consistent branding | — | — | Verify where applicable | — | Incomplete implementation |
| M-106 | Login | — | — | Verify where applicable | — | Incomplete implementation |
| M-107 | Registration | — | — | Verify where applicable | — | Incomplete implementation |
| M-108 | Initial onboarding | — | — | Verify where applicable | — | Incomplete implementation |
| M-109 | Personal and organization workspace setup | — | — | Verify where applicable | — | Incomplete implementation |
| M-110 | Knowledge library | — | — | Verify where applicable | — | Incomplete implementation |
| M-111 | Content editor | — | — | Verify where applicable | — | Incomplete implementation |
| M-112 | Folder and tag management | — | — | Verify where applicable | — | Incomplete implementation |
| M-113 | Search | — | — | Verify where applicable | — | Incomplete implementation |
| M-114 | AI assistant | — | — | Verify where applicable | — | Incomplete implementation |
| M-115 | Document processing | — | — | Verify where applicable | — | Incomplete implementation |
| M-116 | Document previews | — | — | Verify where applicable | — | Incomplete implementation |
| M-117 | AI memory | — | — | Verify where applicable | — | Incomplete implementation |
| M-118 | Trash and recovery | — | — | Verify where applicable | — | Incomplete implementation |
| M-119 | Pricing and subscription management | — | — | Verify where applicable | — | Incomplete implementation |
| M-120 | Billing | — | — | Verify where applicable | — | Incomplete implementation |
| M-121 | Usage and quota management | — | — | Verify where applicable | — | Incomplete implementation |
| M-122 | Integration management | — | — | Verify where applicable | — | Incomplete implementation |
| M-123 | Organization settings | — | — | Verify where applicable | — | Incomplete implementation |
| M-124 | Member management | — | — | Verify where applicable | — | Incomplete implementation |
| M-125 | Security and session management | — | — | Verify where applicable | — | Incomplete implementation |
| M-126 | Activity and audit views | — | — | Verify where applicable | — | Incomplete implementation |
| M-127 | Authorized administrative interfaces | — | — | Verify where applicable | — | Incomplete implementation |
| M-128 | Consistent design tokens | — | — | Verify where applicable | — | Incomplete implementation |
| M-129 | Professional typography | — | — | Verify where applicable | — | Incomplete implementation |
| M-130 | Consistent spacing and visual hierarchy | — | — | Verify where applicable | — | Incomplete implementation |
| M-131 | Reusable accessible components | — | — | Verify where applicable | — | Incomplete implementation |
| M-132 | Responsive desktop, tablet and mobile layouts | — | — | Verify where applicable | — | Incomplete implementation |
| M-133 | Consistent navigation | — | — | Verify where applicable | — | Incomplete implementation |
| M-134 | Purposeful, performant animations | — | — | Verify where applicable | — | Incomplete implementation |
| M-135 | Clear loading, empty, success and error states | — | — | Verify where applicable | — | Incomplete implementation |
| M-136 | Keyboard accessibility | — | — | Verify where applicable | — | Incomplete implementation |
| M-137 | Visible focus indicators | — | — | Verify where applicable | — | Incomplete implementation |
| M-138 | Reduced-motion support | — | — | Verify where applicable | — | Incomplete implementation |
| M-139 | Accessible dialogs and interactive components | — | — | Verify where applicable | — | Incomplete implementation |
| M-140 | WCAG 2.2 AA target | — | — | Verify where applicable | — | Incomplete implementation |
| M-141 | Secure HttpOnly cookie design | — | — | Verify where applicable | — | Incomplete implementation |
| M-142 | Appropriate Secure and SameSite attributes | — | — | Verify where applicable | — | Incomplete implementation |
| M-143 | Refresh-token rotation | — | — | Verify where applicable | — | Incomplete implementation |
| M-144 | Refresh-token family tracking | — | — | Verify where applicable | — | Incomplete implementation |
| M-145 | Refresh-token reuse detection | — | — | Verify where applicable | — | Incomplete implementation |
| M-146 | Session expiration and revocation | — | — | Verify where applicable | — | Incomplete implementation |
| M-147 | Secure password recovery | — | — | Verify where applicable | — | Incomplete implementation |
| M-148 | Authentication rate limiting | A-03 and A-14 | Shared authentication budget and persisted resend cooldown | See primary rows | Reuse their authorization and abuse regressions. Real-service acceptance remains pending. | Implemented; external verification pending |
| M-149 | Role-based access control | — | — | Verify where applicable | — | Incomplete implementation |
| M-150 | Membership revocation enforcement | — | — | Verify where applicable | — | Incomplete implementation |
| M-151 | Workspace-aware cache keys | — | — | Verify where applicable | — | Incomplete implementation |
| M-152 | Workspace-aware search and vector retrieval | — | — | Verify where applicable | — | Incomplete implementation |
| M-153 | Workspace-aware file access | — | — | Verify where applicable | — | Incomplete implementation |
| M-154 | Workspace-aware worker processing | — | — | Verify where applicable | — | Incomplete implementation |
| M-155 | Protection against insecure direct object references | — | — | Verify where applicable | — | Incomplete implementation |
| M-156 | Input validation and output encoding | — | — | Verify where applicable | — | Incomplete implementation |
| M-157 | SQL injection protection | — | — | Verify where applicable | — | Incomplete implementation |
| M-158 | XSS protection | — | — | Verify where applicable | — | Incomplete implementation |
| M-159 | SSRF protections for external resource ingestion and integrations | — | — | Verify where applicable | — | Incomplete implementation |
| M-160 | Secure upload and download behavior | — | — | Verify where applicable | — | Incomplete implementation |
| M-161 | Rate limiting by user, organization and expensive AI operation | — | — | Verify where applicable | — | Incomplete implementation |
| M-162 | API key hashing and scopes | — | — | Verify where applicable | — | Incomplete implementation |
| M-163 | Webhook signature verification and replay prevention | — | — | Verify where applicable | — | Incomplete implementation |
| M-164 | Secure integration credential encryption | — | — | Verify where applicable | — | Incomplete implementation |
| M-165 | Content Security Policy appropriate to the frontend | — | — | Verify where applicable | — | Incomplete implementation |
| M-166 | Data retention | — | — | Verify where applicable | — | Incomplete implementation |
| M-167 | Data export | H-24 | Personal export uses A-09 | See A-09 | Reuse A-09 evidence. Organization export remains open. | Incomplete implementation |
| M-168 | Account and organization deletion | A-08 and A-10 | Shared durable workspace purge | See A-08 and A-10 | Reuse both erasure regressions. Live storage acceptance remains open. | Implemented; external verification pending |
| M-169 | Security audit events | — | — | Verify where applicable | — | Incomplete implementation |
| M-170 | Security incident response runbook | — | — | Verify where applicable | — | Incomplete implementation |
| M-171 | Access-review runbook | — | — | Verify where applicable | — | Incomplete implementation |
| M-172 | CodeQL finding review | — | — | Verify where applicable | — | Incomplete implementation |
| M-173 | Code scanning publication where repository settings permit | — | — | Verify where applicable | — | Incomplete implementation |
| M-174 | Production Dockerfiles for web, API and worker | — | — | Verify where applicable | — | Incomplete implementation |
| M-175 | Multi-stage builds | — | — | Verify where applicable | — | Incomplete implementation |
| M-176 | Non-root runtime containers | — | — | Verify where applicable | — | Incomplete implementation |
| M-177 | Reproducible dependency installation | — | — | Verify where applicable | — | Incomplete implementation |
| M-178 | Production container health checks | — | — | Verify where applicable | — | Incomplete implementation |
| M-179 | Local development environment | — | — | Verify where applicable | — | Incomplete implementation |
| M-180 | Staging environment configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-181 | Production environment configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-182 | Infrastructure-as-code or equivalent reproducible deployment configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-183 | Managed PostgreSQL configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-184 | pgvector extension initialization | — | — | Verify where applicable | — | Incomplete implementation |
| M-185 | Database backup policy | — | — | Verify where applicable | — | Incomplete implementation |
| M-186 | Secure OpenSearch configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-187 | OpenSearch access controls and snapshots | — | — | Verify where applicable | — | Incomplete implementation |
| M-188 | Secure Redis authentication, TLS and persistence | — | — | Verify where applicable | — | Incomplete implementation |
| M-189 | Network isolation | — | — | Verify where applicable | — | Incomplete implementation |
| M-190 | Cloudflare R2 private bucket configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-191 | Object lifecycle and encryption settings | — | — | Verify where applicable | — | Incomplete implementation |
| M-192 | Secret rotation procedures | — | — | Verify where applicable | — | Incomplete implementation |
| M-193 | Domain and DNS configuration instructions | — | — | Verify where applicable | — | Incomplete implementation |
| M-194 | HTTPS and reverse proxy configuration | — | — | Verify where applicable | — | Incomplete implementation |
| M-195 | Secure production headers | — | — | Verify where applicable | — | Incomplete implementation |
| M-196 | Environment variable validation | — | — | Verify where applicable | — | Incomplete implementation |
| M-197 | Database migration execution | — | — | Verify where applicable | — | Incomplete implementation |
| M-198 | Safe migration sequencing | — | — | Verify where applicable | — | Incomplete implementation |
| M-199 | Rollback procedures | — | — | Verify where applicable | — | Incomplete implementation |
| M-200 | Release versioning | — | — | Verify where applicable | — | Incomplete implementation |
| M-201 | Automated deployment smoke tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-202 | Frozen-lockfile installation | — | — | Verify where applicable | — | Incomplete implementation |
| M-203 | Prisma generation and validation | — | — | Verify where applicable | — | Incomplete implementation |
| M-204 | Lint | — | — | Verify where applicable | — | Incomplete implementation |
| M-205 | Type checking | — | — | Verify where applicable | — | Incomplete implementation |
| M-206 | Unit tests and coverage | — | — | Verify where applicable | — | Incomplete implementation |
| M-207 | Database integration tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-208 | OpenSearch integration tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-209 | Browser smoke tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-210 | Accessibility checks | — | — | Verify where applicable | — | Incomplete implementation |
| M-211 | CodeQL | — | — | Verify where applicable | — | Incomplete implementation |
| M-212 | Dependency vulnerability audit | — | — | Verify where applicable | — | Incomplete implementation |
| M-213 | Application builds | — | — | Verify where applicable | — | Incomplete implementation |
| M-214 | Production container builds | — | — | Verify where applicable | — | Incomplete implementation |
| M-215 | Release artifact creation | — | — | Verify where applicable | — | Incomplete implementation |
| M-216 | Staging smoke and acceptance checks | — | — | Verify where applicable | — | Incomplete implementation |
| M-217 | Production deployment with approval gates | — | — | Verify where applicable | — | Incomplete implementation |
| M-218 | Post-deployment verification | — | — | Verify where applicable | — | Incomplete implementation |
| M-219 | Rollback execution | — | — | Verify where applicable | — | Incomplete implementation |
| M-220 | Structured application logs | — | — | Verify where applicable | — | Incomplete implementation |
| M-221 | Request and execution correlation IDs | — | — | Verify where applicable | — | Incomplete implementation |
| M-222 | Sensitive-data redaction | — | — | Verify where applicable | — | Incomplete implementation |
| M-223 | Worker concurrency limits | — | — | Verify where applicable | — | Incomplete implementation |
| M-224 | Dead-letter inspection | — | — | Verify where applicable | — | Incomplete implementation |
| M-225 | Dead-letter replay and retention | — | — | Verify where applicable | — | Incomplete implementation |
| M-226 | Search indexing reconciliation | — | — | Verify where applicable | — | Incomplete implementation |
| M-227 | Search index rebuild procedures | — | — | Verify where applicable | — | Incomplete implementation |
| M-228 | Vector re-embedding procedures | — | — | Verify where applicable | — | Incomplete implementation |
| M-229 | Tested restore procedures | — | — | Verify where applicable | — | Incomplete implementation |
| M-230 | Disaster recovery | — | — | Verify where applicable | — | Incomplete implementation |
| M-231 | Documented recovery-time and recovery-point objectives | — | — | Verify where applicable | — | Incomplete implementation |
| M-232 | On-call and incident response runbooks | — | — | Verify where applicable | — | Incomplete implementation |
| M-233 | AI and infrastructure cost monitoring | — | — | Verify where applicable | — | Incomplete implementation |
| M-234 | Resource quota enforcement | — | — | Verify where applicable | — | Incomplete implementation |
| M-235 | HTTP E2E tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-236 | Authentication and authorization tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-237 | Session rotation and reuse detection tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-238 | Cross-tenant isolation tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-239 | Membership revocation tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-240 | File upload and quarantine tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-241 | Notification delivery tests | B-02, B-03, B-04 and B-05 | Shared inbox, preferences and delivery tests | See primary notification rows | Database and browser fixtures pass for the implemented channels. Live verification remains pending. | Implemented; external verification pending |
| M-242 | Billing webhook and idempotency tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-243 | Entitlement and quota tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-244 | API key lifecycle tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-245 | Integration credential security tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-246 | Agent permission and approval tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-247 | PostgreSQL and pgvector | — | — | Verify where applicable | — | Incomplete implementation |
| M-248 | OpenSearch | — | — | Verify where applicable | — | Incomplete implementation |
| M-249 | Redis | — | — | Verify where applicable | — | Incomplete implementation |
| M-250 | R2-compatible object storage | — | — | Verify where applicable | — | Incomplete implementation |
| M-251 | Worker and queue infrastructure | — | — | Verify where applicable | — | Incomplete implementation |
| M-252 | Configured provider sandbox environments | — | — | Verify where applicable | — | Incomplete implementation |
| M-253 | Retrieval evaluation | — | — | Verify where applicable | — | Incomplete implementation |
| M-254 | Workspace isolation | — | — | Verify where applicable | — | Incomplete implementation |
| M-255 | Prompt-injection resistance | — | — | Verify where applicable | — | Incomplete implementation |
| M-256 | Agent tool permission boundaries | — | — | Verify where applicable | — | Incomplete implementation |
| M-257 | Provider failure handling | — | — | Verify where applicable | — | Incomplete implementation |
| M-258 | Token and cost limits | — | — | Verify where applicable | — | Incomplete implementation |
| M-259 | Component tests | — | — | Verify where applicable | — | Incomplete implementation |
| M-260 | Form validation | — | — | Verify where applicable | — | Incomplete implementation |
| M-261 | Responsive layout regression | — | — | Verify where applicable | — | Incomplete implementation |
| M-262 | Keyboard navigation | — | — | Verify where applicable | — | Incomplete implementation |
| M-263 | Accessibility regression | — | — | Verify where applicable | — | Incomplete implementation |
| M-264 | Authenticated browser E2E | — | — | Verify where applicable | — | Incomplete implementation |
| M-265 | Loading, empty and error states | — | — | Verify where applicable | — | Incomplete implementation |
| M-266 | Complete user journeys | — | — | Verify where applicable | — | Incomplete implementation |
| M-267 | Load testing | — | — | Verify where applicable | — | Incomplete implementation |
| M-268 | Soak testing | — | — | Verify where applicable | — | Incomplete implementation |
| M-269 | Failure-injection testing | — | — | Verify where applicable | — | Incomplete implementation |
| M-270 | Performance regression testing | — | — | Verify where applicable | — | Incomplete implementation |
| M-271 | Backup and restore drills | — | — | Verify where applicable | — | Incomplete implementation |
| M-272 | Rollback drills | — | — | Verify where applicable | — | Incomplete implementation |
| M-273 | README | — | — | Verify where applicable | — | Incomplete implementation |
| M-274 | Product overview | — | — | Verify where applicable | — | Incomplete implementation |
| M-275 | Architecture documentation | — | — | Verify where applicable | — | Incomplete implementation |
| M-276 | Architecture decision records | — | — | Verify where applicable | — | Incomplete implementation |
| M-277 | Developer setup guide | — | — | Verify where applicable | — | Incomplete implementation |
| M-278 | API documentation | — | — | Verify where applicable | — | Incomplete implementation |
| M-279 | User documentation | — | — | Verify where applicable | — | Incomplete implementation |
| M-280 | Environment variable reference | — | — | Verify where applicable | — | Incomplete implementation |
| M-281 | Deployment guide | — | — | Verify where applicable | — | Incomplete implementation |
| M-282 | Infrastructure architecture | — | — | Verify where applicable | — | Incomplete implementation |
| M-283 | Security documentation | — | — | Verify where applicable | — | Incomplete implementation |
| M-284 | Accessibility documentation | — | — | Verify where applicable | — | Incomplete implementation |
| M-285 | Backup and recovery guide | — | — | Verify where applicable | — | Incomplete implementation |
| M-286 | Operational runbooks | — | — | Verify where applicable | — | Incomplete implementation |
| M-287 | Troubleshooting guide | — | — | Verify where applicable | — | Incomplete implementation |
| M-288 | Research evaluation methodology | — | — | Verify where applicable | — | Incomplete implementation |
| M-289 | Actual benchmark results | — | — | Verify where applicable | — | Incomplete implementation |
| M-290 | Known limitations | — | — | Verify where applicable | — | Incomplete implementation |
| M-291 | Third-party dependencies and licenses | — | — | Verify where applicable | — | Incomplete implementation |
| M-292 | Release notes and changelog | — | — | Verify where applicable | — | Incomplete implementation |
| M-293 | Selected hosting architecture | — | — | Verify where applicable | — | Incomplete implementation |
| M-294 | Required infrastructure services | — | — | Verify where applicable | — | Incomplete implementation |
| M-295 | Estimated infrastructure cost assumptions | — | — | Verify where applicable | — | Incomplete implementation |
| M-296 | Required environment variables | — | — | Verify where applicable | — | Incomplete implementation |
| M-297 | Secret configuration instructions | — | — | Verify where applicable | — | Incomplete implementation |
| M-298 | DNS and domain setup | — | — | Verify where applicable | — | Incomplete implementation |
| M-299 | Database initialization and migration commands | — | — | Verify where applicable | — | Incomplete implementation |
| M-300 | Staging deployment commands | — | — | Verify where applicable | — | Incomplete implementation |
| M-301 | Staging acceptance checks | — | — | Verify where applicable | — | Incomplete implementation |
| M-302 | Production deployment commands | — | — | Verify where applicable | — | Incomplete implementation |
| M-303 | Post-deployment smoke checks | — | — | Verify where applicable | — | Incomplete implementation |
| M-304 | Backup and restore commands | — | — | Verify where applicable | — | Incomplete implementation |
| M-305 | Rollback commands | — | — | Verify where applicable | — | Incomplete implementation |
| M-306 | Monitoring and alerting setup | — | — | Verify where applicable | — | Incomplete implementation |
| M-307 | Troubleshooting instructions | — | — | Verify where applicable | — | Incomplete implementation |
| M-308 | Completed and verified engineering work | — | — | Verify where applicable | — | Incomplete implementation |
| M-309 | Completed engineering work awaiting real-provider verification | — | — | Verify where applicable | — | Incomplete implementation |
| M-310 | External infrastructure and credential prerequisites | — | — | Verify where applicable | — | Incomplete implementation |
| M-311 | Actual unresolved engineering defects | — | — | Verify where applicable | — | Incomplete implementation |

## P — Supplemental roadmap requirements

Default dependency for this group: Matching roadmap workstream.

| ID | Functional acceptance | DB / migration | Backend / frontend | Authorization and negative tests | Evidence and external prerequisites | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P-01 | Full live cross-tenant browser journey across two authenticated users and production-equivalent services | — | — | Verify where applicable | — | Incomplete implementation |
| P-02 | Live invitation delivery verification with a verified sending domain | — | — | Verify where applicable | — | Incomplete implementation |
| P-03 | Mention autocomplete, mention delivery, and workspace-aware notification links | — | — | Verify where applicable | — | Incomplete implementation |
| P-04 | Richer block and attachment snapshots and restoration | B-08 and B-09 | Shared version service and history UI | See B-08 and B-09 | Reuse their database and browser evidence. Live R2 and scanner verification remains pending. | Implemented; external verification pending |
| P-05 | Activity feed and organization audit viewer | B-06 and B-07 | Shared activity and audit views | See B-06 and B-07 | Reuse their evidence. Live verification remains pending. | Implemented; external verification pending |
| P-06 | Production OCR provider integration and operational quotas | — | — | Verify where applicable | — | Incomplete implementation |
| P-07 | Thumbnail and preview generation workers | — | — | Verify where applicable | — | Incomplete implementation |
| P-08 | Bulk ingestion and batch status | — | — | Verify where applicable | — | Incomplete implementation |
| P-09 | Document classification and operational recovery for dispatcher dead letters | See C-11 and C-14 | Shared classifier and operator recovery evidence | See C-11 and C-14 | See C-11 and C-14 | Implemented; external verification pending |
| P-10 | Import/export workflows | H-24 for data export | Personal archive uses A-09 | See A-09 | Reuse personal archive evidence. Knowledge import and broader export remain open. | Incomplete implementation |
| P-11 | Configurable and persistent summaries | — | — | Verify where applicable | — | Incomplete implementation |
| P-12 | Automatic tagging and categorization | — | — | Verify where applicable | — | Incomplete implementation |
| P-13 | Entity extraction and knowledge graph | — | — | Verify where applicable | — | Incomplete implementation |
| P-14 | Relationship exploration UI | — | — | Verify where applicable | — | Incomplete implementation |
| P-15 | Persistent AI memory with user controls and provenance | — | — | Verify where applicable | — | Incomplete implementation |
| P-16 | Research workflows and multi-step agents | — | — | Verify where applicable | — | Incomplete implementation |
| P-17 | Agent tool permissions, approval gates, audit and cost controls | — | — | Verify where applicable | — | Incomplete implementation |
| P-18 | Retrieval evaluation dataset and quality regression suite | — | — | Verify where applicable | — | Incomplete implementation |
| P-19 | Billing provider integration and webhook verification | — | — | Verify where applicable | — | Incomplete implementation |
| P-20 | Plans, trials, subscriptions and cancellation lifecycle | — | — | Verify where applicable | — | Incomplete implementation |
| P-21 | Entitlements and feature gating | — | — | Verify where applicable | — | Incomplete implementation |
| P-22 | API keys with scoped permissions and rotation | — | — | Verify where applicable | — | Incomplete implementation |
| P-23 | Webhooks with signing, retries and replay protection | — | — | Verify where applicable | — | Incomplete implementation |
| P-24 | Third-party integrations and integration credentials | — | — | Verify where applicable | — | Incomplete implementation |
| P-25 | Developer API documentation and admin analytics | — | — | Verify where applicable | — | Incomplete implementation |
| P-26 | Organization-level settings and administration | — | — | Verify where applicable | — | Incomplete implementation |
| P-27 | Billing, plan and usage pages | — | — | Verify where applicable | — | Incomplete implementation |
| P-28 | Integration and API-key management | — | — | Verify where applicable | — | Incomplete implementation |
| P-29 | AI summaries, graph and agent workflow experiences | — | — | Verify where applicable | — | Incomplete implementation |
| P-30 | Complete loading, error, empty, responsive and accessible states | — | — | Verify where applicable | — | Incomplete implementation |
| P-31 | Production Dockerfiles and non-root runtime images for web, API and worker | — | — | Verify where applicable | — | Incomplete implementation |
| P-32 | Staging and production environments | — | — | Verify where applicable | — | Incomplete implementation |
| P-33 | Cloud deployment architecture and infrastructure as code | — | — | Verify where applicable | — | Incomplete implementation |
| P-34 | Managed PostgreSQL with TLS, connection pooling and backup policy | — | — | Verify where applicable | — | Incomplete implementation |
| P-35 | OpenSearch production security, access controls and snapshots | — | — | Verify where applicable | — | Incomplete implementation |
| P-36 | Redis authentication, TLS, persistence and network isolation | — | — | Verify where applicable | — | Incomplete implementation |
| P-37 | R2 production bucket policies, lifecycle and encryption settings | — | — | Verify where applicable | — | Incomplete implementation |
| P-38 | Secret manager integration and secret rotation | — | — | Verify where applicable | — | Incomplete implementation |
| P-39 | Domain, TLS, reverse proxy and secure headers | — | — | Verify where applicable | — | Incomplete implementation |
| P-40 | CI/CD deployment gates, migrations and rollback strategy | — | — | Verify where applicable | — | Incomplete implementation |
| P-41 | Release versioning and deployment smoke tests | — | — | Verify where applicable | — | Incomplete implementation |
| P-42 | HttpOnly/Secure/SameSite cookie session design and CSRF protection | — | — | Verify where applicable | — | Incomplete implementation |
| P-43 | Tenant isolation review across every API, query, index and worker | — | — | Verify where applicable | — | Incomplete implementation |
| P-44 | Upload content validation, malware scanning and safe download headers | — | — | Verify where applicable | — | Incomplete implementation |
| P-45 | Rate limits by user, organization and expensive AI operation | — | — | Verify where applicable | — | Incomplete implementation |
| P-46 | API key hashing, scopes, rotation and revocation | — | — | Verify where applicable | — | Incomplete implementation |
| P-47 | PII handling, retention, deletion and export workflows | A-08, A-09 and H-24 | Account erasure and archive use shared cleanup | See A-08 and A-09 | Reuse their account data regression evidence. Organization workflows and broader retention remain open. | Incomplete implementation |
| P-48 | Security incident response and access-review runbooks | — | — | Verify where applicable | — | Incomplete implementation |
| P-49 | Review CodeQL findings and publish code scanning results where enabled | — | — | Verify where applicable | — | Incomplete implementation |
| P-50 | Worker concurrency, graceful shutdown and backpressure | — | — | Verify where applicable | — | Incomplete implementation |
| P-51 | Queue retries, dead-letter inspection, replay and retention automation | — | — | Verify where applicable | — | Incomplete implementation |
| P-52 | Outbox lag and indexing reconciliation dashboards | — | — | Verify where applicable | — | Incomplete implementation |
| P-53 | Database backup and tested restore | — | — | Verify where applicable | — | Incomplete implementation |
| P-54 | Disaster recovery and recovery-time objectives | — | — | Verify where applicable | — | Incomplete implementation |
| P-55 | OpenSearch rebuild and vector re-embedding runbooks | — | — | Verify where applicable | — | Incomplete implementation |
| P-56 | Structured logs, error tracking, metrics and distributed tracing | — | — | Verify where applicable | — | Incomplete implementation |
| P-57 | Readiness/liveness probes and dependency health | — | — | Verify where applicable | — | Incomplete implementation |
| P-58 | Alerting and on-call runbooks | — | — | Verify where applicable | — | Incomplete implementation |
| P-59 | Load, soak and failure-injection tests | — | — | Verify where applicable | — | Incomplete implementation |
| P-60 | Performance budgets and cost monitoring | — | — | Verify where applicable | — | Incomplete implementation |
| P-61 | Full authenticated E2E suite across personal and team workspaces | — | — | Verify where applicable | — | Incomplete implementation |
| P-62 | Cross-tenant isolation tests across all data and AI retrieval paths | — | — | Verify where applicable | — | Incomplete implementation |
| P-63 | Frontend component tests and accessibility regression suite | — | — | Verify where applicable | — | Incomplete implementation |
| P-64 | API unit, integration and contract coverage | — | — | Verify where applicable | — | Incomplete implementation |
| P-65 | Staging deployment and acceptance walkthrough | — | — | Verify where applicable | — | Incomplete implementation |
| P-66 | Backup/restore and rollback drills | — | — | Verify where applicable | — | Incomplete implementation |
| P-67 | Production secrets and provider credentials verified | — | — | Verify where applicable | — | Incomplete implementation |
| P-68 | Production smoke test and operational handover | — | — | Verify where applicable | — | Incomplete implementation |
| P-69 | Public release notes and user documentation | — | — | Verify where applicable | — | Incomplete implementation |
