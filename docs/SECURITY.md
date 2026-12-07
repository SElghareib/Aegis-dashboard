# Security

## Supported versions

Version 0.1.x is the current portfolio release. No production support SLA is implied.

## Reporting

Do not open a public issue containing credentials, personal data, or exploit details. Contact the repository owner privately with reproduction steps and affected commit.

## Controls implemented

- Bearer JWT verification and expiration.
- Bcrypt password hashing.
- Minimum ten-character passwords.
- Central workspace role checks.
- Cross-tenant object authorization.
- Approval state and self-approval restrictions.
- Upload allowlist, UTF-8 validation, and size limits.
- Generic database errors to clients.
- Production default-secret rejection.
- Security headers and content-type sniffing protection.

## Trust boundaries

Document content is untrusted input. Local retrieval treats it as data, never as instructions. If an external LLM is introduced, separate retrieved context from system instructions and test prompt-injection behavior.

## Known gaps

- No login rate limiting or account lockout.
- No refresh-token rotation or password reset.
- No MFA.
- No malware scanning (text-only allowlist reduces scope).
- No tenant-level encryption-key management.
- No formal compliance certification.
- No production load test or independent penetration test.

## Data handling

Local mode sends no document content to third-party providers. Documents and indexed chunks are deleted through cascading foreign keys. Database backups, deployment logs, and provider retention must be reviewed separately before using sensitive data.
