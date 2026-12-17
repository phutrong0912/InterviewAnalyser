# InterviewIQ — AI Mock Interview Performance Analyzer

## CV Studio

Sign in at `/career` and upload a text PDF (up to ten pages) or DOCX up to
5 MiB, or paste 12 words to 50,000 characters. For scanned files, paste the
text. The six equally weighted checks use rules for English and Vietnamese
content. They estimate readability and writing quality without performing OCR,
full grammar correction or recruiter-specific ATS simulation.

Compare a version against a job description. The match score measures the
share of recognized job skills present in the CV. When both texts state years
of experience, the score weights skills at 80% and capped experience coverage
at 20%. Education and additional keyword matches are shown separately.
Use Print / PDF to export and Practice this CV for a Live interview.

Startup creates the `cv_reports` table. A report belongs to its creator and
stores a version label, derived checks, recognized terms and the latest match.
The application does not persist source files or raw CV and JD text.
Deleting a report leaves independent Live sessions and their grading references
intact. CV prompts and follow-ups use templates and recognized terms.
Normal Live speech, audio and scoring settings still apply.

## Admin dashboard

Back up the persistent database and deploy the backend before the frontend.
Startup adds the new tables and columns. Existing accounts default to `user`.
Verify ownership of an existing account independently before granting access.
Run the following from the repository root against the backend's database,
replacing the example address with the verified account.

```bash
PYTHONPATH=backend .venv/bin/python -m app.manage_admin owner@example.com admin
```

In the backend Docker shell at `/app/backend`, use
`python -m app.manage_admin owner@example.com admin`. A local SQLite file
does not affect a remote deployment. Use persistent storage for production.

Sign in again and open `/admin`. Users supports locking regular accounts and
changing another account's role with your admin password. Locking an account
or changing its role revokes its sessions. Interview Sessions lists metadata
only. Question Bank changes apply to new Live interviews and leave the
training dataset intact. AI Monitoring reports per-worker request metrics
that reset on restart. Overview shows activity by UTC date.

## Interview analysis

Analyze mock interviews two ways:

1. **Video Upload** — upload a recorded mock interview; the app transcribes it
   (Whisper), analyzes speech delivery, content, and non-verbal signals, and
   produces a scored report with coaching feedback.
2. **Live AI Interview** — answer dataset questions live through your
   microphone; each spoken answer is transcribed in the browser and scored
   against graded reference answers, ending in a full session report.

Video reports sample up to 30 frames in the first minute with OpenCV. Check
`/api/health` for detector readiness and `nonverbal_detail` for measured frame
counts. Missing video measurements are excluded from the rubric.

English Live reports show a separate ML estimate. The original 750-row
artifacts take precedence when installed. Without them, the app uses the
bundled practice-en-1 Ridge baseline trained on 30 illustrative responses
to ten English questions. Its labels are provisional and it has no validation
metrics. The historical report below does not describe this baseline.
Run `.venv/bin/python -m training.train_live_baseline` to regenerate the JSON
and inspect `/api/live-interviews/model-info` for the active model.
Vietnamese and English final scores continue to use the rubric.

## Project structure

```
backend/          FastAPI app (routes, services, ML bridge, models)
frontend/         React + Vite app (Red Noir dark theme)
training/         Reproducible ML training pipeline
  preprocess.py        videos -> transcripts (resumable, faster-whisper)
  extract_features.py  transcripts + labeled CSV -> processed CSVs
  train.py             train / evaluate / save the model
  evaluate.py          standalone held-out evaluation
models/           Trained artifacts (gitignored; regenerate via training/)
scripts/          Static frontend server with /api proxy
data/             Datasets + processed outputs (gitignored)
```

## Quick start

Prerequisites: Python 3.11+ and Node.js (for building the frontend once).

```bash
# 1. Backend
cd backend
python -m venv ../.venv
../.venv/Scripts/python -m pip install -r requirements.txt   # Windows
../.venv/bin/python -m pip install -r requirements.txt       # macOS/Linux

# 2. Frontend (build once)
cd ../frontend
npm install
npm run build

# 3. Run
cd ..
.venv/Scripts/python -m uvicorn app.main:app --app-dir backend --port 8000
.venv/Scripts/python -m scripts.serve_frontend 3001          # serves dist + /api proxy
```

