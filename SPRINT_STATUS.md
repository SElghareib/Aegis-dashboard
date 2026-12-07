# Delivery status

## Product policy

Private/local-only. No external AI provider settings or outbound document-processing calls.

## Verified release evidence

Verified in a clean local build directory on Python 3.13, Node 20, and PostgreSQL 17:

| Check | Result |
|---|---|
| Python dependency installation | Passed after correcting the Passlib pin |
| Ruff: app, tests, migrations, scripts | Passed |
| Backend pytest | 9 passed, 1 skipped without PostgreSQL |
| Backend coverage | 92% |
| Retrieval benchmark | Recall@3 1.000, MRR 1.000, no-answer accuracy 1.000 |
| Frontend dependency installation | Passed |
| ESLint | Passed |
| TypeScript | Passed |
| Next.js static production build | Passed |
| Alembic on SQLite | Upgrade → downgrade → upgrade passed |
| PostgreSQL workflow integration | Passed |
| Alembic on PostgreSQL | Upgrade → downgrade → upgrade passed |
| Playwright Chromium desktop | Passed |
| Playwright mobile | Passed |

The PostgreSQL integration test is skipped when `TEST_DATABASE_URL` is absent. It was separately executed against PostgreSQL 17 and passed.

See `docs/RELEASE_EVIDENCE.md` for commands and fixes made during verification.

## Sprint 5 — execution baseline

Completed. The root blocker was exhausted temporary disk space. After cleaning temporary artifacts, installation and verification commands produced reliable results.

## Sprint 6 — PostgreSQL and migrations

Complete and verified:

- Alembic environment, initial migration, and template.
- Production startup no longer bootstraps schema at import.
- PostgreSQL Compose service and ordered migration job.
- PostgreSQL workflow integration test.
- Migration up/down/up checks on SQLite and PostgreSQL.

## Sprint 7 — evaluation and browser verification

Complete and verified:

- Synthetic retrieval benchmark and fixtures.
- Recall@3, MRR, and no-answer accuracy reporting.
- Playwright desktop/mobile workflow.
- Browser test caught and fixed a form-content-type integration bug.

## Sprint 8 — local-only packaging

Complete:

- Removed external-provider configuration.
- Added local-only policy and operator responsibilities.
- Updated documentation and release evidence.
- Added lower-memory static export build and Nginx serving.
- Added source/static release packaging.

## Not yet verified

- Docker image builds and Compose orchestration in this sandbox.
- GitHub Actions execution.
- Production load, backup/restore, and independent security review.
