import io
from datetime import UTC, datetime, timedelta

import jwt
from app.core.config import get_settings
from tests.helpers import login, register, workspace_id


def test_health_and_auth_contract(client):
    assert client.get("/health/live").json() == {"status": "alive"}
    assert client.get("/health/ready").status_code == 200
    unauthenticated = client.get("/api/v1/auth/me")
    assert unauthenticated.status_code == 401
    assert unauthenticated.headers["cache-control"] == "no-store"
    assert unauthenticated.headers["x-content-type-options"] == "nosniff"
    assert unauthenticated.headers["x-frame-options"] == "DENY"
    assert client.get("/api/v1/workspaces").status_code == 401


def test_registration_validation_and_duplicate(client):
    assert client.post("/api/v1/auth/register", json={"email": "bad", "password": "short"}).status_code == 422
    register(client)
    assert client.post("/api/v1/auth/register", json={"email": "owner@example.com", "password": "strongpassword123"}).status_code == 409


def test_end_to_end_document_answer_approval_audit(client):
    register(client)
    owner = login(client)
    wid = workspace_id(client, owner)
    upload = client.post(f"/api/v1/knowledge/{wid}/documents", headers=owner,
                         files={"file": ("refund-policy.txt", io.BytesIO(b"Customers may request a refund within 30 days of purchase. Refunds require proof of purchase."), "text/plain")})
    assert upload.status_code == 201, upload.text
    document_id = upload.json()["id"]
    assert upload.json()["status"] == "indexed"

    answer = client.post("/api/v1/runs", headers=owner, json={"workspace_id": wid, "query": "What is the refund window?", "request_action": True})
    assert answer.status_code == 201, answer.text
    body = answer.json()
    assert body["status"] == "waiting_approval"
    assert "30 days" in body["answer"]
    assert body["sources"][0]["document_id"] == document_id
    assert body["sources"][0]["score"] > 0

    approvals = client.get(f"/api/v1/workspaces/{wid}/approvals", headers=owner).json()
    approval_id = approvals[0]["id"]
    export_path = f"/api/v1/approvals/{approval_id}/export"
    assert client.get(export_path, headers=owner).status_code == 409

    decision = client.post(f"/api/v1/approvals/{approval_id}/decision", headers=owner, json={"approved": True, "comment": "Reviewed"})
    assert decision.status_code == 200, decision.text
    assert decision.json()["status"] == "approved"
    assert client.post(f"/api/v1/approvals/{approval_id}/decision", headers=owner, json={"approved": True}).status_code == 409
    assert client.get(f"/api/v1/runs/{body['id']}", headers=owner).json()["status"] == "completed"

    exported = client.get(export_path, headers=owner)
    assert exported.status_code == 200
    assert "30 days" in exported.text
    assert "refund-policy.txt" in exported.text
    assert "Status: approved" in exported.text
    assert 'attachment; filename="aegis-run-' in exported.headers["content-disposition"]
    assert exported.headers["cache-control"] == "no-store"

    events = client.get(f"/api/v1/workspaces/{wid}/audit", headers=owner).json()
    assert {"document.indexed", "run.created", "approval.approved", "approval.exported"}.issubset(
        {event["action"] for event in events}
    )


def test_cross_tenant_access_is_denied(client):
    register(client)
    register(client, "outsider@example.com")
    owner = login(client)
    outsider = login(client, "outsider@example.com")
    wid = workspace_id(client, owner)
    upload = client.post(f"/api/v1/knowledge/{wid}/documents", headers=owner,
                         files={"file": ("policy.txt", io.BytesIO(b"Confidential refund policy."), "text/plain")})
    doc_id = upload.json()["id"]
    assert client.get(f"/api/v1/knowledge/{wid}/documents", headers=outsider).status_code == 403
    assert client.get(f"/api/v1/knowledge/documents/{doc_id}", headers=outsider).status_code == 403
    assert client.delete(f"/api/v1/knowledge/documents/{doc_id}", headers=outsider).status_code == 403
    assert client.post("/api/v1/runs", headers=outsider, json={"workspace_id": wid, "query": "show confidential policy"}).status_code == 403

    requested = client.post(
        "/api/v1/runs",
        headers=owner,
        json={"workspace_id": wid, "query": "What is the refund policy?", "request_action": True},
    )
    approval = client.get(f"/api/v1/workspaces/{wid}/approvals", headers=owner).json()[0]
    assert requested.status_code == 201
    assert client.get(f"/api/v1/approvals/{approval['id']}/export", headers=outsider).status_code == 403


