import io
from tests.helpers import login, register, workspace_id


def test_health_and_auth_contract(client):
    assert client.get("/health/live").json() == {"status": "alive"}
    assert client.get("/health/ready").status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401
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
    decision = client.post(f"/api/v1/approvals/{approval_id}/decision", headers=owner, json={"approved": True, "comment": "Reviewed"})
    assert decision.status_code == 200, decision.text
    assert decision.json()["status"] == "approved"
    assert client.post(f"/api/v1/approvals/{approval_id}/decision", headers=owner, json={"approved": True}).status_code == 409
    assert client.get(f"/api/v1/runs/{body['id']}", headers=owner).json()["status"] == "completed"
    events = client.get(f"/api/v1/workspaces/{wid}/audit", headers=owner).json()
    assert {"document.indexed", "run.created", "approval.approved"}.issubset({event["action"] for event in events})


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