Open **http://localhost:3001**. API docs at **http://localhost:8000/docs**.

On Windows you can also double-click `START_APP.bat` (and `STOP_APP.bat` to stop).

> The trained model binaries are not committed. On first backend start the
> legacy model self-trains from synthetic data; for the real model run
> `python -m training.train` (needs `data/mock_interview_dataset_test.csv`).

## Accounts

Open InterviewIQ and choose **Create an account**. In **Settings → Account**
you can update your display name, change your password, or sign out.
Uploaded interviews, live sessions, progress and Coach conversations belong
to the signed-in account. Existing SQLite entries without an owner are
preserved on disk and hidden from account views.

The development proxy and `scripts/serve_frontend.py` forward same-origin
`/api` requests, including video and audio playback. For HTTPS deployments,
prefer a same-origin `/api` reverse proxy with `VITE_API_URL` unset and set
`AUTH_SECURE_COOKIE=1` on the backend. If the frontend and API use different
sites, set `VITE_API_URL` to the HTTPS API origin, `ALLOWED_ORIGINS` to the
exact HTTPS frontend origin, and `AUTH_CROSS_SITE=1` on the backend.
Cross-site sessions depend on the browser allowing third-party cookies.

## ML pipeline

**Honesty note:** the 1,514 interview videos in the original dataset ship
**without any labels** (no scores, questions, or metadata). The pipeline
transcribes and featurizes them but never invents scores. The supervised model
trains on the 750 graded answers in the mock-interview dataset
(`data/mock_interview_dataset_test.csv`: 150 questions × 5 quality grades ×
10 categories).

```bash
# Transcribe videos (resumable — rerun anytime; skips done work)
python -m training.preprocess

# Build feature CSVs (labeled training set + video annotation template)
python -m training.extract_features

# Train, evaluate (grouped split by question — no leakage), save artifacts
python -m training.train

# Independent held-out evaluation of the saved model
python -m training.evaluate
```

Latest run (`models/training_report.json`): **Ridge regression, test MAE 2.28,
RMSE 2.94, R² 0.9896** on held-out question groups; per-grade predictions are
monotonic (Very Poor → 15.4 … Very Good → 94.8).

Feature parity is guaranteed by a single feature module
(`backend/app/ml/answer_features.py`) used by both training and the live
interview; the live interview surfaces the trained model's estimate as a
reference-only badge (the rule-based rubric score stays authoritative), and
`GET /api/live-interviews/model-info` exposes the model's provenance.

Videos without scores land in `data/processed/annotation_template.csv`
(`video,question,candidate_answer,score`) — fill real scores and rerun
`training.train` to include them.

## Live Demo

- **Frontend (Vercel):** https://interview-analyser-wine.vercel.app
- **Backend API (Render Docker):** https://interviewanalyser-be.onrender.com (Swagger docs at `/docs`, health at `/api/health`)

## System Architecture

```mermaid
flowchart LR
    U["Candidate Browser<br/>(Mic · Camera · Upload)"] -->|HTTPS| FE["React 19 + Vite 8 + Tailwind v4<br/>(Vercel SPA)"]
    FE -->|REST JSON + Multipart + Cookies| BE["FastAPI Backend<br/>(Render Docker / Local Uvicorn)"]
    BE --> AUTH["Cookie Session Auth<br/>(PBKDF2 · SameSite=None/Lax)"]
    BE --> STT["Speech-to-Text<br/>(faster-whisper local / Web Speech)"]
    BE --> TTS["Neural TTS<br/>(edge-tts + gTTS fallback)"]
    BE --> EVAL["NLP, STAR & ML Scoring<br/>(TF-IDF · Ridge · Rubric)"]
    BE --> PDF["PDF Export<br/>(ReportLab)"]
    BE --> DB[("Database<br/>(PostgreSQL via DATABASE_URL<br/>or local SQLite)")]
```

## Database Schema (ERD)

