# Milestone 2 — AI Ingestion Engine

## Goal

Turn uploaded source files into durable, inspectable, provenance-aware text chunks. PostgreSQL remains canonical; object storage retains the original; BullMQ executes extraction asynchronously.

## Supported extraction paths

| Source | Extraction |
|---|---|
| Plain text, Markdown, CSV | UTF-8 text normalization |
| JSON | Parse and pretty-print valid JSON |
| DOCX | Bounded extraction of `word/document.xml` |
| Text-based PDF | Extract text operators from PDF streams |
| Scanned PDF and supported images | Configured OCR HTTP service |

Video/audio files may be stored as attachments, but transcription is not part of this milestone. They must not be represented as successfully extracted text.

## Durable upload-to-worker handoff

1. Validate the file signature, MIME type, size, and authenticated content ownership.
2. Upload the original object to private R2 storage.
3. In one PostgreSQL transaction, create attachment metadata, the search outbox event, and a `DocumentProcessingOutboxEvent`.
4. A dedicated worker dispatcher claims pending events using `FOR UPDATE SKIP LOCKED`, a lease, and bounded batches.
5. The dispatcher publishes an idempotent BullMQ job whose ID is scoped to the attachment and outbox event.
6. The event is marked DISPATCHED only after queue publication succeeds. Redis failures return it to PENDING with capped exponential backoff; expired PROCESSING leases can be reclaimed.
7. The document processor verifies object size and SHA-256 checksum before extraction.
8. Extraction, chunk replacement, processing metadata, and COMPLETED state are committed atomically.
9. Terminal source/validation failures become FAILED and are not pointlessly retried by BullMQ. Transient infrastructure failures use bounded queue retries.

A successful upload no longer depends on Redis being available. PostgreSQL retains the processing intent until the worker can publish it.

## Provenance

- Original upload checksum: SHA-256.
- Extraction method: `plain-text`, `docx-xml`, `pdf-text`, or `ocr`.
- Each chunk stores its deterministic index, character count, and start/end offsets in the normalized extracted-text coordinate space.
- Attachment processing metadata records extraction method, extracted character count, and chunk count.
- Chunk reads remain scoped through the authenticated attachment owner.

Offsets refer to normalized extracted text, not byte offsets or page coordinates in the original binary file. Page-level PDF/OCR provenance is a future enhancement.

## Limits and security controls

- Existing upload limit: 100 MB.
- Extracted text limit: 5,000,000 characters.
- DOCX XML extraction: 10 MB document XML limit, 10,000 archive-entry limit, and a 100:1 expansion-ratio limit.
- PDF compressed streams are bounded to 10 MB during extraction.
- OCR input is limited to 20 MB; OCR response is streamed with a 5 MB cap and a 60-second timeout.
- OCR endpoints must use HTTPS outside local development.
- OCR endpoint and credentials are trusted server configuration, never user-supplied URLs.
- Uploaded file signatures are checked before object storage writes.
- Source size and checksum are verified again after download.
- Retrieved content remains untrusted data; extraction does not make embedded instructions authoritative.

## Dead-letter operations and retention

- Document dispatch outbox events become DEAD_LETTER after 12 failed dispatch attempts.
- Operators can replay one event with an explicit actor and reason. Replay creates a new event, preserving the original dead-letter history and avoiding reuse of a failed BullMQ job ID.
- Dispatched events are eligible for cleanup after 30 days.
- Replay audit records are retained for 365 days.
- Pending, processing, and dead-letter events are never removed by routine retention cleanup.

Commands (run from `apps/api` after build):

```bash
pnpm document-processing:replay --event-id <event-id> --actor <operator> --reason "<reason>"
pnpm document-processing:prune --dry-run
pnpm document-processing:prune
```

## Explicitly deferred

- Embeddings and vector indexing (Milestone 3).
- Semantic/hybrid retrieval (Milestone 3).
- Audio/video transcription.
- Full fidelity page/paragraph/table/layout extraction and page-coordinate citations.
- Malware scanning and sandboxed parser isolation; these remain production launch gates and must be completed before accepting untrusted high-risk enterprise files.
- Automated content understanding, entity/fact extraction, and RAG (Milestone 4).

## Acceptance

- PostgreSQL migration applies cleanly from the current main schema.
- Attachment metadata and processing intent commit atomically.
- Upload succeeds while Redis is unavailable after the object and database commit; pending work is relayed when Redis recovers.
- Concurrent dispatchers do not claim the same event.
- Queue publication retries, expired lease recovery, dead-letter replay, and retention invariants are tested.
- Object size/checksum mismatch is rejected before extraction.
- Extraction/chunk persistence is atomic and repeatable.
- Lint, typecheck, unit, API E2E, PostgreSQL integration, browser smoke, accessibility, build, dependency audit, and CodeQL all pass on the final PR head.
