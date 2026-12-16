"""Shared pytest fixtures using an isolated temporary SQLite database via DATABASE_URL."""
import os
import sys
from tempfile import TemporaryDirectory
from pathlib import Path

import pytest

# Ensure backend/ is importable before app modules load
ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


# Routes bind the database engine at import time, including during test collection.
_test_dir = TemporaryDirectory(prefix="interviewiq-tests-")
_test_root = Path(_test_dir.name)
os.environ["DATABASE_URL"] = f"sqlite:///{_test_root / 'test.db'}"
os.environ["ALLOWED_ORIGINS"] = "https://interview-analyser-wine.vercel.app"


@pytest.fixture(scope="session")
def app_client():
    from app.routes import interviews, live_interviews
    uploads = _test_root / "uploads"
    uploads.mkdir(exist_ok=True)
    interviews.UPLOAD_DIR = str(uploads)
    live_interviews._AUDIO_DIR = _test_root / "live-audio"

    from fastapi.testclient import TestClient
    from app.main import app

    with TestClient(app) as client:
        yield client


def create_authed_client(tmp_client_factory, name: str, email: str, password: str = "TestPass123!"):
    """Helper to register a user on a fresh TestClient so cookie jars stay isolated."""
    res = tmp_client_factory.post(
        "/api/auth/register",
        json={"name": name, "email": email, "password": password},
        headers={"X-InterviewIQ": "1"},
    )
    assert res.status_code == 201, res.text
    return res.json()