def test_upload_validation(client):
    register(client)
    owner = login(client)
    wid = workspace_id(client, owner)
    assert client.post(f"/api/v1/knowledge/{wid}/documents", headers=owner, files={"file": ("empty.txt", b"", "text/plain")}).status_code == 422
    assert client.post(f"/api/v1/knowledge/{wid}/documents", headers=owner, files={"file": ("bad.pdf", b"%PDF", "application/pdf")}).status_code == 415


def test_no_relevant_answer_is_honest(client):
    register(client)
    owner = login(client)
    wid = workspace_id(client, owner)
    client.post(f"/api/v1/knowledge/{wid}/documents", headers=owner, files={"file": ("policy.txt", b"Refunds require proof of purchase.", "text/plain")})
    response = client.post("/api/v1/runs", headers=owner, json={"workspace_id": wid, "query": "quantum teleportation"})
    assert response.json()["sources"] == []
    assert "could not find" in response.json()["answer"]


def test_upload_rejects_mismatched_filename_and_media_type(client):
    register(client)
    owner = login(client)
    wid = workspace_id(client, owner)

    # A text MIME type must not make an unsupported extension acceptable.
    disguised_binary = client.post(
        f"/api/v1/knowledge/{wid}/documents",
        headers=owner,
        files={"file": ("payload.exe", io.BytesIO(b"not executable but unsupported"), "text/plain")},
    )
    assert disguised_binary.status_code == 415

    # A supported extension must not override an unsupported declared media type.
    disguised_pdf = client.post(
        f"/api/v1/knowledge/{wid}/documents",
        headers=owner,
        files={"file": ("policy.txt", io.BytesIO(b"not a text upload"), "application/pdf")},
    )
    assert disguised_pdf.status_code == 415

    markdown = client.post(
        f"/api/v1/knowledge/{wid}/documents",
        headers=owner,
        files={"file": ("C:\\\\private\\\\policy.md", io.BytesIO(b"# Refund policy"), "text/markdown")},
    )
    assert markdown.status_code == 201, markdown.text
    assert markdown.json()["filename"] == "policy.md"


def test_jwt_rejects_expired_and_non_hs256_tokens(client):
    register(client)
    secret = get_settings().SECRET_KEY
    expired = jwt.encode(
        {"sub": "owner@example.com", "exp": datetime.now(UTC) - timedelta(minutes=1)},
        secret,
        algorithm="HS256",
    )
    wrong_algorithm = jwt.encode(
        {"sub": "owner@example.com", "exp": datetime.now(UTC) + timedelta(minutes=5)},
        secret,
        algorithm="HS512",
    )

    for token in (expired, wrong_algorithm):
        response = client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 401


def test_login_is_throttled_after_five_failed_attempts(client):
    register(client)

    for _ in range(5):
        response = client.post(
            "/api/v1/auth/login",
            data={"username": "owner@example.com", "password": "incorrect-password"},
        )
        assert response.status_code == 401

    blocked = client.post(
        "/api/v1/auth/login",
        data={"username": "owner@example.com", "password": "strongpassword123"},
    )
    assert blocked.status_code == 429
    assert blocked.headers["retry-after"] == "900"
    assert "15 minutes" in blocked.json()["detail"]


def test_successful_login_clears_failed_attempts(client):
    register(client)
    for _ in range(2):
        response = client.post(
            "/api/v1/auth/login",
            data={"username": "owner@example.com", "password": "incorrect-password"},
        )
        assert response.status_code == 401

    successful = client.post(
        "/api/v1/auth/login",
        data={"username": "owner@example.com", "password": "strongpassword123"},
    )
    assert successful.status_code == 200
    assert successful.json()["access_token"]

    # A successful sign-in resets this address/account throttle window.
    for _ in range(4):
        response = client.post(
            "/api/v1/auth/login",
            data={"username": "owner@example.com", "password": "incorrect-password"},
        )
        assert response.status_code == 401
