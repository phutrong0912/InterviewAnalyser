"""
Live AI Interview API routes.

A second, separate interview workflow: the user answers dataset questions live
via microphone; each spoken answer is transcribed in the browser (Web Speech
API) and scored server-side against the dataset's reference answer using
semantic comparison. Sessions are stored in their own table so the existing
video-upload tables/workflow remain untouched.
"""
import logging
import subprocess
from collections import OrderedDict
from typing import Literal, Optional
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.routes.career import owned
from app.services.career import interview_pool, follow_up
from app.routes.auth import CurrentUser, current_user
from app.database.database import DATABASE_DIR, get_db
from app.models.models import LiveInterviewSession
from app.services import live_dataset_service as ds
from app.services import live_eval_service as ev
from app.services.question_bank import active_questions, session_questions
from app.services.speech_service import transcribe_with_whisper
from app.ml import live_bridge

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/live-interviews", tags=["live-interviews"])

# Raw recorded answers (pre-evaluation) live in session.results entries with
# this marker until /finish evaluates them all at once. The frontend never
# sees these — evaluation output replaces them when the session completes.
_RECORD_MARKER = "_recorded"


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class LiveStartRequest(BaseModel):
    cv_id: str | None = Field(None, pattern="^[a-f0-9]{32}$")
    total_questions: int = Field(default=6, ge=1, le=40)
    categories: Optional[list[str]] = None
    difficulty: Optional[Literal["Easy", "Medium", "Hard"]] = None
    answer_seconds: int = Field(default=120, ge=15, le=300)
    language: Literal["en-US", "vi-VN"] = "en-US"
    seed: Optional[int] = None


class LiveStartResponse(BaseModel):
    session_id: int
    total_questions: int
    categories: list
    questions: list
    answer_seconds: int
    language: str


class AnswerRequest(BaseModel):
    question_id: str = Field(min_length=1)
    transcript: str = Field(min_length=0)
    duration_s: float = Field(default=0.0, ge=0)
    pause_count: int = Field(default=0, ge=0)
    pause_seconds_total: float = Field(default=0.0, ge=0)


class AnswerResponse(BaseModel):
    follow_up: dict | None = None
    """Record acknowledgement. Per-answer scores are NOT computed here — all
    evaluation happens once, in /finish, after the last question."""
    recorded: bool = True
    question_id: str
    answered_count: int = 0
    total_questions: int = 0


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=1500)
    language: Literal["en-US", "vi-VN"] = "en-US"


_TTS_VOICES = {
    "en-US": "en-US-AriaNeural",
    "vi-VN": "vi-VN-HoaiMyNeural",
}
_TTS_CACHE: OrderedDict[str, bytes] = OrderedDict()
_TTS_CACHE_MAX = 64


def _transcribe_audio_bytes(content: bytes, language: str) -> dict:
    """Convert uploaded mic audio to 16kHz mono WAV and run local Whisper."""
    raw_tmp = None
    wav_tmp = None
    try:
        with NamedTemporaryFile(suffix=".webm", delete=False) as f:
            f.write(content)
            raw_tmp = Path(f.name)
        wav_tmp = raw_tmp.with_suffix(".wav")
        import shutil
        ffmpeg_exe = shutil.which("ffmpeg")
        if not ffmpeg_exe:
            try:
                import imageio_ffmpeg
                ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
            except Exception:
                ffmpeg_exe = "ffmpeg"
        proc = subprocess.run(
            [ffmpeg_exe, "-y", "-i", str(raw_tmp), "-ac", "1", "-ar", "16000", "-f", "wav", str(wav_tmp)],
            capture_output=True,
            timeout=30,
        )
        target = str(wav_tmp) if proc.returncode == 0 and wav_tmp.exists() and wav_tmp.stat().st_size > 44 else str(raw_tmp)
        res = transcribe_with_whisper(target, language=language)
        words = res.get("words") or []
        pause_count = 0
        pause_seconds = 0.0
        for prev, curr in zip(words, words[1:]):
            gap = (curr.get("start", 0.0) or 0.0) - (prev.get("end", 0.0) or 0.0)
            if gap >= 1.5:
                pause_count += 1
                pause_seconds += gap
        return {
            "text": (res.get("text") or "").strip(),
            "duration": round(float(res.get("duration") or 0.0), 2),
            "pause_count": pause_count,
            "pause_seconds_total": round(pause_seconds, 2),
            "method": res.get("method", "none"),
        }
    finally:
        if raw_tmp:
            raw_tmp.unlink(missing_ok=True)
        if wav_tmp:
            wav_tmp.unlink(missing_ok=True)


