FROM python:3.11-slim

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/tmp/huggingface \
    WHISPER_MODEL=tiny \
    WHISPER_THREADS=2

# System dependencies (ffmpeg + ffprobe for audio/video processing)
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .

# Pre-build the lightweight synthetic baseline model and ensure writable runtime dirs
# (compatible with Render, Railway, VPS, and non-root Hugging Face Spaces containers)
RUN mkdir -p /app/data /app/uploads /app/models /tmp/huggingface \
    && python -c "from app.ml.train import train_and_evaluate; train_and_evaluate()" \
    && chmod -R 777 /app/data /app/uploads /app/models /tmp/huggingface

EXPOSE 7860

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
