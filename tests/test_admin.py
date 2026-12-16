from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app.database import database
from app.models.models import User, Interview, CoachSession, LiveInterviewSession

HEADERS = {"X-InterviewIQ": "1"}


def account(app, admin=False):
    client = TestClient(app, headers=HEADERS)
    credentials = {"name": "QA", "email": f"{uuid4().hex}@example.org", "password": "Test-only123!"}
    result = client.post("/api/auth/register", json={**credentials, "role": "admin"})
    assert result.status_code == 201
    data = result.json()
    assert data["role"] == "user"
    if admin:
        with database.SessionLocal() as db:
            db.get(User, data["id"]).role = "admin"
            db.commit()
    return client, data["id"], credentials


@pytest.fixture
def actors(app_client):
    return account(app_client.app, True), account(app_client.app)


def test_admin_routes_are_private(actors):
    (admin, _, _), (user, uid, _) = actors
    guest = TestClient(admin.app)
    for path in ("overview", "users", "sessions", "questions", "monitoring"):
        url = "/api/admin/" + path
        assert guest.get(url).status_code == 401
        assert user.get(url).status_code == 403
        response = admin.get(url)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
    assert user.patch(f"/api/admin/users/{uid}", json={"locked": True}).status_code == 403
    assert user.post("/api/admin/questions", json={}).status_code == 403
    assert admin.patch(f"/api/admin/users/{uid}", json={"role": "admin", "locked": False}).status_code == 422
    assert "password_hash" not in admin.get("/api/admin/users").text


def test_revoke_login_and_unlock(actors):
    (admin, aid, _), (user, uid, credentials) = actors
    url = f"/api/admin/users/{uid}"
    assert admin.patch(f"/api/admin/users/{aid}", json={"locked": True}).status_code == 409
    assert admin.patch(url, json={"locked": True}).status_code == 200
    assert user.get("/api/auth/me").status_code == 401
    assert user.post("/api/auth/login", json=credentials).status_code == 403
    assert admin.patch(url, json={"locked": False}).status_code == 200
    assert user.get("/api/auth/me").status_code == 401
    assert user.post("/api/auth/login", json=credentials).status_code == 200
    with database.SessionLocal() as db:
        db.get(User, aid).role = "user"
        db.commit()
    assert admin.get("/api/admin/overview").status_code == 403


def test_sessions_are_metadata_only(actors):
    (admin, _, _), (_, uid, _) = actors
    with database.SessionLocal() as db:
        video = Interview(user_id=uid, filename="PRIVATE", original_filename="PRIVATE", transcript="PRIVATE")
        db.add_all([video, CoachSession(user_id=uid, messages=[{"content": "PRIVATE"}]),
                    LiveInterviewSession(user_id=uid, transcript="PRIVATE")])
        db.commit()
        vid = video.id
    result = admin.get("/api/admin/sessions", params={"user_id": uid})
    assert "PRIVATE" not in result.text
    assert {r["kind"] for r in result.json()["items"]} == {"coach", "video", "live"}
    assert admin.get(f"/api/interviews/{vid}").status_code == 404
    assert admin.get("/api/admin/sessions", params={"user_id": uid, "kind": "video"}).json()["total"] == 1


def test_live_reference_frozen_and_edits_versioned(actors):
    (admin, _, _), (user, _, _) = actors
    url = "/api/admin/questions"
    prompt = {"category": "QA-" + uuid4().hex, "difficulty": "Easy", "question": "Describe caching.",
              "expected_answer": "Caching stores frequently used data for faster access."}
    change = {"language": "en-US", "enabled": True, "content": prompt}
    created = admin.post(url, json=change).json()
    key = created["question_id"]
    start = {"total_questions": 1, "categories": [prompt["category"]]}
    session = user.post("/api/live-interviews/start", json=start).json()
    assert session["questions"][0]["question_id"] == key
    assert "expected_answer" not in session["questions"][0]
    path = "/api/live-interviews/" + str(session["session_id"])
    edit = {**change, "key": key, "version": created["version"], "enabled": False,
            "content": {**prompt, "expected_answer": "Different reference."}}
    assert admin.post(url, json=edit).status_code == 200
    assert admin.post(url, json=edit).status_code == 409
    assert user.post("/api/live-interviews/start", json=start).status_code == 422
    assert user.post(path + "/answer", json={"question_id": key, "transcript": "Caching saves time."}).status_code == 200
    report = user.post(path + "/finish").json()
    assert report["results"][0]["expected_answer"] == prompt["expected_answer"]
    metrics = admin.get("/api/admin/monitoring").json()
    assert any(op["name"] == "Live evaluation" and op["requests"] > 0 for op in metrics["operations"])


