import os
import uuid

import pytest
from app.ml import live_bridge
from app.services import vision_service as vision
from app.services.live_eval_service import evaluate_answer
from app.services.live_practice_questions import EN_QUESTIONS


def test_detector_and_no_fabricated_metrics(tmp_path, monkeypatch):
    import cv2
    import numpy as np
    assert vision.detector_ready()
    path = str(tmp_path / "blank.avi")
    writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"MJPG"), 5, (128, 96))
    for _ in range(21):
        writer.write(np.zeros((96, 128, 3), dtype=np.uint8))
    writer.release()
    stats = vision.analyze_video_nonverbal(path, 4.2)
    assert stats["analyzed_frames"] == 3 and stats["face_visibility"] == 0
    assert "face_visibility" not in vision.analyze_video_nonverbal("missing.mp4", 1)
    monkeypatch.setattr(vision, "USE_OPENCV", False)
    assert vision.analyze_video_nonverbal(path, 4)["method"] == "unavailable"


def test_live_portable_ridge_is_secondary(monkeypatch, tmp_path):
    monkeypatch.setattr(live_bridge, "MODEL_DIR", str(tmp_path))
    monkeypatch.setattr(live_bridge, "_state", None)
    info = live_bridge.model_info()
    assert info["practice_baseline"] and info["trained_rows"] == 30 and not info["test_metrics"]
    q = EN_QUESTIONS[6]
    answer = q["expected_answer"]
    full = evaluate_answer(q, answer)
    assert full["ml_prediction"]["predicted_score"] > evaluate_answer(q, "I don't know")["ml_prediction"]["predicted_score"]
    assert not evaluate_answer(dict(q, language="vi-VN"), answer)["ml_prediction"]["available"]
    monkeypatch.setattr(live_bridge, "_state", {"available": False})
    assert evaluate_answer(q, answer)["answer_score"] == full["answer_score"]


@pytest.mark.skipif(not os.getenv("IQ_TEST_CLIP"), reason="Opt-in speech video with a visible face")
def test_real_video_api(app_client):
    headers = {"X-InterviewIQ": "1"}
    reg = app_client.post("/api/auth/register", headers=headers, json={
        "email": f"{uuid.uuid4().hex}@example.org", "password": uuid.uuid4().hex, "name": "Video test"})
    assert reg.status_code == 201
    with open(os.environ["IQ_TEST_CLIP"], "rb") as video:
        upload = app_client.post("/api/interviews/upload", headers=headers, files={"file": ("clip.mp4", video, "video/mp4")})
    path = f"/api/interviews/{upload.json()['id']}"
    assert app_client.post(path + "/analyze", headers=headers).status_code == 200
    result = app_client.get(path).json()
    stats = result["nonverbal_detail"]
    assert not result["is_demo"] and result["transcript"]
    assert 0 < stats["frames_with_face"] <= stats["analyzed_frames"] <= 30
    assert result["detailed_scores"]["nonverbal_score"] is not None
    assert app_client.get(path + "/pdf").content.startswith(b"%PDF")
