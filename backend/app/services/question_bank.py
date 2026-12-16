"""Merge Live-only edits without changing the CSV, training features or Coach pool."""
from app.models.models import BankQuestion
from app.services.live_practice_questions import questions_for, questions_by_id


def catalog(db, language):
    originals = {q["question_id"]: q for q in questions_for(language)}
    changes = {
        row.key: row for row in db.query(BankQuestion).filter_by(language=language).all()
    }
    for key in dict.fromkeys([*originals, *changes]):
        change = changes.get(key)
        question = (change and change.content) or originals.get(key)
        original = originals.get(key)
        if original and change and change.content and all(
            original[field].strip() == question[field].strip()
            for field in ("question", "expected_answer")
        ):
            # Preserve dataset grading examples across metadata-only edits.
            question = {**original, **question}
        if question:
            yield {
                **question, "question_id": key, "language": language,
                "version": change.version if change else 0,
                "enabled": change.enabled if change else True,
                "source": "custom" if key not in originals else "edited" if change and change.content else "original",
            }


def active_questions(db, language):
    return [q for q in catalog(db, language) if q["enabled"]]


def session_questions(session):
    # A changed prompt has a separate grading key from the read-only dataset.
    return {**questions_by_id(), **(session.question_snapshot or {})}
