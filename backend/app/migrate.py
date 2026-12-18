"""Create or update the database schema.

SQLite (local development): tables are created directly from the models.
PostgreSQL: Alembic migrations are applied, so existing data is never lost when
the models change.
"""
from pathlib import Path

from alembic import command
from alembic.config import Config

from app import models  # noqa: F401  (registers every table on Base.metadata)
from app.database import IS_SQLITE, Base, DATABASE_URL, engine

BACKEND_DIR = Path(__file__).resolve().parents[1]


def alembic_config() -> Config:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", DATABASE_URL.replace("%", "%%"))
    return config


def ensure_schema() -> None:
    if IS_SQLITE:
        Base.metadata.create_all(bind=engine)
    else:
        command.upgrade(alembic_config(), "head")