```mermaid
erDiagram
    users ||--o{ login_sessions : "has"
    users ||--o{ interviews : "owns"
    users ||--o{ live_interview_sessions : "owns"
    users ||--o{ coach_sessions : "owns"
    interviews ||--o{ answer_analyses : "contains"

    users {
        int id PK
        string email UK
        string name
        string password_hash
        datetime created_at
    }
    login_sessions {
        int id PK
        string token_hash UK
        int user_id FK
        datetime expires_at
    }
    interviews {
        int id PK
        int user_id FK
        string title
        string status
        string interview_type
        string target_role
        float overall_score
        float communication_score
        float answer_quality_score
        float fluency_score
        float words_per_minute
        float filler_rate
        text transcript
        datetime created_at
    }
    answer_analyses {
        int id PK
        int interview_id FK
        int question_index
        text question_text
        text answer_text
        float overall_answer_score
        float star_score
    }
    live_interview_sessions {
        int id PK
        int user_id FK
        string status
        int total_questions
        float overall_score
        float technical_score
        float communication_score
        float speech_score
        json results
        datetime created_at
    }
    coach_sessions {
        int id PK
        int user_id FK
        string title
        json messages
        datetime updated_at
    }
```

## Production Deployment

1. **Frontend (Vercel):**
   - Set **Root Directory** = `frontend` (`frontend/vercel.json` handles SPA rewrites).
   - Set `VITE_API_URL=https://interviewanalyser-be.onrender.com` for the current deployment. Use the corresponding HTTPS API origin for other environments. Vite embeds this at build time. Leave it empty locally to use the development proxy.
   - Deploy the backend with Live pagination first. Then deploy the frontend. Vercel serves the SPA routes in `frontend/vercel.json` and does not proxy `/api`. Add a rewrite when adding a new page.
   - Check that a signed-out visit to `/history` opens the sign-in page and that `/api/auth/me` on Render returns HTTP 401 with JSON. A missing JavaScript asset on Vercel should return HTTP 404.
2. **Backend (Render Docker / Railway / Hugging Face Spaces):**
   - Uses `backend/Dockerfile` (`render.yaml` blueprint included).
   - Recommended environment variables:
     - `WHISPER_MODEL=tiny` and `WHISPER_THREADS=2` (fits 512 MB RAM plans)
     - `ALLOWED_ORIGINS=https://interview-analyser-wine.vercel.app`
     - `AUTH_CROSS_SITE=1` (also auto-enabled for HTTPS cross-origin requests)
     - `DATABASE_URL=postgresql://...` *(optional — connect a free Neon or Supabase PostgreSQL database so accounts and interview history persist across redeploys; defaults to local SQLite `data/interviewiq.db` when unset)*

## Automated Testing & CI

GitHub Actions (`.github/workflows/ci.yml`) runs backend tests and frontend lint/build on every push and pull request to `main`.

```bash
# Backend unit & integration tests (isolated temporary DB)
.venv/bin/python -m pytest -v

# Frontend lint & production build
cd frontend && npm run lint && npm run build
```

## Empirical Scoring Benchmark (Production Whisper)

Verified on real spoken interview recordings (same Software Engineer JD, `faster-whisper` `tiny` on Render):

| Metric | High Quality (STAR + Metrics + 0 Fillers) | Low Quality (Vague + 11 Fillers + 3s Pauses) |
|---|---|---|
| Overall Score | **84 / 100** (Strong) | **61 / 100** (Needs Improvement) |
| Communication / Clarity / Fluency | `92` / `95` / `93` | `67` / `61` / `62` |
| Vocabulary | `99` | `39` |
| Speaking Pace | `95` (`141 WPM`) | `70` (`100 WPM`) |
| STAR Score | `75` (Q1) / `50` (Q2) | `0` |

## Notes

- Camera/mic for the Live Interview work in real Chrome on
  `http://localhost:3001` or HTTPS origins; when browser Web Speech hits
  network restrictions on Linux/Chromium, Live Interview automatically falls
  back to local `faster-whisper` transcription.
- The local SQLite DB (`data/interviewiq.db`) and uploaded videos are
  machine-local and gitignored.
