import os
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["ENVIRONMENT"] = "test"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.core.database import Base, get_db
from app.main import app


@pytest.fixture
def client():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()
    app.dependency_overrides[get_db] = override
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)


def register(client, email="owner@example.com"):
    response = client.post("/api/v1/auth/register", json={"email": email, "password": "strongpassword123", "full_name": "Test Owner"})
    assert response.status_code == 201, response.text
    return response.json()


def login(client, email="owner@example.com"):
    response = client.post("/api/v1/auth/login", data={"username": email, "password": "strongpassword123"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def workspace_id(client, headers):
    response = client.get("/api/v1/workspaces", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()[0]["id"]
