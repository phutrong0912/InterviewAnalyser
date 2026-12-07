"""Authentication, cross-site cookie, health check, and user isolation tests."""
import uuid
from fastapi.testclient import TestClient


def _fresh_client(app_client, https: bool = False):
    return TestClient(app_client.app, base_url="https://testserver" if https else "http://testserver")


def test_health_endpoints(app_client):
    assert app_client.get("/").status_code == 200
    assert app_client.get("/api/health").status_code == 200
    assert app_client.head("/api/health").status_code == 200


def test_auth_lifecycle_and_cross_site_cookie(app_client):
    c = _fresh_client(app_client, https=True)
    email = f"alice_{uuid.uuid4().hex[:8]}@example.com"

    # Unauthenticated check
    assert c.get("/api/auth/me").status_code == 401

    # Weak password rejected
    bad = c.post(
        "/api/auth/register",
        json={"name": "Alice", "email": email, "password": "short"},
        headers={"X-InterviewIQ": "1"},
    )
    assert bad.status_code == 422

    # Register from cross-site HTTPS origin (Vercel -> Render)
    reg = c.post(
        "/api/auth/register",
        json={"name": "Alice", "email": email, "password": "Password123!"},
        headers={
            "X-InterviewIQ": "1",
            "Origin": "https://interview-analyser-wine.vercel.app",
        },
    )
    assert reg.status_code == 201
    cookie_header = reg.headers.get("set-cookie", "").lower()
    assert "samesite=none" in cookie_header and "secure" in cookie_header

    # Duplicate registration rejected
    dup = c.post(
        "/api/auth/register",
        json={"name": "Alice", "email": email, "password": "Password123!"},
        headers={"X-InterviewIQ": "1"},
    )
    assert dup.status_code == 409

    # Profile read & update
    me = c.get("/api/auth/me")
    assert me.status_code == 200 and me.json()["name"] == "Alice"

    upd = c.patch(
        "/api/auth/me",
        json={"name": "Alice Engineer"},
        headers={"X-InterviewIQ": "1"},
    )
    assert upd.status_code == 200 and upd.json()["name"] == "Alice Engineer"

    # Logout & re-login
    out = c.post("/api/auth/logout", headers={"X-InterviewIQ": "1"})
    assert out.status_code == 204
    assert c.get("/api/auth/me").status_code == 401

    login = c.post(
        "/api/auth/login",
        json={"email": email, "password": "Password123!"},
        headers={"X-InterviewIQ": "1"},
    )
    assert login.status_code == 200
    assert c.get("/api/auth/me").json()["name"] == "Alice Engineer"


def test_user_data_isolation(app_client):
    """User B must never see, access, or delete User A's live sessions or coach chats."""
    c_a = _fresh_client(app_client)
    c_b = _fresh_client(app_client)

    for client, name in ((c_a, "User A"), (c_b, "User B")):
        res = client.post(
            "/api/auth/register",
            json={"name": name, "email": f"{uuid.uuid4().hex[:8]}@example.com", "password": "Password123!"},
            headers={"X-InterviewIQ": "1"},
        )
        assert res.status_code == 201

    # User A creates a live session & coach session
    live_a = c_a.post(
        "/api/live-interviews/start",
        json={"total_questions": 1, "language": "en-US"},
        headers={"X-InterviewIQ": "1"},
    )
    assert live_a.status_code == 200
    session_id = live_a.json()["session_id"]

    coach_a = c_a.post("/api/coach/sessions", json={}, headers={"X-InterviewIQ": "1"})
    assert coach_a.status_code == 200
    coach_id = coach_a.json()["session_id"]

    # User B cannot access or delete User A's resources
    assert c_b.get(f"/api/live-interviews/{session_id}/report").status_code == 404
    assert c_b.delete(f"/api/live-interviews/{session_id}", headers={"X-InterviewIQ": "1"}).status_code == 404
    assert c_b.get(f"/api/coach/sessions/{coach_id}").status_code == 404
    assert c_b.delete(f"/api/coach/sessions/{coach_id}", headers={"X-InterviewIQ": "1"}).status_code == 404
