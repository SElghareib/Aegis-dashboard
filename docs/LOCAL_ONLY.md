# Private / local-only data policy

## Product guarantee

Aegis does not send document content, queries, embeddings, or answers to external AI providers.

The application has no external LLM or embedding-provider configuration. Retrieval and answer composition run inside the backend process using local deterministic algorithms.

## Data lifecycle

1. Uploaded text is validated and stored in the configured relational database.
2. Chunks are derived locally and stored in the same database.
3. Queries and source rankings are computed locally.
4. Answers are extractive selections from stored source text.
5. Deleting a document cascades to its chunks through the ORM.
6. Runs retain citations and answer text until explicitly removed through database administration.

## Network behavior

The browser calls only the configured Aegis API. The backend makes no outbound provider calls. Package installation and container image pulls are deployment-time activities and do not contain workspace data.

## Deployment responsibilities

Self-hosting does not automatically make a deployment private. Operators must:

- use HTTPS and restrict network access;
- secure database credentials and backups;
- avoid third-party analytics/session-replay tools on authenticated pages;
- configure log retention without document bodies or tokens;
- review hosting-provider data processing terms;
- enforce access controls and backup encryption.

## Future changes

Any future external provider requires a new explicit decision, an opt-in setting, a data-flow diagram, retention controls, and updated tests/documentation. It must never be enabled silently.
