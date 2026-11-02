# CTO Learning — Phase 5: Document Intelligence

## Product outcome

An uploaded file becomes a durable, permission-scoped source of normalized text and chunks that later phases can index, embed, retrieve, and cite.

## Architecture

1. The authenticated attachment API validates the file and verifies content ownership.
2. The original binary remains in private Cloudflare R2 storage.
3. The API publishes a BullMQ job using the attachment ID as the stable job ID.
4. A dedicated worker downloads the object, extracts text, normalizes whitespace, and creates overlapping chunks.
5. Chunk replacement and the COMPLETED status update commit in one PostgreSQL transaction.
6. Transient failures use five attempts with exponential backoff; the attachment is marked FAILED only after the final attempt.

## CTO decisions and trade-offs

- **Separate worker process:** API and CPU/memory-heavy extraction can scale independently while remaining a modular monolith.
- **Object storage for binaries:** PostgreSQL stores metadata and extracted chunks, not large source files.
- **Queue-based processing:** upload latency is independent of extraction latency; transient failures can be retried.
- **Idempotency:** attachment ID is the BullMQ job ID; chunk IDs are deterministic per attachment and chunk index. Retries replace the chunk set transactionally.
- **Tenant isolation:** the worker resolves attachment ownership through the parent content and checks the user ID carried in the job.
- **OCR adapter:** image and scanned-PDF OCR is delegated to an operator-configured HTTP endpoint. Request JSON is `{ "mimeType": "...", "contentBase64": "..." }`; response JSON must contain a string `text` field. Store credentials as deployment secrets.
- **Bounded processing:** extracted text is capped at 5 million characters and the preview API returns at most 100 chunks. Character-based chunk size and overlap are initial defaults. Token-aware chunking and embedding-specific tuning belong with retrieval and RAG.

## Operational concerns

Monitor queue depth, oldest job age, processing duration, retry count, OCR provider errors, and FAILED attachment count. Keep R2 private. Define retention and deletion behavior for originals, extracted text, and chunks together. A transactional outbox is a future hardening option if queue publication must be atomic with database persistence.

## Implemented boundaries

- Text, Markdown, CSV, JSON, DOCX and text-based PDF extraction are implemented.
- Image and scanned-PDF OCR require `DOCUMENT_OCR_ENDPOINT` and optionally `DOCUMENT_OCR_API_KEY`.
- Extracted text is persisted as chunks; this phase does not create embeddings or semantic indexes.
- PDF extraction is a lightweight text-operator parser. Complex/encrypted PDFs, tables, and layout fidelity need a dedicated parser evaluation before broad production rollout.
