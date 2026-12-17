"""
InterviewIQ - AI-Powered Mock Interview Performance Analyzer
Main FastAPI Application
"""
import os
import logging
import sys
from time import perf_counter
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.database.database import init_db
from app.routes.admin import router as admin_router
from app.routes.career import router as career_router
from app.services.monitoring import record
from app.routes.auth import router as auth_router
from app.routes.interviews import router as interviews_router
from app.routes.dashboard import router as dashboard_router
from app.routes.live_interviews import router as live_interviews_router
from app.routes.coach import router as coach_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan - initialize DB and ML model on startup."""
    logger.info("Starting InterviewIQ backend...")
    init_db()

    # Train ML model if not exists
    try:
        from app.ml.train import train_and_evaluate
        model_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "models", "model.pkl")
        if not os.path.exists(model_path):
            logger.info("No trained model found. Training on synthetic data...")
            train_and_evaluate()
        else:
            logger.info("ML model found.")
    except Exception as e:
        logger.warning(f"ML model initialization: {e}")

    yield
    logger.info("Shutting down InterviewIQ backend...")


app = FastAPI(
    title="InterviewIQ API",
    description="AI-Powered Mock Interview Performance Analyzer",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — allow Vercel frontend (or any configured origin via ALLOWED_ORIGINS env var)
_raw_origins = os.getenv("ALLOWED_ORIGINS", "*").strip()
_allowed_origins = ["*"] if _raw_origins == "*" else [o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=_allowed_origins != ["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    if request.url.path.startswith("/api/cvs"):
        return JSONResponse(status_code=422, content={"detail": "Check the document, version name and text length."})
    if request.url.path.startswith("/api/admin/"):
        return JSONResponse(status_code=422, content={"detail": "Check the fields and try again."})
    if request.url.path.startswith("/api/auth/"):
        return JSONResponse(status_code=422, content={"detail": "Check the account fields and try again"})
    return await request_validation_exception_handler(request, exc)


@app.middleware("http")
async def prevent_private_api_caching(request, call_next):
    started = perf_counter()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
    finally:
        route = request.scope.get("route")
        record(getattr(route, "path", None), status, perf_counter() - started)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


# Routes
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(career_router)
app.include_router(dashboard_router)
app.include_router(interviews_router)
app.include_router(live_interviews_router)
app.include_router(coach_router)


@app.get("/")
async def root():
    return {
        "status": "ok",
        "app": "InterviewIQ API",
        "version": "1.0.0",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.api_route("/api/health", methods=["GET", "HEAD"])
async def health_check():
    from app.services.vision_service import detector_ready
    return {"status": "healthy", "app": "InterviewIQ", "version": "1.0.0",
            "opencv_face_detector": detector_ready()}


@app.get("/api/model/info")
async def model_info():
    from app.ml.predict import get_model_info
    return get_model_info()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
