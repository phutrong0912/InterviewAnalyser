FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/tmp/huggingface

# System dependencies (ffmpeg for audio/video extraction)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .

# Ensure writable runtime dirs for SQLite DB, uploads, models, and HF cache (HF Spaces runs non-root)
RUN mkdir -p /app/data /app/uploads /app/models /tmp/huggingface \
    && chmod -R 777 /app/data /app/uploads /app/models /tmp/huggingface

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
