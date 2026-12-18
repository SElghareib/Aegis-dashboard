# Dependency security maintenance

**Date:** 17 December 2026  
**Scope:** Root frontend dependencies and pinned backend Python requirements.

## JavaScript dependency remediation

- Updated `next` and `eslint-config-next` together to **16.5.3**.
- Regenerated the root npm lockfile using Node.js **22.23.5** and npm **10.9.9**.
- Applied compatible fixes with `npm audit fix`; no forced major-version upgrade was used.
- CI reported **0 vulnerabilities** across the audited root dependency tree (446 packages).

## Python dependency remediation

- Removed `python-jose` and its `ecdsa` dependency; replaced JWT signing/verification with **PyJWT 2.15.1** and an explicit `HS256` verification allowlist. Regression tests assert expired and HS512-signed tokens are rejected.
- Upgraded FastAPI to **0.168.1** and allowed its resolver-selected compatible Starlette version rather than pinning Starlette independently.
- Upgraded `python-multipart` to **0.0.36**.
- Upgraded the test stack to **pytest 9.0.3** and **pytest-cov 7.1.0**.
- The blocking `pip-audit -r requirements.txt` CI step completed with no known vulnerabilities in the pinned backend requirements and their resolved dependencies.

The audit uncovered 36 vulnerability records across five packages in the previous resolved environment: `python-jose`, `python-multipart`, `pytest`, `starlette`, and `ecdsa`. These were addressed by the upgrades and JWT-library replacement rather than suppressing the findings.

## Application security changes

- Added a database-backed failed-login throttle: five unsuccessful attempts per 15-minute window for each HMAC-keyed client/account fingerprint.
- The throttle stores neither raw IP addresses nor account identifiers; expired attempt records are pruned during login checks.
- API responses now use `Cache-Control: no-store`, and include baseline frame, content-type, referrer, and permissions headers. Production disables FastAPI interactive docs/OpenAPI.
- The static frontend adds a baseline Content Security Policy and browser security headers.

## CI enforcement

- `npm audit` is a blocking frontend CI check.
- `pip-audit -r requirements.txt` is a blocking backend CI check.
- CI also runs Ruff, backend tests, migration up/down checks, retrieval evaluation, frontend lint/type-check/build, browser E2E, and Docker Compose configuration validation.
- The mobile browser project uses a 412px viewport with touch enabled. Headless Chromium is not treated as an Android-device/soft-keyboard emulator.

## Verification boundary

A clean dependency audit means the scanners found no currently catalogued advisories in the audited dependency trees at the time of the run. It is not a penetration test, code audit, or guarantee that the application has no security flaws. The separate E2E package is installed independently and is not part of the root npm audit scope.

No production deployment, operational load test, backup/restore exercise, or independent penetration test is implied.
