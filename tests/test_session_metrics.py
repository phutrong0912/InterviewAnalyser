"""Run with .venv/bin/python -m pytest tests/test_session_metrics.py."""
from tempfile import SpooledTemporaryFile
from unittest import IsolatedAsyncioTestCase

from fastapi import HTTPException, UploadFile
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.models.models import Base, Interview, LiveInterviewSession, User
from app.routes.dashboard import get_dashboard, get_progress
from app.routes.interviews import list_interviews, upload_interview
from app.routes.live_interviews import list_sessions


class SessionMetrics(IsolatedAsyncioTestCase):
    def setUp(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        self.user = User(id=1, name="Test", email="test@example.org", password_hash="unused")
        self.db.add(self.user)

    def add_video(self, score, owner=1, demo=False, status="completed"):
        self.db.add(Interview(user_id=owner, filename="test", original_filename="test",
                              status=status, is_demo=demo, overall_score=score, filler_rate=0))

    async def test_full_account_and_latest_window(self):
        for score in range(1, 16):
            self.add_video(score)
        self.add_video(None)
        self.add_video(0)
        self.add_video(99, owner=2)
        self.add_video(99, demo=True)
        self.add_video(99, status="failed")
        dashboard = await get_dashboard(self.user, self.db)
        self.assertEqual(dashboard["total_interviews"], 17)
        self.assertEqual(dashboard["average_score"], 7.5)
        self.assertEqual(dashboard["average_filler_rate"], 0)
        self.assertEqual(dashboard["latest_score"], 0)
        progress = await get_progress(self.user, self.db, limit=3)
        self.assertEqual([i["overall_score"] for i in progress["interviews"]], [15, None, 0])
        self.assertEqual(progress["summary"]["improvement"], -15)
        history = await list_interviews(self.user, self.db, skip=12, limit=12)
        self.assertEqual(len(history["interviews"]), 7)

    async def test_live_pagination_is_scoped(self):
        for i in range(55):
            self.db.add(LiveInterviewSession(user_id=1, status="completed", overall_score=i))
        self.db.add(LiveInterviewSession(user_id=2, status="completed"))
        self.db.add(LiveInterviewSession(user_id=1, status="abandoned"))
        page = await list_sessions(self.user, self.db, skip=50, limit=50)
        self.assertEqual([i["overall_score"] for i in page["sessions"]], [4, 3, 2, 1, 0])

    async def test_empty_upload(self):
        with SpooledTemporaryFile() as empty, self.assertRaises(HTTPException) as error:
            await upload_interview(user=self.user, db=self.db, file=UploadFile(empty, filename="empty.mp4"))
        self.assertEqual(error.exception.status_code, 400)
        self.assertEqual(self.db.query(Interview).count(), 0)
