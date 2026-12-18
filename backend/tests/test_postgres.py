import os
import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient
from app.core.database import Base, get_db
from app.main import app


@pytest.mark.skipif(not os.environ.get("TEST_DATABASE_URL"), reason="TEST_DATABASE_URL is not configured")
def test_postgres_supports_complete_workflow():
    engine = create_engine(os.environ["TEST_DATABASE_URL"])
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    try:
        with TestClient(app) as client:
            assert client.get("/health/ready").status_code == 200
            response = client.post("/api/v1/auth/register", json={
                "email": "postgres@example.com", "password": "strongpassword123", "full_name": "Postgres Test"
            })
            assert response.status_code == 201, response.text
            token = client.post("/api/v1/auth/login", data={
                "username": "postgres@example.com", "password": "strongpassword123"
            }).json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}
            wid = client.get("/api/v1/workspaces", headers=headers).json()[0]["id"]
            upload = client.post(f"/api/v1/knowledge/{wid}/documents", headers=headers, files={
                "file": ("policy.txt", b"A refund is available for 30 days after purchase.", "text/plain")
            })
            assert upload.status_code == 201, upload.text
            answer = client.post("/api/v1/runs", headers=headers, json={
                "workspace_id": wid, "query": "What is the refund period?"
            })
            assert answer.status_code == 201, answer.text
            assert "30 days" in answer.json()["answer"]
            assert answer.json()["sources"]
            with engine.connect() as connection:
                assert connection.execute(text("SELECT count(*) FROM document_chunks")).scalar() == 1
    finally:
        app.dependency_overrides.clear()
        Base.metadata.drop_all(engine)
        engine.dispose()
