"""Bulk-create employees from a spreadsheet (CSV). The browser reads the file and sends
the rows here: first as a dry run that only reports problems, then for real."""
import re
from datetime import date, datetime
from uuid import uuid4

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models
from app.attendance import require_admin
from app.database import get_db

router = APIRouter(tags=["Employee import"])

MAX_ROWS = 500
EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Internship"]
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
DATE_FORMATS = ["%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"]


class ImportRow(BaseModel):
    employee_id: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    date_of_birth: str | None = None
    gender: str | None = None
    department: str | None = None
    designation: str | None = None
    joining_date: str | None = None
    employment_type: str | None = None


class ImportRequest(BaseModel):
    rows: list[ImportRow] = Field(max_length=MAX_ROWS)
    dry_run: bool = True


def blank(value: str | None) -> str | None:
    value = (value or "").strip()
    return value or None


def parse_date(value: str, label: str, errors: list[str]) -> date | None:
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            continue
    errors.append(f"{label} “{value}” is not a valid date (use YYYY-MM-DD)")
    return None


def validate_row(
    raw: ImportRow,
    existing_emails: set[str],
    existing_codes: set[str],
    seen_emails: set[str],
    seen_codes: set[str],
    departments: dict[str, str],
) -> tuple[dict | None, list[str]]:
    errors: list[str] = []
    out: dict = {}

    first = blank(raw.first_name)
    last = blank(raw.last_name)
    if not first:
        errors.append("First name is required")
    if not last:
        errors.append("Last name is required")
    for label, value, limit in (("First name", first, 100), ("Last name", last, 100)):
        if value and len(value) > limit:
            errors.append(f"{label} is longer than {limit} characters")
    out["first_name"], out["last_name"] = first, last

    email = (blank(raw.email) or "").lower()
    if not email:
        errors.append("Email is required")
    elif not EMAIL_PATTERN.match(email) or len(email) > 150:
        errors.append(f"Email “{email}” is not valid")
    elif email in existing_emails:
        errors.append(f"Email {email} already belongs to an employee")
    elif email in seen_emails:
        errors.append(f"Email {email} appears more than once in this file")
    out["email"] = email
    if email:
        seen_emails.add(email)

    code = blank(raw.employee_id)
    if code:
        if len(code) > 20:
            errors.append("Employee ID is longer than 20 characters")
        elif code.lower() in existing_codes:
            errors.append(f"Employee ID {code} already exists")
        elif code.lower() in seen_codes:
            errors.append(f"Employee ID {code} appears more than once in this file")
        seen_codes.add(code.lower())
    out["employee_id"] = code

    phone = blank(raw.phone)
    if phone and len(phone) > 20:
        errors.append("Phone is longer than 20 characters")
    out["phone"] = phone

    gender = blank(raw.gender)
    if gender:
        gender = gender.title()
        if len(gender) > 20:
            errors.append("Gender is longer than 20 characters")
    out["gender"] = gender

    designation = blank(raw.designation)
    if designation and len(designation) > 100:
        errors.append("Designation is longer than 100 characters")
    out["designation"] = designation

    dob = blank(raw.date_of_birth)
    out["date_of_birth"] = None
    if dob:
        parsed = parse_date(dob, "Date of birth", errors)
        if parsed and parsed >= date.today():
            errors.append("Date of birth must be in the past")
        out["date_of_birth"] = parsed

    joined = blank(raw.joining_date)
    out["joining_date"] = parse_date(joined, "Joining date", errors) if joined else None

    emp_type = blank(raw.employment_type)
    if emp_type:
        match = next((t for t in EMPLOYMENT_TYPES if t.lower() == emp_type.lower()), None)
        if match is None:
            errors.append(f"Employment type must be one of: {', '.join(EMPLOYMENT_TYPES)}")
        out["employment_type"] = match
    else:
        out["employment_type"] = "Full-time"

    dept = blank(raw.department)
    if dept and len(dept) > 100:
        errors.append("Department is longer than 100 characters")
    out["department"] = dept

    return (None if errors else out), errors


@router.post("/employees/import")
def import_employees(
    body: ImportRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    existing_emails = {e.lower() for (e,) in db.query(models.Employee.email).all()}
    existing_codes = {c.lower() for (c,) in db.query(models.Employee.employee_id).all()}
    departments = {d.name.lower(): d.name for d in db.query(models.Department).all()}

    seen_emails: set[str] = set()
    seen_codes: set[str] = set()
    valid: list[dict] = []
    problems: list[dict] = []

    for index, raw in enumerate(body.rows):
        cleaned, errors = validate_row(
            raw, existing_emails, existing_codes, seen_emails, seen_codes, departments
        )
        if errors:
            # Row 1 of the spreadsheet is the header, so data starts at row 2
            problems.append({"row": index + 2, "message": "; ".join(errors)})
        else:
            valid.append(cleaned)

    new_departments = sorted(
        {
            row["department"]
            for row in valid
            if row["department"] and row["department"].lower() not in departments
        },
        key=str.lower,
    )

    result = {
        "total": len(body.rows),
        "valid": len(valid),
        "errors": problems,
        "new_departments": new_departments,
        "dry_run": body.dry_run,
        "imported": 0,
    }

    if body.dry_run or problems or not valid:
        return result

    try:
        department_ids = {name.lower(): dept_id for name, dept_id in
                          db.query(models.Department.name, models.Department.id).all()}
        for name in new_departments:
            department = models.Department(name=name)
            db.add(department)
            db.flush()
            department_ids[name.lower()] = department.id

        for row in valid:
            dept_name = row.pop("department")
            code = row.pop("employee_id") or f"EMP-{uuid4().hex[:8].upper()}"
            db.add(
                models.Employee(
                    employee_id=code,
                    department_id=department_ids.get(dept_name.lower()) if dept_name else None,
                    status="Active",
                    **row,
                )
            )
        db.commit()
    except IntegrityError:
        db.rollback()
        result["errors"] = [
            {"row": 0, "message": "Someone else added employees at the same time. Please try again."}
        ]
        return result

    result["imported"] = len(valid)
    return result
