"""Account authentication and revocable browser sessions."""
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.models.models import LoginSession, User

router = APIRouter(prefix="/api/auth", tags=["auth"])
COOKIE = "iq_session"
LIFETIME = timedelta(days=7)
ITERATIONS = 600_000
Db = Annotated[Session, Depends(get_db)]


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


class Profile(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class Registration(Credentials, Profile):
    pass


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


def password_hash(password: str, salt: str) -> str:
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS)
    return f"{salt}:{digest.hex()}"


def valid_password(password: str, stored: str) -> bool:
    salt = stored.split(":", 1)[0]
    return hmac.compare_digest(password_hash(password, salt), stored)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def require_browser_header(request: Request):
    if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("X-InterviewIQ") != "1":
        raise HTTPException(status_code=403, detail="Invalid request")


def current_user(request: Request, db: Db) -> User:
    require_browser_header(request)
    token = request.cookies.get(COOKIE)
    if token:
        user = (
            db.query(User)
            .join(LoginSession, LoginSession.user_id == User.id)
            .filter(LoginSession.token_hash == token_hash(token), LoginSession.expires_at > datetime.utcnow())
            .first()
        )
        if user and not user.locked:
            return user
    raise HTTPException(status_code=401, detail="Please sign in")


CurrentUser = Annotated[User, Depends(current_user)]


def profile(user: User):
    return {"id": user.id, "name": user.name, "email": user.email, "role": user.role}


def _cookie_options(request: Request) -> dict:
    """Use SameSite=None; Secure automatically for cross-site HTTPS origins (e.g. Vercel -> Render)."""
    origin = (request.headers.get("origin") or "").strip().lower()
    host = (request.headers.get("host") or "").strip().lower()
    is_https_cross_origin = origin.startswith("https://") and host and not origin.endswith(f"://{host}")
    cross_site = os.getenv("AUTH_CROSS_SITE") == "1" or is_https_cross_origin
    return {
        "secure": cross_site or os.getenv("AUTH_SECURE_COOKIE") == "1",
        "samesite": "none" if cross_site else "lax",
        "path": "/api",
    }


def start_session(user: User, db: Session, request: Request, response: Response):
    previous = request.cookies.get(COOKIE)
    if previous:
        db.query(LoginSession).filter(LoginSession.token_hash == token_hash(previous)).delete()
    now = datetime.utcnow()
    db.query(LoginSession).filter(LoginSession.user_id == user.id, LoginSession.expires_at <= now).delete()
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(token_hash=token_hash(token), user_id=user.id, expires_at=now + LIFETIME))
    db.commit()
    response.set_cookie(
        COOKIE, token, httponly=True, max_age=int(LIFETIME.total_seconds()), **_cookie_options(request),
    )
    return profile(user)


@router.post("/register", status_code=201, dependencies=[Depends(require_browser_header)])
def register(body: Registration, request: Request, response: Response, db: Db):
    email, name = body.email.strip().lower(), body.name.strip()
    local, separator, domain = email.partition("@")
    if not name or not local or not separator or "." not in domain or "@" in domain or any(c.isspace() for c in email):
        raise HTTPException(status_code=422, detail="Enter a name and a valid email address")
    if len(body.password) < 8:
        raise HTTPException(status_code=422, detail="Use at least 8 characters for your password")
    user = User(email=email, name=name, password_hash=password_hash(body.password, secrets.token_hex(16)))
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account already uses that email")
    return start_session(user, db, request, response)


@router.post("/login", dependencies=[Depends(require_browser_header)])
def login(body: Credentials, request: Request, response: Response, db: Db):
    user = db.query(User).filter(User.email == body.email.strip().lower()).first()
    stored = user.password_hash if user else "00000000000000000000000000000000:"
    if not valid_password(body.password, stored) or user is None:
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if user.locked:
        raise HTTPException(status_code=403, detail="Account locked. Contact an administrator.")
    return start_session(user, db, request, response)


@router.get("/me")
def get_profile(user: CurrentUser):
    return profile(user)


@router.patch("/me")
def update_profile(body: Profile, user: CurrentUser, db: Db):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Enter a display name")
    user.name = name
    db.commit()
    return profile(user)


@router.post("/password")
def change_password(body: PasswordChange, user: CurrentUser, db: Db, request: Request, response: Response):
    if not valid_password(body.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    user.password_hash = password_hash(body.new_password, secrets.token_hex(16))
    db.query(LoginSession).filter(LoginSession.user_id == user.id).delete()
    return start_session(user, db, request, response)


@router.post("/logout", status_code=204, dependencies=[Depends(require_browser_header)])
def logout(request: Request, response: Response, db: Db):
    token = request.cookies.get(COOKIE)
    if token:
        db.query(LoginSession).filter(LoginSession.token_hash == token_hash(token)).delete()
        db.commit()
    response.delete_cookie(COOKIE, **_cookie_options(request))
