# Roadmap

## Product policy

Aegis is private/local-only. External generative AI and embedding providers are out of scope unless the owner explicitly changes this policy after reviewing data-flow, retention, and cost controls.

## Shipped in the current source

- Responsive Aegis workspace UI with desktop sidebar, mobile navigation, workspace switching, searchable documents/history, citation inspection, approval queue, and audit timeline.
- Transactional registration with personal workspace.
- Bearer JWT authentication with database-backed failed-login throttling.
- Central role-based tenancy checks.
- Real UTF-8 document upload, chunking, indexing, and deletion.
- Deterministic TF-IDF retrieval with citations.
- Persisted answer history.
- Governed export approval state machine with a workspace-authorized text download after approval and an audit event for each successful export.
- Workspace audit events.
- API integration, PostgreSQL integration, retrieval unit, and Playwright browser tests.
- Alembic initial migration and migration up/down CI checks.
- PostgreSQL 16 Compose stack.
- Synthetic retrieval benchmark with Recall@3, MRR, and no-answer accuracy.
- Dockerfiles, environment example, and GitHub Actions.
- Architecture, security, operations, local-only policy, and decision documentation.

## Next sprint candidates

1. Durable document-processing jobs with retries and status polling.
2. Optional local semantic retrieval using a self-hosted embedding model, evaluated against the TF-IDF baseline.
3. Authentication hardening: refresh-token rotation, password reset, and MFA.
4. Pagination and dataset-scale retrieval benchmarks.
5. Backup/restore automation and deployment runbook.
6. Full WCAG audit, keyboard-only interaction pass, and broader browser coverage.

## Explicitly not claimed

- External LLM or embedding-provider integration.
- Production-scale availability.
- Multi-region deployment.
- Background workers.
- Real-time collaboration.
- Compliance certification.
- Independently audited security.
