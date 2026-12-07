"""Shared pytest fixtures using an isolated temporary SQLite database via DATABASE_URL."""
import os
import sys
from pathlib import Path

import pytest

# Ensure backend/ is importable before app modules load
ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


@pytest.fixture(scope="session")
def app_client(tmp_path_factory):
    db_file = tmp_path_factory.mktemp("interviewiq_test_db") / "test.db"
    os.environ["DATABASE_URL"] = f"sqlite:///{db_file}"
    os.environ["ALLOWED_ORIGINS"] = "https://interview-analyser-wine.vercel.app"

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
