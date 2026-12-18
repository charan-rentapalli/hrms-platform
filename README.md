# HRMS Platform

An HR management system: employees, attendance, leave, payroll, engagement, hiring and a
people directory. React (Vite + TypeScript) frontend, FastAPI backend, PostgreSQL or SQLite.

## Quick start (local, SQLite)

```bash
# backend
cd backend
python -m venv venv && source venv/bin/activate     # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                # then set AUTH_SECRET in .env
uvicorn app.main:app --reload --port 8000

# frontend (second terminal)
cd frontend
npm install
npm run dev                                         # http://localhost:5173
```

Generate a secret with `python -c "import secrets; print(secrets.token_hex(32))"`.

Register an account in the app, then make it the HR admin:

```bash
cd backend && python -m app.create_admin
```

## Keeping your data safe: use PostgreSQL

SQLite stores everything in one file (`backend/hrms.db`) that is **not** in git. If your
Codespace or computer is rebuilt, that file is gone. For real data use a hosted PostgreSQL.

### 1. Create a free database (Neon)

1. Sign up at neon.com and create a project (pick a region close to your users).
2. In the project dashboard click **Connect**, turn **Connection pooling off** to get the
   direct connection string, and copy it. It looks like
   `postgresql://user:password@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require`.

### 2. Give the app the connection string

**Local `.env` file:** set `DATABASE_URL=` to the string above in `backend/.env`.

**GitHub Codespaces (recommended):** store settings as Codespaces secrets so they survive
a rebuild. GitHub → Settings → Codespaces → Secrets → New secret. Add `DATABASE_URL` and
`AUTH_SECRET` and give them access to this repository, then rebuild or restart the Codespace.
The app reads them automatically and no `.env` file is needed.

### 3. Start the app

On first start the app creates all tables in PostgreSQL by itself (using Alembic
migrations), then adds the default leave types. Nothing else to run.

## Backups

Neon's free plan only keeps a short restore window (about 6 hours), so take your own backups:

```bash
cd backend
python -m app.backup            # writes backups/hrms-backup-<date-time>.json
```

Download the file and keep it somewhere private. It contains salaries and password hashes
and is git-ignored. Do this regularly, and always before an upgrade.

Restore into a new, **empty** database (it refuses to touch a database that has data):

```bash
python -m app.restore backups/hrms-backup-20261217-101500.json
```

Backups work across database types (SQLite to PostgreSQL and back).

## Changing the database structure (migrations)

When you add or change a column in `backend/app/models.py`, create a migration so the
PostgreSQL database updates without losing data:

```bash
cd backend
alembic revision --autogenerate -m "describe the change"
# review the new file in backend/alembic/versions/, then restart the app (it applies it)
```

Always take a backup first. Local SQLite creates new tables automatically but does not
change existing ones, so delete `hrms.db` there if you change a column.

## Importing employees from a spreadsheet

Sign in as HR admin, open **Import Employees**, download the template, fill it in and upload
it. Every row is checked first and nothing is saved until you confirm.

## Tests

```bash
cd backend
pip install pytest
pytest
```
