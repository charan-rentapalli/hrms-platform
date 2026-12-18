"""Back up the whole database to one JSON file.

    python -m app.backup

Writes backend/backups/hrms-backup-<date-time>.json. The file contains everything,
including salaries and password hashes, so keep it somewhere private. It is git-ignored.
Works with both SQLite and PostgreSQL, and a backup from one can be restored into the other.
"""
import json
import os
import sys
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import select

from app.database import DATABASE_URL, IS_SQLITE, engine
from app.migrate import BACKEND_DIR, Base

BACKUP_DIR = BACKEND_DIR / "backups"
FORMAT_VERSION = 1


def _encode(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def create_backup(out_dir: Path = BACKUP_DIR) -> tuple[Path, dict[str, int]]:
    tables: dict[str, list[dict]] = {}
    with engine.connect() as conn:
        for table in Base.metadata.sorted_tables:
            rows = conn.execute(select(table)).mappings().all()
            tables[table.name] = [{k: _encode(v) for k, v in row.items()} for row in rows]

    payload = {
        "format": FORMAT_VERSION,
        "created_at": datetime.utcnow().isoformat() + "Z",
        "database": "sqlite" if IS_SQLITE else "postgresql",
        "tables": tables,
    }

    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"hrms-backup-{datetime.now():%Y%m%d-%H%M%S}.json"
    path.write_text(json.dumps(payload, indent=1), encoding="utf-8")
    os.chmod(path, 0o600)
    return path, {name: len(rows) for name, rows in tables.items()}


def main() -> None:
    target = DATABASE_URL.split("@")[-1] if "@" in DATABASE_URL else DATABASE_URL
    print(f"Backing up database: {target}")
    path, counts = create_backup()
    total = sum(counts.values())
    print(f"Saved {total} rows from {sum(1 for c in counts.values() if c)} tables to:\n  {path}")
    print(
        "\nThis file contains salaries and password hashes. Download it and keep it private."
        "\nRestore it into an empty database with:  python -m app.restore <file>"
    )


if __name__ == "__main__":
    sys.exit(main())
