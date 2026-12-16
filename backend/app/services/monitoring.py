"""Bounded process counters. No request payloads, identifiers, or exception text."""
from datetime import datetime, timezone
from importlib.util import find_spec
from pathlib import Path
from threading import Lock
import os
import shutil

from app.ml import live_bridge, predict
from app.services import speech_service

OPERATIONS = {
    "/api/interviews/{interview_id}/analyze": "Video analysis",
    "/api/live-interviews/transcribe": "Live transcription",
    "/api/live-interviews/{session_id}/finish": "Live evaluation",
    "/api/live-interviews/tts": "Question audio",
    "/api/coach/sessions/{session_id}/talk": "Coach replies",
}
_started = datetime.now(timezone.utc)
_lock = Lock()
_totals = {name: [0, 0, 0.0] for name in OPERATIONS.values()}


def record(path, status, elapsed):
    name = OPERATIONS.get(path)
    if not name or 400 <= status < 500:
        return
    with _lock:
        values = _totals[name]
        values[0] += 1
        values[1] += int(status >= 500)
        values[2] += elapsed


def _model_status(directory, names, loaded):
    if loaded:
        return "Loaded"
    if all((Path(directory) / name).is_file() for name in names):
        return "Files present"
    return "Files missing"


def snapshot():
    with _lock:
        operations = [
            {"name": name, "requests": n, "failures": failed,
             "mean_seconds": round(total / n, 3) if n else None}
            for name, (n, failed, total) in _totals.items()
        ]
    live_state = live_bridge._state
    live = _model_status(live_bridge.MODEL_DIR,
                         ["interview_model.pkl", "interview_scaler.pkl", "feature_config.json"],
                         live_state and live_state.get("available"))
    if live_state is not None and not live_state.get("available"):
        live = "Rule-based fallback"
    video = _model_status(predict.MODEL_DIR, ["model.pkl", "scaler.pkl", "feature_names.json"],
                          predict._model is not None)
    whisper = "Loaded" if speech_service._models else (
        "Installed" if find_spec("faster_whisper") or find_spec("whisper") else "Not installed"
    )
    return {
        "since": _started, "operations": operations,
        "engines": [
            {"name": "Whisper", "status": whisper, "detail": "Model setting · " + os.path.basename(os.getenv("WHISPER_MODEL") or "Auto")},
            {"name": "Video scoring", "status": video, "detail": "Video analysis model"},
            {"name": "Live scoring", "status": live, "detail": "Optional ML scoring bridge"},
            {"name": "FFmpeg", "status": "On PATH" if shutil.which("ffmpeg") else "Not on PATH",
             "detail": "System binary only. A bundled binary may also be available."},
        ],
    }
