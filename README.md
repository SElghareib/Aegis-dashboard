# Aegis — Grounded AI Workspace

Aegis is a multi-tenant knowledge workspace that answers questions from your documents, shows the exact supporting passages, and puts sensitive actions behind human approval.

**Portfolio thesis:** valuable AI is not a chat box. It is retrieval you can inspect, permissions you can test, and operations you can audit.

> **Implementation status:** the core workflow is implemented and API-backed. Aegis is **private/local-only**: deterministic TF-IDF retrieval and extractive answers run inside the backend, with no external model calls, fabricated embeddings, or random demo outcomes. See [the local-only policy](docs/LOCAL_ONLY.md) and [roadmap](docs/ROADMAP.md).


## Product screenshots

### Dashboard
![Aegis dashboard](screenshots/Aegis_Dashboard.png)

### Governance
![Aegis governance](screenshots/Aegis_Governance.png)

### Knowledge
![Aegis knowledge workspace](screenshots/Aegis_Knowledge.png)

### History and audit trail
![Aegis history](screenshots/Aegis_History.png)

## Core workflow

1. Create an account and receive an isolated personal workspace.
2. Upload a UTF-8 `.txt`, `.md`, or `.csv` document (maximum 1 MiB).
3. Aegis chunks and indexes the document in PostgreSQL-compatible relational storage.
4. Ask a question and receive an answer with source document, chunk, and relevance score.
5. Optionally request a governed export; an administrator or owner must approve it.
6. Inspect workspace-scoped audit events.

## Architecture

```text
Next.js + TypeScript UI
        │  typed REST client / bearer JWT
        ▼
FastAPI API ── authorization ── workspace-scoped queries
        │
        ├── SQLAlchemy models (users, login attempts, memberships, documents, chunks, runs, approvals, audit)
        ├── TF-IDF retrieval + extractive answer composition
        └── SQLite locally / PostgreSQL in deployed environments
```

The current design deliberately avoids infrastructure that the product does not yet need. There is no pretend vector database, no fake worker, and no simulated agent trace. The retrieval algorithm is explainable and deterministic, which also makes it straightforward to test.

## Quick start

### Prerequisites

- Python 3.12+
- Node.js 22+
- npm

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example ../.env
# Set SECRET_KEY in .env before using a shared environment.
uvicorn app.main:app --reload --port 8000
```

API documentation: <http://localhost:8000/docs>

### Frontend

```bash
npm ci
npm run dev
```

Open <http://localhost:3000>. If the API runs elsewhere, set `NEXT_PUBLIC_API_URL` before building.

### Docker

```bash
cp .env.example .env
# Generate and set SECRET_KEY and POSTGRES_PASSWORD (for example: `openssl rand -hex 32`).
# The Compose stack refuses to start with an unset database password.
# For remote use, set NEXT_PUBLIC_API_URL to the browser-reachable HTTPS API origin.
docker compose up --build
```

The Compose stack runs PostgreSQL 16, applies Alembic migrations before starting the API, and uses a persistent database volume. Set unique random `SECRET_KEY` and `POSTGRES_PASSWORD` values in `.env`; Compose has no known default database password. For remote use, set `NEXT_PUBLIC_API_URL` to the browser-reachable HTTPS API origin. The stack is intended for single-host evaluation, not managed production hosting. For local multi-project development, Compose publishes the Aegis UI at `http://localhost:3001` and the API at `http://localhost:8002`; the corresponding `.env.example` uses `NEXT_PUBLIC_API_URL=http://localhost:8002`. These ports are intentionally distinct from Nexus OMS (3000/8001) and Agentic-RAG (3002/8003).

### Browser workflow test

With the API running on port 8000:

```bash
npm ci
npm run build
npm install --prefix e2e
npx --prefix e2e playwright install --with-deps chromium
# Start the API on port 8000, then:
npm --prefix e2e test
```

The responsive workspace includes searchable source and answer libraries, citation details, workspace switching, an approval queue, and an audit timeline. The Playwright suite runs the complete register → upload → cited answer → approval → download workflow on desktop and a phone-width touch viewport.


## Shared demo accounts and sample workspace

Aegis uses the same three local demo identities as Nexus OMS:

| Role | Email | Password |
|---|---|---|
| Owner / administrator | `admin@nexus.dev` | `NexusAdmin123!` |
| Administrator / operator | `operator@nexus.dev` | `NexusOperator123!` |
| Viewer | `viewer@nexus.dev` | `NexusViewer123!` |

The corresponding `DEMO_*_PASSWORD` settings can be overridden in `.env`. The seeder only creates missing accounts; it does not reset a password or delete existing data. These credentials are for local portfolio demos and must not be used in production.

After the database migrations have completed, seed the shared workspace and its sample content:

```bash
# Docker Compose marks the running API as production, so explicitly mark this
# one-off seeder process as a demo task.
docker compose run --rm -e ENVIRONMENT=demo backend python -m scripts.seed_demo
```

