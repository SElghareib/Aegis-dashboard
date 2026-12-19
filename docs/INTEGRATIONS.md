# Service integrations

Aegis exposes a deliberately narrow machine API for trusted services. Human sessions remain separate and continue to use the existing user JWT endpoints.

## Contract

Base path: `/api/v1/integrations`.

| Method | Endpoint | Required scope | Purpose |
|---|---|---|---|
| POST | `/token` | Client credentials | Exchange a provisioned client ID/secret for a short-lived bearer token |
| GET | `/health` | `integrations:health` | Authenticated integration health check |
| POST | `/knowledge/search` | `knowledge:search` | Search an allowlisted workspace and return grounded excerpts |

Tokens have the Aegis API as their audience, expire after 15 minutes by default, and carry an explicit workspace allowlist. They are not valid as human user tokens.

## Configure a client

Generate a unique secret for each consuming application:

```bash
openssl rand -hex 32
```

Set a dedicated `SERVICE_TOKEN_SIGNING_KEY` (at least 32 random characters) and `SERVICE_CLIENTS_JSON` in Aegis's environment. The signing key is different from both the human JWT key and the client secret. Example for a local Nexus instance:

```json
{
  "nexus-oms": {
    "secret": "<same-secret-configured-in-Nexus>",
    "scopes": ["knowledge:search", "integrations:health"],
    "workspace_ids": [1]
  }
}
```

Set the matching secret in Nexus as `AEGIS_CLIENT_SECRET` and set `AEGIS_WORKSPACE_ID` to the same allowed workspace. Do not put this secret in frontend variables, source control, screenshots, or browser storage.

## Token exchange

```bash
curl -X POST http://localhost:8002/api/v1/integrations/token \
  -u "nexus-oms:$AEGIS_CLIENT_SECRET" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "grant_type=client_credentials" \
  --data-urlencode "scope=knowledge:search"
```

## Grounded knowledge search

```bash
curl -X POST http://localhost:8002/api/v1/integrations/knowledge/search \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"workspace_id":1,"query":"cancellation policy","top_k":4}'
```

The response contains an extractive answer, document/chunk citations, relevance scores, and an `insufficient_evidence` flag. A caller should preserve the citations and avoid presenting an answer when that flag is true.

## Operational notes

- Workspace IDs are an explicit allowlist in each client registration.
- The machine endpoint only supports retrieval; it cannot upload, delete, approve, or export documents.
- Revoke access by removing the client from `SERVICE_CLIENTS_JSON` and restarting the API. Rotate the matching caller secret at the same time.
- Use HTTPS between services outside a local development environment.
- The human JWT signing key and machine-client secret are different credentials with different purposes.
