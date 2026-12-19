"""Short-lived, scoped credentials for trusted service-to-service calls.

Human sessions continue to use the existing user JWT flow. Service tokens are
separate identities, have a service-specific audience, and cannot satisfy user
authentication dependencies.
"""

import json
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from fastapi import Depends, Form, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBasic, HTTPBasicCredentials, HTTPBearer
from jwt import PyJWTError

from .config import get_settings

SERVICE_ISSUER = "aegis"
SERVICE_AUDIENCE = "aegis-api"
SERVICE_TOKEN_ALGORITHM = "HS256"
basic_auth = HTTPBasic(auto_error=False)
bearer_auth = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class ServicePrincipal:
    client_id: str
    scopes: frozenset[str]
    workspace_ids: frozenset[int]


def _signing_key() -> str:
    key = get_settings().SERVICE_TOKEN_SIGNING_KEY
    if len(key) < 32 or key.lower().startswith(("replace-with-", "change-me", "your-")):
        raise HTTPException(status_code=503, detail="Service token signing key is not configured")
    return key


def _load_service_clients() -> dict[str, dict[str, Any]]:
    raw = get_settings().SERVICE_CLIENTS_JSON
    try:
        clients = json.loads(raw.strip() or "{}")
    except (TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=503, detail="Service authentication is misconfigured") from exc
    if not isinstance(clients, dict):
        raise HTTPException(status_code=503, detail="Service authentication is misconfigured")
    return clients


def _configured_scopes(client: dict[str, Any]) -> set[str]:
    raw_scopes = client.get("scopes", [])
    if not isinstance(raw_scopes, list) or not all(
        isinstance(value, str) and value.strip() for value in raw_scopes
    ):
        raise HTTPException(status_code=503, detail="Service scope configuration is invalid")
    return set(raw_scopes)


def _configured_workspace_ids(client: dict[str, Any]) -> frozenset[int]:
    raw_workspace_ids = client.get("workspace_ids", [])
    if not isinstance(raw_workspace_ids, list):
        raise HTTPException(status_code=503, detail="Service workspace allowlist is invalid")

    workspace_ids: set[int] = set()
    for value in raw_workspace_ids:
        # bool is a subclass of int in Python; accepting it here would silently
        # turn a malformed value into workspace 1 or 0.
        if isinstance(value, bool) or not isinstance(value, int) or value <= 0:
            raise HTTPException(status_code=503, detail="Service workspace allowlist is invalid")
        workspace_ids.add(value)

    if not workspace_ids:
        raise HTTPException(status_code=503, detail="Service workspace allowlist is empty")
    return frozenset(workspace_ids)


def issue_service_token(
    credentials: HTTPBasicCredentials | None = Depends(basic_auth),
    grant_type: str = Form(...),
    scope: str = Form(default=""),
) -> dict[str, Any]:
    """Exchange a configured client credential for a short-lived access token."""
    if grant_type != "client_credentials":
        raise HTTPException(status_code=400, detail="grant_type must be client_credentials")
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Client authentication required",
            headers={"WWW-Authenticate": "Basic"},
        )

    client = _load_service_clients().get(credentials.username)
    if not isinstance(client, dict):
        client = {}
    configured_secret = client.get("secret", "")
    if (
        not isinstance(configured_secret, str)
        or len(configured_secret) < 32
        or configured_secret.lower().startswith(("replace-with-", "change-me", "your-"))
        or not secrets.compare_digest(credentials.password, configured_secret)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid client credentials",
            headers={"WWW-Authenticate": "Basic"},
        )

    configured_scopes = _configured_scopes(client)
    requested_scopes = set(scope.split()) if scope.strip() else configured_scopes
    if not requested_scopes or not requested_scopes.issubset(configured_scopes):
        raise HTTPException(status_code=400, detail="Requested scope is not allowed")

    workspace_ids = _configured_workspace_ids(client)

    now = datetime.now(UTC)
    expires_in = get_settings().SERVICE_TOKEN_TTL_SECONDS
    payload = {
        "iss": SERVICE_ISSUER,
        "aud": SERVICE_AUDIENCE,
        "sub": credentials.username,
        "token_use": "service",
        "scope": sorted(requested_scopes),
        "workspace_ids": sorted(workspace_ids),
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
    }
    token = jwt.encode(
        payload,
        _signing_key(),
        algorithm=SERVICE_TOKEN_ALGORITHM,
    )
    return {
        "access_token": token,
        "token_type": "Bearer",
        "expires_in": expires_in,
        "scope": " ".join(sorted(requested_scopes)),
    }


async def get_service_principal(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_auth),
) -> ServicePrincipal:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Service bearer token required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = jwt.decode(
            credentials.credentials,
            _signing_key(),
            algorithms=[SERVICE_TOKEN_ALGORITHM],
            issuer=SERVICE_ISSUER,
            audience=SERVICE_AUDIENCE,
        )
        raw_scopes = payload.get("scope", [])
        raw_workspace_ids = payload.get("workspace_ids", [])
        if (
            not isinstance(raw_scopes, list)
            or not all(isinstance(value, str) and value.strip() for value in raw_scopes)
            or not isinstance(raw_workspace_ids, list)
        ):
            raise ValueError("Invalid service token claims")

        # Validate the signed resource claims again at the API boundary. A
        # malformed token must never be interpreted as a broader workspace grant.
        if any(
            isinstance(value, bool) or not isinstance(value, int) or value <= 0
            for value in raw_workspace_ids
        ):
            raise ValueError("Invalid workspace allowlist claims")
        workspace_ids = frozenset(raw_workspace_ids)
    except (PyJWTError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired service token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if (
        payload.get("token_use") != "service"
        or not isinstance(payload.get("sub"), str)
        or not payload["sub"].strip()
        or not workspace_ids
    ):
        raise HTTPException(status_code=401, detail="Invalid service token")

    return ServicePrincipal(
        client_id=payload["sub"],
        scopes=frozenset(raw_scopes),
        workspace_ids=workspace_ids,
    )


def require_service_scope(required_scope: str):
    async def dependency(
        principal: ServicePrincipal = Depends(get_service_principal),
    ) -> ServicePrincipal:
        if required_scope not in principal.scopes:
            raise HTTPException(status_code=403, detail="Service token lacks the required scope")
        return principal

    return dependency
