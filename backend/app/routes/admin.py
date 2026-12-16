"""Administrative views deliberately omit private interview and coaching content."""
from datetime import datetime, timedelta
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import func, literal, select, union_all
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError

from app.models.models import BankQuestion, CoachSession, Interview, LiveInterviewSession, LoginSession, User
from app.routes.auth import CurrentUser, Db, profile, valid_password
from app.services.monitoring import snapshot
from app.services.question_bank import catalog


def require_admin(user: CurrentUser):
    if user.role != "admin":
        raise HTTPException(403, "Administrator access required")
    return user


router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])
Language = Literal["en-US", "vi-VN"]
Difficulty = Literal["Easy", "Medium", "Hard"]
PAGE = 20
MAX_ID = 2**63 - 1
VIDEO_FILTER = Interview.is_demo.isnot(True)


def _page(query, offset):
    return {"total": query.count(), "limit": PAGE, "items": query.offset(offset).limit(PAGE).all()}


@router.get("/overview")
def overview(db: Db):
    start = datetime.utcnow().date() - timedelta(days=6)
    days = {str(start + timedelta(days=i)): {"video": 0, "live": 0, "coach": 0} for i in range(7)}
    counts = {}
    for name, model in (("video", Interview), ("live", LiveInterviewSession), ("coach", CoachSession)):
        query = db.query(model)
        if model is Interview:
            query = query.filter(VIDEO_FILTER)
        counts[name] = query.count()
        date = func.date(model.created_at)
        for key, n in query.with_entities(date, func.count()).filter(model.created_at >= start).group_by(date):
            if str(key) in days:
                days[str(key)][name] = n
    statuses = dict(db.query(Interview.status, func.count()).filter(VIDEO_FILTER)
                    .group_by(Interview.status).all())
    return {
        "users": db.query(User).count(), "locked": db.query(User).filter_by(locked=True).count(),
        "counts": counts, "activity": [{"date": date, **values} for date, values in days.items()],
        **{key: statuses.get(key, 0) for key in ("uploaded", "completed", "failed", "processing")},
    }


@router.get("/users")
def users(db: Db, q: str = Query("", max_length=100), offset: int = Query(0, ge=0, le=MAX_ID),
          status: Literal["all", "locked", "active", "admin"] = "all"):
    query = db.query(User)
    if q.strip():
        text = q.strip().lower()
        query = query.filter(func.lower(User.email).contains(text, autoescape=True) |
                             func.lower(User.name).contains(text, autoescape=True))
    if status == "admin":
        query = query.filter_by(role="admin")
    elif status != "all":
        query = query.filter_by(locked=status == "locked")
    page = _page(query.order_by(User.id.desc()), offset)
    page["items"] = [{**profile(u), "locked": u.locked} for u in page["items"]]
    return page


class AccessChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    locked: bool = Field(strict=True)


@router.patch("/users/{user_id}")
def change_access(user_id: Annotated[int, Path(gt=0, le=MAX_ID)], body: AccessChange, db: Db):
    target = db.query(User).filter_by(id=user_id).with_for_update().first()
    if not target:
        raise HTTPException(404, "Account not found")
    if target.role != "user":
        raise HTTPException(409, "Administrator accounts cannot be locked")
    target.locked = body.locked
    if body.locked:
        db.query(LoginSession).filter_by(user_id=user_id).delete()
    db.commit()
    return {"id": target.id, "locked": target.locked}


class RoleChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["admin", "user"]
    current_password: SecretStr = Field(min_length=1, max_length=128)


@router.patch("/users/{user_id}/role")
def change_role(user_id: Annotated[int, Path(gt=0, le=MAX_ID)], body: RoleChange, user: CurrentUser, db: Db):
    if user.id == user_id:
        raise HTTPException(409, "You cannot change your own role")
    if not valid_password(body.current_password.get_secret_value(), user.password_hash):
        raise HTTPException(400, "Your current password is incorrect")
    # Serialize reciprocal role changes on PostgreSQL. SQLite serializes writes.
    db.query(User.id).filter(User.id.in_([user.id, user_id])).order_by(User.id).with_for_update().all()
    actor = User.__table__.alias("actor")
    authorized = select(actor.c.id).where(
        actor.c.id == user.id, actor.c.role == "admin", actor.c.locked.is_(False),
        actor.c.password_hash == user.password_hash,
    ).exists()
    changed = db.query(User).filter(
        User.id == user_id, User.role != body.role, User.locked.is_(False), authorized,
    ).update({User.role: body.role}, synchronize_session=False)
    if not changed:
        raise HTTPException(409, "Account or access changed. Refresh and try again.")
    db.query(LoginSession).filter_by(user_id=user_id).delete()
    db.commit()
    return {"id": user_id, "role": body.role}