The shared `Platform Demo Workspace` includes four searchable Markdown policies, five saved grounded questions and answers, and one pending export approval. Sign in with any of the three accounts to inspect the same documents and answer history. Owners can review the pending approval; viewers can inspect but cannot upload or approve.

The operation is idempotent and does not run automatically when the API starts. Existing user passwords and non-demo workspaces are left untouched. Copy the printed `workspace_id` into Nexus as `AEGIS_WORKSPACE_ID`; its value can be greater than 1 if this database already contains workspaces.

## Verification

```bash
# Backend
cd backend
pip install -r requirements.txt ruff pip-audit
pip-audit -r requirements.txt
pytest tests --cov=app --cov-report=term-missing
ruff check app tests migrations scripts
python scripts/evaluate_retrieval.py

# Optional PostgreSQL integration test (use a disposable database)
export TEST_DATABASE_URL=postgresql+psycopg2://aegis:test-password@localhost:5432/aegis_test
pytest tests/test_postgres.py

# Frontend
npm ci
npm audit
npm run lint
npm run typecheck
npm run build
```

CI enforces Python and npm dependency audits, backend lint/tests, migration round-trips, retrieval evaluation, frontend lint/type-check/build, responsive browser E2E, Docker Compose configuration, and a full Compose build/startup smoke test on pull requests.

Tests cover authentication, transactional registration, cross-tenant denial, upload validation, real retrieval, cited answers, approval transitions, double-review prevention, audit events, and honest no-result behavior.

## API surface

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Create user, workspace, and owner membership atomically |
| POST | `/api/v1/auth/login` | Exchange credentials for a bearer token |
| GET | `/api/v1/auth/me` | Current user |
| GET/POST | `/api/v1/workspaces` | List/create workspaces |
| GET | `/api/v1/workspaces/{id}` | Workspace detail |
| GET/POST | `/api/v1/knowledge/{id}/documents` | List/upload and index documents |
| GET/DELETE | `/api/v1/knowledge/documents/{id}` | Inspect/delete document |
| POST | `/api/v1/runs` | Ask a grounded question |
| GET | `/api/v1/runs/{id}` | Run and citations |
| GET | `/api/v1/workspaces/{id}/runs` | Recent answer history |
| GET | `/api/v1/workspaces/{id}/approvals` | Approval queue (admin+) |
| POST | `/api/v1/approvals/{id}/decision` | Approve/reject (admin+) |
| GET | `/api/v1/approvals/{id}/export` | Download the grounded summary after approval (workspace member+) |
| GET | `/api/v1/workspaces/{id}/audit` | Audit trail (admin+) |
| GET | `/health/live`, `/health/ready` | Liveness/readiness |
| POST | `/api/v1/integrations/token` | Exchange provisioned machine credentials for a short-lived service token |
| GET | `/api/v1/integrations/health` | Authenticated integration health check |
| POST | `/api/v1/integrations/knowledge/search` | Read-only extractive retrieval for allowlisted workspaces |

## Security model

- Passwords are bcrypt-hashed; JWTs expire and are verified against the active user. Failed sign-ins are throttled to five attempts per 15-minute window for each keyed client/account fingerprint.
- Workspace membership is checked on every resource operation.
- Cross-workspace object IDs are denied.
- Viewer/member/admin/owner role hierarchy is centralized in one dependency.
- Admins cannot approve their own request unless they are the workspace owner.
- Approved summary downloads re-check workspace membership and approval status; rejected or pending requests cannot be exported.
- Each successful export is recorded as an `approval.exported` audit event.
- Upload type and size are validated; only UTF-8 text formats are accepted.
- Production startup rejects known placeholder secrets and secrets shorter than 32 characters.
- Audit events never store document content or credentials.

This is portfolio software, not a certification claim. Complete a deployment-specific threat model before handling sensitive real-world data.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Service integrations](docs/INTEGRATIONS.md)
- [Decision records](docs/DECISIONS.md)
- [Operations](docs/OPERATIONS.md)
- [Security](docs/SECURITY.md)
- [Private / local-only policy](docs/LOCAL_ONLY.md)
- [Testing](docs/TESTING.md)
- [Roadmap and limitations](docs/ROADMAP.md)
- [Portfolio case study](docs/CASE_STUDY.md)
- [Delivery status](SPRINT_STATUS.md)
- [Release evidence](docs/RELEASE_EVIDENCE.md)

## Tech stack

**Frontend:** Next.js App Router, React, TypeScript, Tailwind CSS, Lucide icons.  
**Backend:** FastAPI, Pydantic, SQLAlchemy, PyJWT, bcrypt.  
**Storage:** SQLite for zero-configuration local development; PostgreSQL 16 with Alembic migrations in Docker/CI.  
**Quality:** pytest, coverage, Ruff, ESLint, TypeScript, GitHub Actions.

## License

MIT. See [LICENSE](LICENSE).
