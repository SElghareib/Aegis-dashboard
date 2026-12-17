# Security

## Supported versions

Version 0.1.x is the current portfolio release. No production support SLA is implied.

## Reporting

Do not open a public issue containing credentials, personal data, or exploit details. Contact the repository owner privately with reproduction steps and affected commit.

## Controls implemented

- Bearer JWT verification and expiration.
- Bcrypt password hashing with a dummy-hash verification path to reduce account-enumeration timing differences.
- Database-backed failed-login throttling: five attempts per 15-minute client/account window, keyed with an HMAC fingerprint so raw IP addresses and account identifiers are not stored in throttle records.
- Minimum ten-character passwords.
- Central workspace role checks.
- Cross-tenant object authorization.
- Approval state and self-approval restrictions.
- Upload allowlist, UTF-8 validation, and size limits.
- Generic database errors to clients.
- Production default-secret rejection.
- API and static UI security headers, no-store API responses, a browser content-security policy, and content-type sniffing protection.
- Production OpenAPI and interactive docs are disabled.

## Trust boundaries

Document content is untrusted input. Local retrieval treats it as data, never as instructions. If an external LLM is introduced, separate retrieved context from system instructions and test prompt-injection behavior.

## Known gaps

- No MFA, password reset, or refresh-token rotation.
- No refresh-token rotation or password reset.
- No MFA.
- No malware scanning (text-only allowlist reduces scope).
- No tenant-level encryption-key management.
- No formal compliance certification.
- No production load test or independent penetration test.

## Data handling

Local mode sends no document content to third-party providers. Documents and indexed chunks are deleted through cascading foreign keys. Database backups, deployment logs, and provider retention must be reviewed separately before using sensitive data.
