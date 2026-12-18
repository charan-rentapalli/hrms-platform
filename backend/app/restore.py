"""Restore a backup made by `python -m app.backup` into an EMPTY database.

    python -m app.restore backups/hrms-backup-20261217-101500.json

For safety it refuses to run if the database already contains any data.
"""
import json
import sys
from datetime import date, datetime
from pathlib import Path

from sqlalchemy import Boolean, Date, DateTime, func, select, text

from app.database import IS_SQLITE, engine
from app.migrate import Base, ensure_schema
from app.backup import FORMAT_VERSION


def _decode(column, value):
    if value is None:
        return None
    if isinstance(column.type, DateTime):
        return datetime.fromisoformat(value.replace("Z", ""))
    if isinstance(column.type, Date):
        return date.fromisoformat(value)
    if isinstance(column.type, Boolean):
        return bool(value)
    return value


def restore_backup(path: Path) -> dict[str, int]:
    payload = json.loads(Path(path).read_text(encoding="utf-8"))
    if payload.get("format") != FORMAT_VERSION:
        raise RuntimeError("This backup file is not in a format this version can read")

    ensure_schema()  # creates tables only; default data is not seeded here

    restored: dict[str, int] = {}
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if conn.execute(select(func.count()).select_from(table)).scalar():
                raise RuntimeError(
                    f"The database is not empty (table '{table.name}' has data). "
                    "Restore only into a new, empty database."
                )

        known = set(payload["tables"]) - {t.name for t in Base.metadata.sorted_tables}
        if known:
            print(f"Note: ignoring tables this version does not have: {', '.join(sorted(known))}")

        for table in Base.metadata.sorted_tables:
            rows = payload["tables"].get(table.name, [])
            if not rows:
                continue
            columns = {c.name: c for c in table.columns}
            prepared = [
                {name: _decode(columns[name], value) for name, value in row.items() if name in columns}
                for row in rows
            ]
            conn.execute(table.insert(), prepared)
            restored[table.name] = len(prepared)

        if not IS_SQLITE:
            # Inserted rows carry their own ids, so move each id counter past the highest one
            for table in Base.metadata.sorted_tables:
                if "id" in table.columns and table.name in restored:
                    conn.execute(
                        text(
                            f'SELECT setval(pg_get_serial_sequence(\'"{table.name}"\', \'id\'), '
                            f'(SELECT MAX(id) FROM "{table.name}"))'
                        )
                    )
    return restored


def main() -> None:
    if len(sys.argv) != 2:
        print("Usage: python -m app.restore <backup-file.json>")
        sys.exit(1)
    try:
        restored = restore_backup(Path(sys.argv[1]))
    except RuntimeError as error:
        print(f"Restore stopped: {error}")
        sys.exit(1)
    print(f"Restored {sum(restored.values())} rows into {len(restored)} tables.")
    for name, count in restored.items():
        print(f"  {name}: {count}")


if __name__ == "__main__":
    main()
