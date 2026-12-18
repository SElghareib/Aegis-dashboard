# Release evidence

## Scope and environment

This is CI evidence for the source tree in this pull request, not evidence of a public deployment.

- Python **3.12.16** in GitHub Actions.
- Node.js **22.x** in GitHub Actions.
- PostgreSQL **16.16** CI service.
- Next.js **16.5.3**, using the webpack static export build.

## Backend verification

CI commands:

```bash
pip install -r requirements.txt ruff pip-audit
pip-audit -r requirements.txt
ruff check app tests migrations scripts
pytest tests --cov=app --cov-report=term-missing
alembic upgrade head
alembic downgrade base
alembic upgrade head
python scripts/evaluate_retrieval.py
```

Latest completed backend run on the upgraded dependency set:

- `pip-audit`: **0 known vulnerabilities** in the resolved backend requirements.
- Ruff: all checks passed.
- pytest: **18 passed**, 3 warnings. Coverage includes failed-login throttling, recovery after a successful sign-in, JWT expiry and explicit HS256 enforcement, upload metadata checks, tenant boundaries, approval/export authorization, and audit events.
- Coverage: **92%**.
- Alembic upgrade/downgrade/upgrade cycle: passed.
- Retrieval evaluation: passed.

## Frontend verification

CI commands:

```bash
npm ci
npm audit
npm run lint
npm run typecheck
npm run build
```

Latest completed frontend run on the patched dependency tree:

- Root dependency tree: **0 npm audit findings** across 446 packages.
- Lint: passed.
- Type-check: passed.
- Production webpack build/static export: passed.

## Docker Compose build and startup

The integrated CI run passed both configuration validation and a cold-start smoke test using isolated CI-only credentials:

```bash
docker compose config --quiet
docker compose up --detach --build
curl --fail http://localhost:8000/health/ready
curl --fail http://localhost:3000/
docker compose down --volumes --remove-orphans
```

All three images (backend, migration, frontend) built successfully. PostgreSQL became healthy, the migration container completed, the API passed its readiness check, and the frontend returned a successful HTTP response. The temporary stack and database volume were removed afterward.

This verifies a single-host Compose startup in GitHub Actions. It does **not** establish production ingress, HTTPS, operational resilience, availability, backups, monitoring, or load capacity.

## Browser verification

The browser project checks registration, document upload, grounded-answer retrieval, an approval request, and reviewer decision on desktop and a 412px phone-width touch viewport. The phone-width project intentionally tests the responsive layout in headless Chromium; it is not claimed as a physical Android-device or soft-keyboard test.

Latest integrated CI run: **2 passed** (desktop Chromium and a 412px phone-width touch viewport). Both run through registration, document upload, grounded answer, approval request, reviewer decision, and approved-summary download. The workspace UI also includes responsive navigation, workspace switching, searchable document and answer libraries, citation inspection, approval queue, and audit history. This is browser automation in headless Chromium, not a physical-device test.

## Security and operational limits

- Dependency audits cover known vulnerabilities in the resolved JavaScript and Python dependency trees at the time of the run; they are not application security audits.
- The repo has no public production deployment or availability/SLA claim.
- Docker Compose image-build and startup have a CI smoke test, but the stack has not been deployed or operated in a production environment.
- Production ingress, HTTPS termination, exact CORS origins, secret storage/rotation, backups and restore, resource limits, monitoring/alerting, load testing, and independent penetration testing remain outside this CI verification.
- MFA, refresh-token rotation, and password reset are not implemented. Login attempts are throttled; this is not a substitute for those additional controls.
