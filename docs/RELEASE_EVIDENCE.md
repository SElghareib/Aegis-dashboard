# Release evidence

## Environment

- Python 3.13.13
- Node.js 20.20.2
- PostgreSQL 17 (local integration verification)
- Next.js 16.1.1 with webpack static export

## Verified commands and results

### Backend

```bash
pip install -r backend/requirements.txt ruff
ruff check app tests migrations scripts
pytest tests --cov=app --cov-report=term-missing
python scripts/evaluate_retrieval.py
```

Results:

- Ruff: all checks passed.
- pytest: **9 passed, 1 skipped** (PostgreSQL test skipped when `TEST_DATABASE_URL` is absent).
- Coverage: **92%**.
- Retrieval: **Recall@3 1.000, MRR 1.000, no-answer accuracy 1.000**.

### Frontend

```bash
npm ci
npm run lint
npm run typecheck
npm run build
```

Results: all passed. Production output is a static export in `out/`.

The default Turbopack builder exceeded the sandbox memory limit. The release uses `next build --webpack`, which completed successfully. Static export also avoids standalone dependency duplication and is served by Nginx in Docker.

### Migrations

```bash
alembic upgrade head
alembic downgrade base
alembic upgrade head
```

Passed on both SQLite and PostgreSQL.

### PostgreSQL integration

```bash
TEST_DATABASE_URL=postgresql+psycopg2://aegis:test-password@localhost:5432/aegis_test \
  pytest tests/test_postgres.py -q
```

Passed against PostgreSQL 17. The test exercises readiness, registration, login, workspace creation, upload/indexing, retrieval, citations, and persisted chunks.

### Browser workflow

```bash
npm run build
npm install --prefix e2e
npx --prefix e2e playwright install --with-deps chromium
# Start the API on port 8000, then:
npm --prefix e2e test
```

Passed on Chromium desktop and mobile viewports. The workflow covers registration, document upload, grounded answer, governed action request, and approval.

## Defects found and fixed during verification

1. `passlib==4.0.1` did not exist; pinned Passlib 1.7.4 and bcrypt 4.0.1.
2. Ruff found unused imports, missing exception chaining, an unused assignment, implicit zip strictness, and compact test formatting.
3. Test helpers were imported from the wrong package path.
4. The evaluation script could not import the app when invoked directly.
5. A test failed to create the outsider user before login.
6. A chunking test incorrectly rejected intentional overlap.
7. A malformed JSX closing tag prevented frontend parsing.
8. Login sent URL-encoded credentials with a JSON content type.
9. The Playwright static server path was relative to the wrong directory.
10. The approval assertion matched both a status badge and an audit event.

## Remaining verification

- Docker build/Compose startup.
- GitHub Actions execution.
- Production deployment, load, backup/restore, and security review.
