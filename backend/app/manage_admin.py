"""Assign a role to a verified existing account from the backend shell."""
import argparse

from app.database.database import SessionLocal, init_db
from app.models.models import LoginSession, User


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    parser.add_argument("role", choices=["admin", "user"])
    args = parser.parse_args()
    init_db()
    with SessionLocal() as db:
        user = db.query(User).filter_by(email=args.email.strip().lower()).one_or_none()
        if not user or user.locked:
            parser.error("An existing, unlocked account is required.")
        if user.role == args.role:
            return
        if user.role == "admin" and db.query(User).filter_by(role="admin", locked=False).count() <= 1:
            parser.error("Cannot demote the last active administrator.")
        user.role = args.role
        db.query(LoginSession).filter_by(user_id=user.id).delete()
        db.commit()
        print(f"Account #{user.id} now has role {args.role}. Sign in again.")


if __name__ == "__main__":
    main()