@router.get("/sessions")
def sessions(db: Db, kind: Literal["all", "video", "live", "coach"] = "all",
             status: str = Query("", max_length=32), offset: int = Query(0, ge=0, le=MAX_ID),
             user_id: int | None = Query(None, gt=0, le=MAX_ID)):
    def fields(model, label, state):
        return select(model.id.label("id"), model.user_id, model.created_at,
                      literal(label).label("kind"), state.label("status"))

    rows = union_all(fields(Interview, "video", Interview.status).where(VIDEO_FILTER),
                     fields(LiveInterviewSession, "live", LiveInterviewSession.status),
                     fields(CoachSession, "coach", literal("created"))).subquery()
    query = db.query(rows)
    if kind != "all":
        query = query.filter(rows.c.kind == kind)
    if status:
        query = query.filter(rows.c.status == status)
    if user_id:
        query = query.filter(rows.c.user_id == user_id)
    page = _page(query.order_by(rows.c.created_at.desc(), rows.c.kind, rows.c.id.desc()), offset)
    page["items"] = [dict(row._mapping) for row in page["items"]]
    return page


@router.get("/monitoring")
def monitoring():
    return snapshot()


@router.get("/questions")
def questions(db: Db, language: Language = "en-US", q: str = Query("", max_length=100),
              difficulty: Difficulty | None = None, offset: int = Query(0, ge=0, le=MAX_ID)):
    text = q.strip().casefold()
    fields = ("question_id", "language", "question", "category", "expected_answer",
              "difficulty", "enabled", "version", "source")
    matches = [item for item in catalog(db, language)
               if (not difficulty or item["difficulty"] == difficulty)
               and text in (item["question"] + " " + item["category"]).casefold()]
    matches.sort(key=lambda item: item["source"] == "original")
    return {"total": len(matches), "limit": PAGE,
            "items": [{k: item[k] for k in fields} for item in matches[offset:offset + PAGE]]}


class Prompt(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=1500)
    expected_answer: str = Field(min_length=1, max_length=6000)
    category: str = Field(min_length=1, max_length=100)
    difficulty: Difficulty


class QuestionChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    language: Language
    key: str | None = Field(None, min_length=1, max_length=255)
    version: int = Field(0, ge=0)
    enabled: bool = Field(strict=True)
    content: Prompt | None = None
    restore: bool = False


@router.post("/questions")
def save_question(body: QuestionChange, db: Db):
    key = body.key or f"custom-{uuid4().hex}"
    row = db.get(BankQuestion, key)
    original = next((q for q in catalog(db, body.language) if q["question_id"] == key), None)
    if body.key and not original:
        raise HTTPException(404, "Question not found")
    if (row.version if row else 0) != body.version:
        raise HTTPException(409, "This question changed. Refresh the list before editing.")
    if not body.key and (not body.content or not body.enabled):
        raise HTTPException(422, "Provide a question and a reference answer")
    if body.restore and (not original or original["source"] != "edited" or body.content):
        raise HTTPException(422, "Only edited dataset questions can be restored")
    if not body.enabled and not any(q["enabled"] and q["question_id"] != key for q in catalog(db, body.language)):
        raise HTTPException(409, "Keep at least one active question in this language")
    if not row:
        row = BankQuestion(key=key, language=body.language)
        db.add(row)
    row.enabled = body.enabled
    if body.restore:
        row.content = None
    elif body.content:
        row.content = body.content.model_dump()
    try:
        db.commit()
    except (IntegrityError, StaleDataError):
        db.rollback()
        raise HTTPException(409, "Question changed. Refresh and try again.")
    return {"question_id": key, "version": row.version}
