import os
from sqlalchemy import create_engine, inspect
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "data")
os.makedirs(DATABASE_DIR, exist_ok=True)


def _resolve_database_url() -> str:
    """Use DATABASE_URL (PostgreSQL on Neon/Supabase/Render) when configured, else local SQLite."""
    raw = (os.getenv("DATABASE_URL") or "").strip()
    if raw:
        # Normalize legacy postgres:// and Supabase SQLAlchemy postgresql+psycopg:// URLs
        # to use the installed psycopg2 driver.
        if raw.startswith("postgres://"):
            return "postgresql+psycopg2://" + raw[len("postgres://"):]
        if raw.startswith("postgresql+psycopg://"):
            return "postgresql+psycopg2://" + raw[len("postgresql+psycopg://"):]
        if raw.startswith("postgresql://"):
            return "postgresql+psycopg2://" + raw[len("postgresql://"):]
        return raw
    return f"sqlite:///{os.path.join(DATABASE_DIR, 'interviewiq.db')}"


DATABASE_URL = _resolve_database_url()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if not IS_SQLITE:
    try:
        import numpy as _np
        from psycopg2.extensions import AsIs, register_adapter

        register_adapter(_np.floating, lambda v: AsIs(float(v)))
        register_adapter(_np.integer, lambda v: AsIs(int(v)))
        register_adapter(_np.bool_, lambda v: AsIs(bool(v)))
    except Exception:
        pass

engine_kwargs = (
    {"connect_args": {"check_same_thread": False}}
    if IS_SQLITE
    else {"pool_pre_ping": True, "pool_recycle": 300}
)

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from app.models.models import Base as ModelBase
    ModelBase.metadata.create_all(bind=engine)
    _migrate()
    _migrate_ownership()


def _table_columns(table_name: str) -> set[str]:
    inspector = inspect(engine)
    if not inspector.has_table(table_name):
        return set()
    return {col["name"] for col in inspector.get_columns(table_name)}


def _migrate():
    """Add columns introduced after the initial schema was created (SQLite & PostgreSQL safe)."""
    for table, additions in {
        "users": {
            "role": "VARCHAR(16) NOT NULL DEFAULT 'user'",
            "locked": "BOOLEAN NOT NULL DEFAULT FALSE",
        },
        "live_interview_sessions": {"question_snapshot": "JSON"},
    }.items():
        existing = _table_columns(table)
        with engine.begin() as conn:
            for column, ddl in additions.items():
                if existing and column not in existing:
                    conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")

    cols = _table_columns("interviews")
    if not cols:
        return
    additions = {
        "interview_type": "VARCHAR(50) DEFAULT 'General'",
        "target_role": "VARCHAR(255)",
        "experience_level": "VARCHAR(50)",
        "job_description": "TEXT",
    }
    with engine.begin() as conn:
        for name, ddl in additions.items():
            if name not in cols:
                conn.exec_driver_sql(f"ALTER TABLE interviews ADD COLUMN {name} {ddl}")


def _migrate_ownership():
    """Ensure user_id ownership columns and indexes exist across SQLite and PostgreSQL."""
    with engine.begin() as conn:
        for table in ("interviews", "live_interview_sessions", "coach_sessions"):
            cols = _table_columns(table)
            if not cols:
                continue
            if "user_id" not in cols:
                conn.exec_driver_sql(f"ALTER TABLE {table} ADD COLUMN user_id INTEGER REFERENCES users(id)")
            conn.exec_driver_sql(f"CREATE INDEX IF NOT EXISTS ix_{table}_user_id ON {table}(user_id)")