# Kept for backwards compatibility with the older per-answer evaluation flow
# (any external client that consumed the per-answer scores via /report). The
# live page no longer calls it.
class ScoredAnswerResponse(BaseModel):
    score: float
    score_10: float
    grade_label: str
    feedback: str
    semantic_similarity: float
    concept_coverage: float
    keywords_hit: list
    keywords_missed: list
    key_points_missing: list
    question_id: str
    ml_predicted_score: Optional[float] = None
    ml_available: bool = False


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@router.get("/cv-dataset/{key}")
def cv_dataset(key: str, user: CurrentUser, language: Literal["en-US", "vi-VN"] = "en-US", db: Session = Depends(get_db)):
    row = owned(db, user, key)
    return {**metadata(interview_pool(row, language)), "source": "cv", "label": row.label}


def metadata(questions):
    return {
        "available": bool(questions),
        "total_questions": len(questions),
        "categories": sorted({q["category"] for q in questions}),
        "filters": [{"category": q["category"], "difficulty": q["difficulty"]} for q in questions],
    }


@router.get("/dataset")
async def get_dataset_info(language: Literal["en-US", "vi-VN"] = "en-US", db: Session = Depends(get_db)):
    """Dataset metadata for the live interview start screen."""
    questions = active_questions(db, language)
    return {
        **metadata(questions),
        "source": "mock_interview_dataset_test.csv" if language == "en-US" and ds.load_dataset() else "built-in",
    }


@router.post("/transcribe", dependencies=[Depends(current_user)])
async def transcribe_live_audio(
    audio: UploadFile = File(...),
    language: Literal["en-US", "vi-VN"] = Form("en-US"),
):
    """Transcribe a recorded microphone answer locally using faster-whisper.
    Used automatically when browser Web Speech API is unavailable or hits network errors."""
    content = await audio.read(16 * 1024 * 1024 + 1)
    if not content or len(content) > 16 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio must be between 1 byte and 16 MB")
    try:
        return await run_in_threadpool(_transcribe_audio_bytes, content, language)
    except Exception as exc:
        logger.warning("Local live transcription failed: %s", exc)
        raise HTTPException(status_code=500, detail="Local speech transcription failed")


def _synthesize_gtts(text: str, language: str) -> bytes:
    from io import BytesIO
    from gtts import gTTS
    lang_code = "vi" if language.startswith("vi") else "en"
    buf = BytesIO()
    gTTS(text=text, lang=lang_code).write_to_fp(buf)
    return buf.getvalue()


