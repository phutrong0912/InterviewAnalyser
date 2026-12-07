# Backend Guidelines (`backend/`)

## Stack & Structure
- **Framework**: FastAPI (`app/main.py`) with lifespan initialization (`init_db()` + fallback synthetic ML model training if `models/model.pkl` is missing).
- **Database**: SQLAlchemy + SQLite (`app/database/database.py` -> `data/interviewiq.db`), models in `app/models/models.py`.
- **Routes**:
  - `app/routes/dashboard.py` — `/api` (dashboard & progress)
  - `app/routes/interviews.py` — `/api/interviews` (upload, analyze, report, transcript, video, PDF, compare)
  - `app/routes/live_interviews.py` — `/api/live-interviews` (live sessions, dataset questions, STT/scoring, model-info)
  - `app/routes/coach.py` — `/api/coach` (AI coach sessions)
- **Services**: `app/services/` (speech/Whisper, vision, NLP, scoring, PDF generation, live evaluation, coach).
- **ML**: `app/ml/` (`answer_features.py`, `live_bridge.py`, `features.py`, `predict.py`, `train.py`).

## Conventions
- **Feature Parity**: Keep answer feature extraction exclusively in `app/ml/answer_features.py` so `training/` and `app/ml/live_bridge.py` stay identical.
- **Database Migrations**: When adding columns to SQLAlchemy models in `app/models/models.py`, also add idempotent `ALTER TABLE` checks in `_migrate()` / `_migrate_coach_sessions()` in `app/database/database.py` so existing `data/interviewiq.db` files upgrade cleanly.
- **Resource Constraints (Render Free Tier)**: Whisper runs with `WHISPER_MODEL=tiny` and `WHISPER_THREADS=2` in production (`render.yaml`). Avoid loading large models or unbounded in-memory buffers during requests.
- **CORS**: Configured via `ALLOWED_ORIGINS` env var in `app/main.py`.
- **Verification**:
  ```bash
  .venv/bin/python -c "import sys; sys.path.insert(0, 'backend'); from app.main import app; print('OK', len(app.routes))"
  ```
