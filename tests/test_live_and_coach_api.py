"""End-to-end API tests for Live Interview and AI Coach workflows."""
import uuid
from fastapi.testclient import TestClient


def _authed(app_client):
    c = TestClient(app_client.app)
    res = c.post(
        "/api/auth/register",
        json={"name": "Tester", "email": f"flow_{uuid.uuid4().hex[:8]}@example.com", "password": "Password123!"},
        headers={"X-InterviewIQ": "1"},
    )
    assert res.status_code == 201
    return c


def test_live_interview_full_flow_and_history(app_client):
    c = _authed(app_client)

    for lang in ("en-US", "vi-VN"):
        ds = c.get("/api/live-interviews/dataset", params={"language": lang})
        assert ds.status_code == 200 and ds.json()["total_questions"] > 0

    started = c.post(
        "/api/live-interviews/start",
        json={"total_questions": 1, "language": "en-US"},
        headers={"X-InterviewIQ": "1"},
    )
    assert started.status_code == 200
    payload = started.json()
    sid = payload["session_id"]
    qid = payload["questions"][0]["question_id"]

    ans = c.post(
        f"/api/live-interviews/{sid}/answer",
        json={
            "question_id": qid,
            "transcript": "First, DNS resolves the domain name, then TCP establishes a connection and TLS performs the handshake before encrypted HTTP traffic is exchanged.",
            "duration_s": 18.0,
            "pause_count": 0,
            "pause_seconds_total": 0.0,
        },
        headers={"X-InterviewIQ": "1"},
    )
    assert ans.status_code == 200 and ans.json()["recorded"] is True

    fin = c.post(f"/api/live-interviews/{sid}/finish", headers={"X-InterviewIQ": "1"})
    assert fin.status_code == 200
    rep = fin.json()
    assert rep["overall_score"] is not None and len(rep["results"]) == 1
    assert rep["results"][0]["ml_prediction"]["available"]
    assert c.get(f"/api/live-interviews/{sid}/report").json()["results"] == rep["results"]

    hist = c.get("/api/live-interviews")
    assert hist.status_code == 200
    assert any(s["id"] == sid for s in hist.json()["sessions"])

    deleted = c.delete(f"/api/live-interviews/{sid}", headers={"X-InterviewIQ": "1"})
    assert deleted.status_code == 200 and deleted.json()["deleted"] is True


def test_ai_coach_conversation_flow(app_client):
    c = _authed(app_client)

    created = c.post("/api/coach/sessions", json={}, headers={"X-InterviewIQ": "1"})
    assert created.status_code == 200
    sid = created.json()["session_id"]

    talk = c.post(
        f"/api/coach/sessions/{sid}/talk",
        json={"message": "How do I reduce filler words?", "language": "en-US"},
        headers={"X-InterviewIQ": "1"},
    )
    assert talk.status_code == 200
    assert len(talk.json()["reply"]) > 20

    listed = c.get("/api/coach/sessions")
    assert listed.status_code == 200
    assert any(s["id"] == sid and s["message_count"] >= 2 for s in listed.json()["sessions"])

    removed = c.delete(f"/api/coach/sessions/{sid}", headers={"X-InterviewIQ": "1"})
    assert removed.status_code == 200
