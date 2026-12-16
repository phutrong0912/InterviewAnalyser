from io import BytesIO
from zipfile import ZipFile
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from reportlab.pdfgen.canvas import Canvas

from app.database.database import SessionLocal
from app.models.models import CVReport
from test_admin import account

PRIVATE_MARKER = uuid4().hex
CV = " ".join([PRIVATE_MARKER, "Skills:", "Python,", "React.js,", "PostgreSQL,", "FastAPI",
               "Experience:", "3 years", "Projects:", "Education:", "Bachelor of Science"])


@pytest.fixture
def owner(app_client):
    return account(app_client.app)[0]


def create(client):
    res = client.post("/api/cvs", data={"label": "Backend", "text": CV})
    assert res.status_code == 201, res.text
    return res.json()


def test_formats(owner):
    pdf = BytesIO()
    page = Canvas(pdf)
    for i, line in enumerate(CV.splitlines()):
        page.drawString(30, 700 - 20 * i, line)
    page.save()
    doc = BytesIO()
    with ZipFile(doc, "w") as z:
        z.writestr("word/document.xml", f'<w:document xmlns:w="urn:w"><w:p><w:t>{CV}</w:t></w:p></w:document>')
    for name, data in [("resume.pdf", pdf), ("resume.docx", doc)]:
        result = owner.post("/api/cvs", data={"label": name}, files={"file": (name, data.getvalue())})
        assert result.status_code == 201
        assert result.json()["analysis"]["skills"] == ["Python", "React", "PostgreSQL", "FastAPI"]
    assert len(owner.get("/api/cvs").json()) == 2
    for filename, content, status in [("bad.pdf", b"oops", 422), ("bad.docx", b"oops", 422),
                                      ("x.exe", b"abc", 422), ("big.pdf", b"x"*5300000, 413)]:
        assert owner.post("/api/cvs", data={"label": "QA"}, files={"file": (filename, content)}).status_code == status


def test_match_and_privacy(owner):
    other = account(owner.app, True)[0]
    guest = TestClient(owner.app)
    assert guest.get("/api/cvs").status_code == 401
    row = create(owner)
    key = row["id"]
    path = "/api/cvs/" + key
    job = {"description": "Confidential role needs 4 years with Python, Docker and React"}
    assert other.get("/api/cvs").json() == []
    assert other.post(path + "/match", json=job).status_code == 404
    assert other.delete(path).status_code == 404
    assert other.get("/api/live-interviews/cv-dataset/" + key).status_code == 404
    assert other.post("/api/live-interviews/start", json={"cv_id": key}).status_code == 404
    assert owner.post(path + "/match", json={"description": "x"*40}).status_code == 422
    match = owner.post(path + "/match", json=job).json()["match"]
    assert match["matched"] == ["Python", "React"] and match["missing"] == ["Docker"]
    assert match["experience"] == 75 and match["score"] == 68
    with SessionLocal() as db:
        stored = vars(db.get(CVReport, key))
        assert PRIVATE_MARKER not in str(stored) and "Confidential" not in str(stored)
    assert owner.delete(path).status_code == 204
    assert owner.get("/api/cvs").json() == []


@pytest.mark.parametrize("language", ["en-US", "vi-VN"])
def test_cv_live(owner, language):
    key = create(owner)["id"]
    url = "/api/live-interviews"
    info = owner.get(url + "/cv-dataset/" + key).json()
    assert "Python" in info["categories"]
    session = owner.post(url + "/start", json={"cv_id": key, "language": language,
                         "categories": ["Python"], "total_questions": 2}).json()
    assert "expected_answer" not in str(session)
    assert owner.delete("/api/cvs/" + key).status_code == 204
    path = f"{url}/{session['session_id']}"
    for i, q in enumerate(session["questions"]):
        result = owner.post(path + "/answer", json={"question_id": q["question_id"],
                            "transcript": "I used Redis to reduce latency by 10 percent on our server."})
        assert result.status_code == 200
        if not i:
            assert "Redis" in result.json()["follow_up"]["question"]
    report = owner.post(path + "/finish")
    assert report.status_code == 200, report.text
    assert "Redis" in report.json()["results"][1]["question"]


def test_vietnamese_keywords_and_education():
    from app.services.career import review, compare
    cv = review("Kỹ năng: Python, SQL và phân tích dữ liệu. Học vấn: Thạc sĩ. "
                "Kinh nghiệm: 4 năm xây dựng báo cáo và quản lý dữ liệu.")
    job = compare(cv, "Yêu cầu cử nhân, kinh nghiệm 3 năm với SQL, báo cáo và tự động hóa.")
    assert job["shared_terms"] == ["báo cáo"]
    assert job["missing_terms"] == ["tự động hóa"]
    assert job["experience"] == 100
    assert job["degree_match"] is True
