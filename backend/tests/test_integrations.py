from app.core import service_auth


def register_user(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "owner@example.com", "password": "strongpassword123", "full_name": "Test Owner"},
    )
    assert response.status_code == 201, response.text


def login_user(client):
    response = client.post(
        "/api/v1/auth/login",
        data={"username": "owner@example.com", "password": "strongpassword123"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def get_workspace_id(client, headers):
    response = client.get("/api/v1/workspaces", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()[0]["id"]


def test_service_client_can_search_only_its_allowlisted_workspace(client, monkeypatch):
    monkeypatch.setattr(service_auth.get_settings(), "SERVICE_TOKEN_SIGNING_KEY", "aegis-service-token-signing-key-with-32-plus-characters")
    config = {
        "nexus-oms": {
            "secret": "nexus-aegis-test-secret-that-is-long-enough",
            "scopes": ["knowledge:search", "integrations:health"],
            "workspace_ids": [1],
        }
    }
    monkeypatch.setattr(service_auth, "_load_service_clients", lambda: config)

    register_user(client)
    user_headers = login_user(client)
    current_workspace = get_workspace_id(client, user_headers)
    config["nexus-oms"]["workspace_ids"] = [current_workspace]

    upload = client.post(
        f"/api/v1/knowledge/{current_workspace}/documents",
        headers=user_headers,
        files={"file": ("cancellation-policy.txt", "Refunds are allowed only after delivery confirmation.", "text/plain")},
    )
    assert upload.status_code == 201, upload.text

    token_response = client.post(
        "/api/v1/integrations/token",
        auth=("nexus-oms", config["nexus-oms"]["secret"]),
        data={"grant_type": "client_credentials", "scope": "knowledge:search"},
    )
    assert token_response.status_code == 200, token_response.text
    token = token_response.json()["access_token"]
    service_headers = {"Authorization": f"Bearer {token}"}

    # A machine identity must never become a human workspace member by accident.
    user_endpoint = client.get("/api/v1/auth/me", headers=service_headers)
    assert user_endpoint.status_code == 401

    search = client.post(
        "/api/v1/integrations/knowledge/search",
        headers=service_headers,
        json={"workspace_id": current_workspace, "query": "refund delivery", "top_k": 3},
    )
    assert search.status_code == 200, search.text
    body = search.json()
    assert body["insufficient_evidence"] is False
    assert body["citations"]
    assert body["citations"][0]["document_name"] == "cancellation-policy.txt"

    denied = client.post(
        "/api/v1/integrations/knowledge/search",
        headers=service_headers,
        json={"workspace_id": current_workspace + 999, "query": "refund delivery"},
    )
    assert denied.status_code == 403


def test_service_client_cannot_escalate_scopes(client, monkeypatch):
    monkeypatch.setattr(service_auth.get_settings(), "SERVICE_TOKEN_SIGNING_KEY", "aegis-service-token-signing-key-with-32-plus-characters")
    monkeypatch.setattr(
        service_auth,
        "_load_service_clients",
        lambda: {
            "nexus-oms": {
                "secret": "nexus-aegis-test-secret-that-is-long-enough",
                "scopes": ["knowledge:search"],
                "workspace_ids": [1],
            }
        },
    )
    response = client.post(
        "/api/v1/integrations/token",
        auth=("nexus-oms", "nexus-aegis-test-secret-that-is-long-enough"),
        data={"grant_type": "client_credentials", "scope": "knowledge:search approvals:decide"},
    )
    assert response.status_code == 400


def test_service_client_rejects_malformed_workspace_grants(client, monkeypatch):
    monkeypatch.setattr(
        service_auth.get_settings(),
        "SERVICE_TOKEN_SIGNING_KEY",
        "aegis-service-token-signing-key-with-32-plus-characters",
    )
    config = {
        "nexus-oms": {
            "secret": "nexus-aegis-test-secret-that-is-long-enough",
            "scopes": ["knowledge:search"],
            # bool is an int subclass in Python; it must not become workspace ID 1.
            "workspace_ids": [True],
        }
    }
    monkeypatch.setattr(service_auth, "_load_service_clients", lambda: config)

    response = client.post(
        "/api/v1/integrations/token",
        auth=("nexus-oms", config["nexus-oms"]["secret"]),
        data={"grant_type": "client_credentials", "scope": "knowledge:search"},
    )

    assert response.status_code == 503
    assert response.json()["detail"] == "Service workspace allowlist is invalid"


def test_service_client_rejects_non_string_scope_configuration(client, monkeypatch):
    monkeypatch.setattr(
        service_auth.get_settings(),
        "SERVICE_TOKEN_SIGNING_KEY",
        "aegis-service-token-signing-key-with-32-plus-characters",
    )
    config = {
        "nexus-oms": {
            "secret": "nexus-aegis-test-secret-that-is-long-enough",
            "scopes": ["knowledge:search", None],
            "workspace_ids": [1],
        }
    }
    monkeypatch.setattr(service_auth, "_load_service_clients", lambda: config)

    response = client.post(
        "/api/v1/integrations/token",
        auth=("nexus-oms", config["nexus-oms"]["secret"]),
        data={"grant_type": "client_credentials", "scope": "knowledge:search"},
    )

    assert response.status_code == 503
    assert response.json()["detail"] == "Service scope configuration is invalid"
