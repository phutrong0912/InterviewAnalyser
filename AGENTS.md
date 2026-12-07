# InterviewIQ — Project Guide for AI Agents

InterviewIQ is an AI-powered mock interview performance analyzer with three main capabilities:
1. **Video Upload Analysis**: Upload recorded mock interviews, transcribe with Whisper (`faster-whisper`), analyze speech delivery, content, and non-verbal signals, and generate scored reports + PDF export.
2. **Live AI Interview**: Conduct live microphone/camera or typed Q&A sessions against graded dataset questions, with browser/local STT, TTS, and ML-backed answer scoring.
3. **AI Coach**: Interactive coaching sessions (`/coach`) backed by `backend/app/routes/coach.py`.

## Repository Structure

```text
backend/                 FastAPI app (routes, services, ML bridge, SQLAlchemy models, Dockerfile)
frontend/                React 19 + Vite 8 + Tailwind CSS v4 app (Red Noir dark-first theme)
training/                Reproducible ML pipeline (preprocess, extract_features, train, evaluate)
models/                  Trained model binaries (*.pkl are gitignored; training_report.json tracked)
scripts/                 Static frontend server with /api proxy (scripts/serve_frontend.py)
design-system/interviewiq/
                         UI design tokens and page specs (MASTER.md, pages/)
data/                    Local SQLite DB (interviewiq.db) & datasets (gitignored)
render.yaml              Render deployment blueprint for backend Docker service
```

## Common Commands

Always use the project virtualenv `.venv/bin/python` (do not assume global `python` has dependencies).

```bash
# Backend dev server (port 8000)
.venv/bin/python -m uvicorn app.main:app --app-dir backend --reload --port 8000

# Quick backend import & route sanity check
.venv/bin/python -c "import sys; sys.path.insert(0, 'backend'); from app.main import app; print(len(app.routes))"

# Frontend dev server (port 3001, proxies /api -> http://localhost:8000)
cd frontend && npm run dev

# Frontend lint & production build (must pass after frontend edits)
cd frontend && npm run lint && npm run build

# ML pipeline (run from repo root)
.venv/bin/python -m training.train
.venv/bin/python -m training.evaluate
```

## Key Architectural Invariants

- **ML Feature Parity**: `backend/app/ml/answer_features.py` is the single source of truth for answer feature extraction used by both `training/` and live interview scoring (`backend/app/ml/live_bridge.py`). Never duplicate feature logic elsewhere.
- **API Origin & Proxying**: `frontend/src/api.js` reads `VITE_API_URL` (empty locally to use Vite/static `/api` proxy; set to backend origin on Vercel). Always build API/media/PDF URLs with `apiUrl()` instead of hardcoding `localhost:8000`.
- **Database**: SQLite at `data/interviewiq.db` (`backend/app/database/database.py`). Schema additions use additive migrations in `_migrate()` and `_migrate_coach_sessions()` inside `init_db()`.
- **Design System**: Follow `design-system/interviewiq/MASTER.md` ("Red Noir" dark-first surface; theme preference stored in `localStorage` under `iq-theme-v2`).
- **Deployment**:
  - Frontend deploys to Vercel (`frontend/vercel.json` handles SPA rewrites).
  - Backend deploys to Render (`render.yaml`, `backend/Dockerfile`) with `WHISPER_MODEL=tiny`, `WHISPER_THREADS=2`, and `ALLOWED_ORIGINS`.
