from uuid import uuid4

from fastapi import APIRouter, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.models.models import CVReport
from app.routes.auth import CurrentUser, Db
from app.services import career

router = APIRouter(prefix="/api/cvs", tags=["career"])
MAX_BYTES = 5 * 1024 * 1024


def owned(db, user, key):
    row = db.query(CVReport).filter_by(user_id=user.id, id=key).first()
    if not row:
        raise HTTPException(404, "CV report not found")
    return row


def public(row):
    return dict(id=row.id, label=row.label, created_at=row.created_at, analysis=row.analysis, match=row.match)


@router.get("")
def history(user: CurrentUser, db: Db, offset: int = 0):
    rows = db.query(CVReport).filter_by(user_id=user.id).order_by(CVReport.created_at.desc())
    return [public(row) for row in rows.offset(max(0, min(offset, 10**9))).limit(20)]


@router.post("", status_code=201)
def analyze(user: CurrentUser, db: Db, label: str = Form(max_length=80),
            text: str = Form("", max_length=50000), file: UploadFile | None = None):
    if not label.strip() or bool(file) == bool(text.strip()):
        raise HTTPException(422, "Name the version and provide either text or a file.")
    if file:
        data = file.file.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "Choose a file up to 5 MB.")
        text = career.extract(data, (file.filename or "").split(".")[-1].lower())
    row = CVReport(id=uuid4().hex, user_id=user.id, label=label.strip(), analysis=career.review(text))
    db.add(row)
    db.commit()
    return public(row)


class Job(BaseModel):
    description: str = Field(min_length=20, max_length=20000)


@router.post("/{key}/match")
def match(key: str, job: Job, user: CurrentUser, db: Db):
    row = owned(db, user, key)
    row.match = career.compare(row.analysis, job.description)
    db.commit()
    return public(row)


@router.delete("/{key}", status_code=204)
def remove(key: str, user: CurrentUser, db: Db):
    db.delete(owned(db, user, key))
    db.commit()
