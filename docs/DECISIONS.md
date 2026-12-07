# Architecture decision records

## ADR-001: One coherent AI workspace product

**Status:** accepted.

The inherited repository mixed a cloud-security dashboard UI with an unrelated AI-workspace backend. We retained the backend domain and replaced the mock UI. This avoids maintaining two product narratives and makes the end-to-end workflow demonstrable.

## ADR-002: Next.js and FastAPI as separate applications

**Status:** accepted.

Next.js provides typed interactive UX; FastAPI provides validation, OpenAPI documentation, and Python-based retrieval. The separation adds deployment complexity but keeps the AI/data layer independently testable and replaceable.

## ADR-003: Deterministic local retrieval before external providers

**Status:** accepted.

The first release uses TF-IDF and extractive answers. This removes API-key and cost barriers, keeps documents local, and produces reproducible tests. Semantic embeddings and generative answers are deferred until an evaluation harness exists.

## ADR-004: SQLite for local evaluation

**Status:** accepted.

A clean clone should run without external services. SQLite supports the relational invariants and test workflow. PostgreSQL is the deployment target for concurrent production use; dialect-sensitive behavior must be integration-tested before that claim is made.

## ADR-005: Centralized role dependency

**Status:** accepted.

Workspace authorization is enforced through `services/tenancy.py` rather than duplicated router helpers. This gives tests and reviewers one place to reason about role hierarchy and cross-tenant denial.

## ADR-006: Synchronous indexing under strict limits

**Status:** accepted.

Indexing runs in the upload transaction while files are capped at 1 MiB. This is honest and reliable for the portfolio scope. A durable queue is required before raising limits or promising background processing.
