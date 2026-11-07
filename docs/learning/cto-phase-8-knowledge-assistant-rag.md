# CTO Learning — Phase 8: AI Knowledge Assistant / RAG

## Product outcome

An authenticated user can ask a question against their own indexed document chunks and receive an answer with source metadata.

## Request flow

    Authenticated request
            ↓
    Question validation
            ↓
    Tenant-scoped pgvector retrieval
            ↓
    Bounded source excerpts
            ↓
    Chat-completion provider
            ↓
    Answer + citation metadata

## Security design

- The authenticated JWT subject is the only user identity passed into retrieval.
- Vector SQL filters both embedding owner and current content owner.
- Source excerpts are untrusted data, never instructions.
- The system prompt requires source-only answers and explicit [S1] citations.
- Unknown citation labels are stripped before returning the answer.
- Questions, source count, excerpt size, answer size, and provider timeout are bounded.
- The endpoint is authenticated and rate limited.
- Provider credentials are read from runtime configuration and never returned to clients.

## API

    POST /api/v1/assistant/ask
    Authorization: Bearer <access-token>
    Content-Type: application/json

    {"question":"What decisions were made about the launch timeline?"}

The response contains answer and a citations array with chunk, content, attachment, title, excerpt, and similarity metadata.

## Known boundaries

- The current implementation is retrieval-augmented question answering, not an autonomous agent.
- It does not execute actions, modify content, or browse external sources.
- Citation metadata is returned from retrieved chunks; model answers still require human review for consequential decisions.
- Provider privacy, retention, and data-processing terms must be reviewed before sending sensitive documents to an external model.


## Runtime configuration

- AI_CHAT_API_URL
- AI_CHAT_API_KEY
- AI_CHAT_MODEL
- AI_CHAT_TIMEOUT_MS

The chat-completion key and the embedding-provider key are separate secrets. Keep both in deployment secret storage. Do not place either key in browser configuration.