@router.post("/tts", dependencies=[Depends(current_user)])
async def synthesize_question_audio(req: TtsRequest):
    """Synthesize natural spoken audio (MP3) for a question so Read Aloud works
    reliably on Linux/Chromium where browser speechSynthesis has no installed voices."""
    clean_text = req.text.strip()
    key = sha256(f"{req.language}:{clean_text}".encode("utf-8")).hexdigest()
    cached = _TTS_CACHE.get(key)
    if cached is not None:
        _TTS_CACHE.move_to_end(key)
        return Response(content=cached, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=3600"})

    audio_bytes = b""
    # 1. Primary: edge-tts Neural voice (bounded timeout so cloud IPs fall back swiftly to gTTS)
    try:
        import asyncio
        import edge_tts
        voice = _TTS_VOICES.get(req.language, "en-US-AriaNeural")

        async def _fetch_edge() -> bytes:
            comm = edge_tts.Communicate(clean_text, voice)
            buf = bytearray()
            async for chunk in comm.stream():
                if chunk["type"] == "audio":
                    buf.extend(chunk["data"])
            return bytes(buf)

        audio_bytes = await asyncio.wait_for(_fetch_edge(), timeout=4.5)
    except Exception as exc:
        logger.warning("edge-tts failed or timed out, falling back to gTTS: %s", exc)

    # 2. Fallback: gTTS (reliable HTTPS MP3 for both English and Vietnamese)
    if not audio_bytes:
        try:
            audio_bytes = await run_in_threadpool(_synthesize_gtts, clean_text, req.language)
        except Exception as exc:
            logger.warning("gTTS fallback failed: %s", exc)

    if not audio_bytes:
        raise HTTPException(status_code=503, detail="Text-to-speech service unavailable")

    _TTS_CACHE[key] = audio_bytes
    if len(_TTS_CACHE) > _TTS_CACHE_MAX:
        _TTS_CACHE.popitem(last=False)
    return Response(content=audio_bytes, media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=3600"})


@router.post("/start", response_model=LiveStartResponse)
async def start_session(req: LiveStartRequest, user: CurrentUser, db: Session = Depends(get_db)):
    """Create a live session and return its dataset-selected questions."""
    categories = {category.casefold() for category in req.categories or []}
    available = (interview_pool(owned(db, user, req.cv_id), req.language)
                 if req.cv_id else active_questions(db, req.language))
    pool = [
        q for q in available
        if (not categories or q["category"].casefold() in categories)
        and (not req.difficulty or q["difficulty"].casefold() == req.difficulty.casefold())
    ]
    if not pool:
        raise HTTPException(status_code=422, detail="No questions match the selected topics and difficulty")
    questions = ds.select_questions(
        pool=pool,
        count=req.total_questions,
        seed=req.seed,
    )
    if not questions:
        raise HTTPException(status_code=503, detail="Interview question dataset not available")

    session = LiveInterviewSession(
        user_id=user.id,
        status="in_progress",
        total_questions=len(questions),
        categories=req.categories,
        question_ids=[q["question_id"] for q in questions],
        question_snapshot={q["question_id"]: q for q in questions if q["source"] != "original"} or None,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    # Questions are returned WITHOUT expected answers — the candidate should
    # hear/read the question, not the grading key. Expected answers come back
    # only in the final report.
    safe_questions = [
        {
            "question_id": q["question_id"],
            "question": q["question"],
            "category": q["category"],
            "difficulty": q["difficulty"],
        }
        for q in questions
    ]
    return LiveStartResponse(
        session_id=session.id,
        total_questions=len(questions),
        categories=sorted({q["category"] for q in questions}),
        questions=safe_questions,
        answer_seconds=req.answer_seconds,
        language=req.language,
    )


@router.post("/{session_id}/answer", response_model=AnswerResponse)
async def submit_answer(session_id: int, req: AnswerRequest, user: CurrentUser, db: Session = Depends(get_db)):
    """Record one answer — NO evaluation happens here.

    All answers are stored raw (transcript + timing + pause meta) and evaluated
    together, once, when the session is finished. This keeps the interview
    flow: answer Q1..Q6 → one complete evaluation → final report.
    """
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status != "in_progress":
        raise HTTPException(status_code=409, detail="Session is not active")

    # Find the question (with expected answer + grade scale) in the dataset.
    all_q = session_questions(session)
    question = all_q.get(req.question_id)
    if not question:
        raise HTTPException(status_code=404, detail="Question not found in dataset")
    if question["question_id"] not in (session.question_ids or []):
        raise HTTPException(status_code=400, detail="Question not part of this session")

    results = list(session.results or [])

    # If the same question is resubmitted (retry after a network hiccup),
    # update in place instead of double-counting it.
    existing_idx = next((i for i, r in enumerate(results) if r.get("question_id") == req.question_id), None)
    record = {
        "_recorded": True,
        "question_id": req.question_id,
        "question": question["question"],
        "category": question["category"],
        "difficulty": question.get("difficulty", ""),
        "candidate_answer": req.transcript,
        "duration_s": req.duration_s,
        "pause_count": req.pause_count,
        "pause_seconds_total": req.pause_seconds_total,
    }
    if existing_idx is not None:
        results[existing_idx] = record
    else:
        results.append(record)

    session.results = results
    session.duration_s = sum(r.get("duration_s", 0) for r in results)

    next_prompt = follow_up(session, req.question_id, req.transcript)
    flag_modified(session, "results")
    db.commit()

    return AnswerResponse(
        follow_up=next_prompt,
        recorded=True,
        question_id=req.question_id,
        answered_count=len(results),
        total_questions=session.total_questions or 0,
    )


_AUDIO_DIR = Path(DATABASE_DIR) / "live-audio"
_MAX_AUDIO_BYTES = 16 * 1024 * 1024


def _audio_path(session: LiveInterviewSession, question_id: str) -> Path:
    key = sha256(question_id.encode()).hexdigest()
    return _AUDIO_DIR / str(session.user_id) / str(session.id) / key


def _audio_type(header: bytes):
    if header.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    if header.startswith(b"OggS"):
        return "audio/ogg"
    if header[4:8] == b"ftyp":
        return "audio/mp4"
    if header.startswith(b"RIFF") and header[8:12] == b"WAVE":
        return "audio/wav"
    return None


@router.put("/{session_id}/audio/{question_id}")
def save_answer_audio(session_id: int, question_id: str, user: CurrentUser, audio: UploadFile = File(...), db: Session = Depends(get_db)):
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session or not any(r.get("question_id") == question_id for r in (session.results or [])):
        raise HTTPException(status_code=404, detail="Recorded answer not found")
    if session.status != "in_progress":
        raise HTTPException(status_code=409, detail="Session is not active")
    content = audio.file.read(_MAX_AUDIO_BYTES + 1)
    if not content or len(content) > _MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Audio must be between 1 byte and 16 MB")
    if _audio_type(content[:12]) is None:
        raise HTTPException(status_code=415, detail="Unsupported audio format")
    target = _audio_path(session, question_id)
    target.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=target.parent, delete=False) as temp:
        temporary = Path(temp.name)
        try:
            temp.write(content)
            temp.close()
            temporary.replace(target)
        finally:
            temporary.unlink(missing_ok=True)
    return {"saved": True}


@router.get("/{session_id}/audio/{question_id}")
def get_answer_audio(session_id: int, question_id: str, user: CurrentUser, db: Session = Depends(get_db)):
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session or not any(r.get("question_id") == question_id for r in (session.results or [])):
        raise HTTPException(status_code=404, detail="Recorded answer not found")
    path = _audio_path(session, question_id)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Audio recording not found")
    with path.open("rb") as recording:
        media_type = _audio_type(recording.read(12))
    return FileResponse(path, media_type=media_type, headers={"X-Content-Type-Options": "nosniff"})


@router.post("/{session_id}/finish")
async def finish_session(session_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Complete the session and compute the final aggregated report."""
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status == "completed":
        return _session_report(session)
    if session.status != "in_progress":
        raise HTTPException(status_code=409, detail="Session is not active")

    all_q = session_questions(session)
    raw = session.results or []
    recorded = [r for r in raw if r.get("_recorded")]

    # One complete evaluation of ALL recorded answers — the only place
    # evaluate_answer runs for a session.
    scored = []
    for r in recorded:
        question = all_q.get(r["question_id"])
        if not question:
            continue
        scored.append({
            **ev.evaluate_answer(
                question=question,
                candidate_answer=r.get("candidate_answer", ""),
                duration_s=r.get("duration_s", 0.0),
                grades=question.get("grades"),
            ),
            "pause_count": r.get("pause_count", 0),
            "pause_seconds_total": r.get("pause_seconds_total", 0.0),
        })

    if not scored:
        raise HTTPException(status_code=409, detail="No answers were recorded for this session")

    report = ev.aggregate_session(
        results=scored,
        sessions_meta={
            "pause_count": sum(r.get("pause_count", 0) for r in scored),
            "pause_seconds_total": sum(r.get("pause_seconds_total", 0.0) for r in scored),
        },
    )

    session.status = "completed"
    session.overall_score = report["overall_score"]
    session.technical_score = report["technical_score"]
    session.communication_score = report["communication_score"]
    session.speech_score = report["speech_score"]
    session.words_per_minute = report["words_per_minute"]
    session.fillers_total = report["fillers_total"]
    session.pauses_total = report["pauses_total"]
    session.pause_seconds_total = report["pause_seconds_total"]
    session.results = report["question_results"]
    session.strengths = report["strengths"]
    session.areas_for_improvement = report["areas_for_improvement"]
    session.overall_feedback = report["overall_feedback"]
    session.transcript = "\n\n".join(
        f"Q{i + 1}: {r['question']}\nA: {r['candidate_answer'] or '(no answer captured)'}"
        for i, r in enumerate(report["question_results"])
    )

    flag_modified(session, "results")
    db.commit()

    return _session_report(session)


@router.get("/{session_id}/report")
async def get_report(session_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Fetch the final live-interview report."""
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status != "completed":
        raise HTTPException(status_code=409, detail="Session is not completed yet")
    return _session_report(session)


@router.post("/{session_id}/abandon")
async def abandon_session(session_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Mark a session as abandoned (user ended early without finishing)."""
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if session.status == "in_progress":
        session.status = "abandoned"
        db.commit()
    return {"id": session.id, "status": session.status}


def _session_report(session: LiveInterviewSession) -> dict:
    """Shape the completed session for the results UI."""
    return {
        "id": session.id,
        "created_at": session.created_at.isoformat() if session.created_at else "",
        "status": session.status,
        "total_questions": session.total_questions,
        "categories": session.categories or [],
        "overall_score": session.overall_score,
        "technical_score": session.technical_score,
        "communication_score": session.communication_score,
        "speech_score": session.speech_score,
        "words_per_minute": session.words_per_minute,
        "fillers_total": session.fillers_total,
        "pauses_total": session.pauses_total,
        "pause_seconds_total": session.pause_seconds_total,
        "duration_s": session.duration_s,
        "strengths": session.strengths or [],
        "areas_for_improvement": session.areas_for_improvement or [],
        "overall_feedback": session.overall_feedback,
        "results": [
            {**result, "audio_url": f"/api/live-interviews/{session.id}/audio/{result['question_id']}"}
            if result.get("question_id") and _audio_path(session, result["question_id"]).is_file() else result
            for result in (session.results or [])
        ],
    }


@router.get("/model-info")
async def get_model_info():
    """What the trained model actually is — honest metadata only.

    NOTE: must be declared before any /{session_id} routes take effect for
    GET; FastAPI matches in declaration order, and this path cannot collide
    with an integer session id, but keeping it early is safer.
    """
    return live_bridge.model_info()


@router.get("")
async def list_sessions(
    user: CurrentUser, db: Session = Depends(get_db),
    skip: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=100),
):
    """List recent completed live sessions for history views."""
    sessions = (
        db.query(LiveInterviewSession)
        .filter(LiveInterviewSession.status == "completed", LiveInterviewSession.user_id == user.id)
        .order_by(LiveInterviewSession.created_at.desc(), LiveInterviewSession.id.desc())
        .offset(skip)
        .limit(limit)
        .all()
    )
    return {
        "sessions": [
            {
                "id": s.id,
                "created_at": s.created_at.isoformat() if s.created_at else "",
                "overall_score": s.overall_score,
                "technical_score": s.technical_score,
                "communication_score": s.communication_score,
                "speech_score": s.speech_score,
                "words_per_minute": s.words_per_minute,
                "fillers_total": s.fillers_total,
                "duration_s": s.duration_s,
                "total_questions": s.total_questions,
                "categories": s.categories or [],
            }
            for s in sessions
        ]
    }


@router.delete("/{session_id}")
async def delete_live_session(session_id: int, user: CurrentUser, db: Session = Depends(get_db)):
    """Delete a live interview session and any saved answer audio files."""
    session = db.query(LiveInterviewSession).filter(LiveInterviewSession.id == session_id, LiveInterviewSession.user_id == user.id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    import shutil
    audio_dir = _AUDIO_DIR / str(user.id) / str(session_id)
    if audio_dir.exists():
        shutil.rmtree(audio_dir, ignore_errors=True)
    db.delete(session)
    db.commit()
    return {"deleted": True, "id": session_id}
