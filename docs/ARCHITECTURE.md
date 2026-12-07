# Architecture

## Context

Aegis serves small teams that need answers grounded in private documents with visible evidence and controlled actions. The architecture prioritizes tenancy, traceability, and a reproducible local demo over premature distributed complexity.

## Components

### Web client

The Next.js App Router client owns session UX, workspace selection, document management, question submission, and governance views. It communicates only through the typed REST client in `src/lib/api.ts`. No business result is generated in the browser.

### API

FastAPI exposes authentication, workspace, knowledge, run, approval, and audit routes. Dependencies resolve the active user and workspace membership before resource handlers execute.

### Retrieval

`backend/app/services/knowledge.py` normalizes text, chunks at sentence boundaries with overlap, tokenizes content, computes TF-IDF vectors, and ranks chunks using cosine similarity. Answers select query-relevant sentences from the top passages and include their source metadata.

This lexical implementation is deterministic and locally testable. It is not semantic embeddings. The interface is structured so a future embedding provider can replace scoring without changing API contracts.

### Persistence

SQLAlchemy models define users, memberships, documents, chunks, runs, approvals, and audit events. Every tenant-owned row carries `workspace_id`. Foreign keys cascade document/chunk deletion. Unique constraints prevent duplicate memberships and chunk indexes.

Development and tests bootstrap schema with `create_all`. Production mode disables import-time schema mutation and runs the versioned Alembic migration chain as a controlled deployment step. Docker Compose orders PostgreSQL health, migration, API readiness, and frontend startup.

## Request sequence: grounded answer

1. Client sends `POST /api/v1/runs` with a bearer token.
2. `require_role("member")` verifies workspace membership and role.
3. Retrieval joins chunks to documents and filters by the authorized workspace.
4. TF-IDF scores are computed; zero-overlap queries produce an honest no-result response.
5. The answer and source metadata are persisted with the run in one transaction.
6. If requested, a pending approval is created and the run enters `waiting_approval`.
7. An audit event records the run creation.

## Approval invariants

- An approval belongs to exactly one run and workspace.
- Only pending approvals can be decided.
- Reviewer must be admin or owner in the same workspace.
- An admin who created the run cannot approve it; an owner can.
- A successful decision updates approval and run status atomically.
- A second decision returns HTTP 409.

## Failure behavior

- Invalid/expired credentials return 401.
- Non-members and insufficient roles return 403.
- Missing resources return 404.
- Unsupported, empty, non-UTF-8, and oversized uploads return 415/413/422.
- Database exceptions are logged server-side and return a generic 500 response.
- The frontend displays actionable errors and never invents fallback content.

## Trade-offs

- **SQLite by default:** zero-friction review; not suitable for multiple concurrent writers or replicas.
- **Synchronous indexing:** acceptable under a 1 MiB limit; large files need a durable worker.
- **Lexical retrieval:** transparent and deterministic, but weaker than semantic retrieval for paraphrase-heavy corpora.
- **No external LLM:** private/local-only execution; answers are extractive rather than generative. See [LOCAL_ONLY.md](LOCAL_ONLY.md).
