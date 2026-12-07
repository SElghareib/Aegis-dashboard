def register(client, email="owner@example.com"):
    response = client.post("/api/v1/auth/register", json={
        "email": email, "password": "strongpassword123", "full_name": "Test Owner"
    })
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