def test_existing_schema_survives_two_startups(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'legacy.db'}")
    monkeypatch.setattr(database, "engine", engine)
    with engine.begin() as conn:
        conn.exec_driver_sql("CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR, password_hash VARCHAR, name VARCHAR)")
        conn.exec_driver_sql("INSERT INTO users VALUES (7, 'legacy@example.org', 'unchanged', 'Legacy')")
        conn.exec_driver_sql("CREATE TABLE live_interview_sessions (id INTEGER PRIMARY KEY, user_id INTEGER, transcript TEXT)")
        conn.exec_driver_sql("INSERT INTO live_interview_sessions VALUES (42, 7, 'original')")
    database.init_db()
    database.init_db()
    with engine.connect() as conn:
        assert conn.exec_driver_sql("SELECT id, password_hash, role, locked FROM users").one() == (7, "unchanged", "user", 0)
        assert conn.exec_driver_sql("SELECT id,user_id,transcript,question_snapshot FROM live_interview_sessions").one() == (42, 7, "original", None)
    engine.dispose()


def test_role_change_requires_admin_password_and_revokes_existing_sessions(actors):
    (admin, aid, credentials), (user, uid, user_credentials) = actors
    url = f"/api/admin/users/{uid}/role"
    change = {"role": "admin", "current_password": credentials["password"]}
    assert user.patch(url, json=change).status_code == 403
    assert admin.patch(url, json={**change, "current_password": "incorrect"}).status_code == 400
    assert admin.patch(f"/api/admin/users/{aid}/role", json={**change, "role": "user"}).status_code == 409
    assert user.get("/api/auth/me").json()["role"] == "user"
    for role, status in (("admin", 200), ("user", 403)):
        assert admin.patch(url, json={**change, "role": role}).status_code == 200
        assert user.get("/api/auth/me").status_code == 401
        assert user.post("/api/auth/login", json=user_credentials).json()["role"] == role
        assert user.get("/api/admin/overview").status_code == status


def test_edit_restore_does_not_modify_dataset_or_existing_live_sessions(actors):
    (admin, _, _), (user, _, _) = actors
    url = "/api/admin/questions"
    language = "vi-VN"
    session = user.post("/api/live-interviews/start", json={"language": language, "total_questions": 1}).json()
    key = session["questions"][0]["question_id"]
    def current():
        rows = admin.get(url, params={"language": language}).json()["items"]
        return next(q for q in rows if q["question_id"] == key)
    original = current()
    change = {"key": key, "version": original["version"], "language": language, "enabled": True}
    content = {"category": "QA", "difficulty": "Hard", "question": "Edited?", "expected_answer": "New answer"}
    assert admin.post(url, json={**change, "content": content}).status_code == 200
    assert current()["source"] == "edited"
    path = f"/api/live-interviews/{session['session_id']}"
    assert user.post(path + "/answer", json={"question_id": key, "transcript": "Câu trả lời."}).status_code == 200
    rep = user.post(path + "/finish").json()
    assert rep["results"][0]["expected_answer"] == original["expected_answer"]
    assert admin.post(url, json={**change, "version": current()["version"], "restore": True}).status_code == 200
    assert current()["question"] == original["question"]


def test_admin_overview_matches_filtered_sessions(actors):
    (admin, _, _), (_, uid, _) = actors
    states = ("uploaded", "processing", "failed", "completed")
    with database.SessionLocal() as db:
        for state in states:
            for demo in (True, False):
                db.add(Interview(user_id=uid, filename="test", original_filename="test",
                                 status=state, is_demo=demo))
        db.commit()
    summary = admin.get("/api/admin/overview").json()
    assert len(summary["activity"]) == 7
    for state in states:
        url = f"/api/admin/sessions?kind=video&status={state}"
        assert admin.get(url).json()["total"] == summary[state]
        assert admin.get(f"{url}&user_id={uid}").json()["total"] == 1
    assert admin.get("/api/admin/sessions?kind=video").json()["total"] == summary["counts"]["video"]


def test_admin_rejects_invalid_filters_and_access_changes(actors):
    (admin, _, _), (_, uid, _) = actors
    for path in ["sessions?user_id=0", "sessions?user_id=999999999999999999999",
                 "questions?offset=999999999999999999999", "users?offset=-1"]:
        assert admin.get("/api/admin/" + path).status_code == 422
    assert admin.patch(f"/api/admin/users/{uid}", json={"locked": "yes"}).status_code == 422
    assert admin.patch("/api/admin/users/999999999999999999999", json={"locked": True}).status_code == 422


def test_monitoring_only_counts_server_requests(monkeypatch):
    from app.services import monitoring
    path, name = next(iter(monitoring.OPERATIONS.items()))
    monkeypatch.setattr(monitoring, "_totals", {name: [0, 0, 0.0]})
    for code, duration in [(401, 100), (200, 1), (503, 2)]:
        monitoring.record(path, code, duration)
    monitoring.record("/other", 200, 100)
    assert monitoring.snapshot()["operations"] == [
        {"name": name, "requests": 2, "failures": 1, "mean_seconds": 1.5}
    ]
