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
- pytest: **16 passed**, 3 warnings. JWT regression tests reject expired tokens and tokens signed with an algorithm other than HS256.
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

## Docker Compose configuration

```bash
docker compose config --quiet
```

Passed using explicit CI-only placeholder values for required environment variables. This checks Compose interpolation and schema; it does **not** prove that every image builds, the whole stack starts correctly, or the service is deployable behind a production ingress.

## Browser verification

The browser project checks registration, document upload, grounded-answer retrieval, an approval request, and reviewer decision on desktop and a 412px phone-width touch viewport. The phone-width project intentionally tests the responsive layout in headless Chromium; it is not claimed as a physical Android-device or soft-keyboard test.

Latest integrated CI run: **2 passed** (desktop Chromium and a 412px phone-width touch viewport). Both run through registration, document upload, grounded answer, approval request, reviewer decision, and approved-summary download. This is browser automation in headless Chromium, not a physical-device test.

## Security and operational limits

- Dependency audits cover known vulnerabilities in the resolved JavaScript and Python dependency trees at the time of the run; they are not application security audits.
- The repo has no public production deployment or availability/SLA claim.
- A real Docker Compose startup and image-build exercise remains outstanding.
- Production ingress, HTTPS termination, exact CORS origins, secret storage/rotation, backups and restore, resource limits, monitoring/alerting, load testing, and independent penetration testing remain outside this CI verification.
- Login rate limiting, MFA, refresh-token rotation, and password reset are not implemented.
