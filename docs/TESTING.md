# Testing strategy

## Layers

**Unit tests** cover tokenization, chunk preservation, and boundary behavior.

**API integration tests** run against a fresh in-memory relational database and exercise the real ASGI application:

- health and authentication contracts;
- registration validation and duplicate handling;
- document upload and indexing;
- grounded answer content and source identity;
- approval creation, decision, and double-review rejection;
- export denied while pending, downloadable only after approval, and denied across workspace boundaries;
- successful exports emit an audit event;
- audit emission;
- cross-workspace denial;
- upload validation;
- honest behavior when retrieval has no evidence.

**PostgreSQL integration** runs the registration → upload → retrieval workflow against a real PostgreSQL database when `TEST_DATABASE_URL` is set. The test creates and drops its own schema, so only use a disposable database.

**Retrieval evaluation** uses synthetic documents and versioned question/source fixtures. It reports Recall@3, MRR, and no-answer accuracy. CI requires perfect scores on this small regression set; this is a smoke benchmark, not a claim of general quality.

**Browser E2E** uses Playwright Chromium at desktop and mobile widths to verify registration, upload, cited answers, approval creation, and approval completion.

**Static/build checks** cover Ruff, ESLint, TypeScript, and the Next.js production bundle.

## Commands

```bash
cd backend
pytest tests --cov=app --cov-report=term-missing
ruff check app tests migrations scripts
python scripts/evaluate_retrieval.py

# Disposable PostgreSQL database only
TEST_DATABASE_URL=postgresql+psycopg2://aegis:test-password@localhost:5432/aegis_test \
  pytest tests/test_postgres.py

cd ..
npm run lint
npm run typecheck
npm run build
npm install --prefix e2e
npx --prefix e2e playwright install chromium
npm --prefix e2e test
```

## Evidence policy

Test/build claims must come from a successful command in CI or a recorded local run. If execution is unavailable, status is reported as unverified. See `SPRINT_STATUS.md` for the latest recorded evidence.
