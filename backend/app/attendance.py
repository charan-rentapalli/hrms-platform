import os
import re
from calendar import monthrange
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app import models
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/attendance", tags=["Attendance"])

TZ = ZoneInfo(os.getenv("APP_TIMEZONE", "Asia/Kolkata"))
WORK_MODES = {"Office", "WFH"}


class CheckInRequest(BaseModel):
    work_mode: str = "Office"


def now_local() -> datetime:
    """Current company-local time, stored as a naive datetime."""
    return datetime.now(TZ).replace(tzinfo=None)


def require_admin(current_user: models.User = Depends(get_current_user)):
    if current_user.role.lower() != "admin":
        raise HTTPException(status_code=403, detail="HR Admin access required")
    return current_user


def get_my_employee(db: Session, user: models.User) -> models.Employee:
    employee = (
        db.query(models.Employee).filter(models.Employee.user_id == user.id).first()
    )
    if not employee:
        raise HTTPException(
            status_code=404, detail="No employee record linked to this account"
        )
    return employee


def parse_month(month: str | None) -> tuple[date, date]:
    if month is None:
        today = now_local().date()
        month = f"{today.year:04d}-{today.month:02d}"
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", month):
        raise HTTPException(status_code=422, detail="Month must be in YYYY-MM format")
    year, mon = int(month[:4]), int(month[5:])
    return date(year, mon, 1), date(year, mon, monthrange(year, mon)[1])


def hours_between(record: models.Attendance) -> float | None:
    if record.check_out is None:
        return None
    seconds = (record.check_out - record.check_in).total_seconds()
    return round(max(seconds, 0) / 3600, 2)


def serialize(record: models.Attendance | None):
    if record is None:
        return None
    return {
        "id": record.id,
        "employee_id": record.employee_id,
        "work_date": record.work_date,
        "check_in": record.check_in,
        "check_out": record.check_out,
        "work_mode": record.work_mode,
        "hours_worked": hours_between(record),
    }


def todays_record(db: Session, employee_id: int) -> models.Attendance | None:
    return (
        db.query(models.Attendance)
        .filter(
            models.Attendance.employee_id == employee_id,
            models.Attendance.work_date == now_local().date(),
        )
        .first()
    )


# ---------------- EMPLOYEE ----------------

@router.post("/check-in")
def check_in(
    body: CheckInRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)

    if body.work_mode not in WORK_MODES:
        raise HTTPException(status_code=422, detail="Work mode must be Office or WFH")
    if todays_record(db, employee.id):
        raise HTTPException(status_code=409, detail="You have already checked in today")

    now = now_local()
    record = models.Attendance(
        employee_id=employee.id,
        work_date=now.date(),
        check_in=now,
        work_mode=body.work_mode,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return serialize(record)


@router.post("/check-out")
def check_out(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)
    record = todays_record(db, employee.id)

    if not record:
        raise HTTPException(status_code=409, detail="You have not checked in today")
    if record.check_out is not None:
        raise HTTPException(status_code=409, detail="You have already checked out today")

    record.check_out = now_local()
    db.commit()
    db.refresh(record)
    return serialize(record)


@router.get("/today")
def get_today(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)
    return serialize(todays_record(db, employee.id))


@router.get("/me")
def get_my_attendance(
    month: str | None = Query(default=None, description="YYYY-MM"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)
    start, end = parse_month(month)

    records = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.employee_id == employee.id,
            models.Attendance.work_date >= start,
            models.Attendance.work_date <= end,
        )
        .order_by(models.Attendance.work_date.desc())
        .all()
    )

    today = now_local().date()
    return {
        "month": f"{start.year:04d}-{start.month:02d}",
        "summary": {
            "days_present": len(records),
            "wfh_days": sum(1 for r in records if r.work_mode == "WFH"),
            "total_hours": round(sum(hours_between(r) or 0 for r in records), 2),
            # Days with a check-in but no check-out (today is excluded, still in progress)
            "missed_checkouts": sum(
                1 for r in records if r.check_out is None and r.work_date < today
            ),
        },
        "records": [serialize(r) for r in records],
    }


# ---------------- HR ADMIN ----------------

@router.get("/daily")
def get_daily_attendance(
    day: date | None = Query(default=None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    day = day or now_local().date()

    employees = (
        db.query(models.Employee)
        .filter(models.Employee.status == "Active")
        .order_by(models.Employee.employee_id)
        .all()
    )
    records = {
        r.employee_id: r
        for r in db.query(models.Attendance).filter(models.Attendance.work_date == day)
    }
    on_leave = {
        a.employee_id
        for a in db.query(models.LeaveApplication).filter(
            models.LeaveApplication.status == "Approved",
            models.LeaveApplication.start_date <= day,
            models.LeaveApplication.end_date >= day,
        )
    }

    rows = []
    for emp in employees:
        record = records.get(emp.id)
        if record:
            status = "Present"
        elif emp.id in on_leave:
            status = "On Leave"
        else:
            status = "Absent"
        rows.append(
            {
                "employee_id": emp.id,
                "employee_code": emp.employee_id,
                "name": f"{emp.first_name} {emp.last_name}",
                "status": status,
                "check_in": record.check_in if record else None,
                "check_out": record.check_out if record else None,
                "work_mode": record.work_mode if record else None,
                "hours_worked": hours_between(record) if record else None,
            }
        )

    return {
        "date": day,
        "totals": {
            "present": sum(1 for r in rows if r["status"] == "Present"),
            "on_leave": sum(1 for r in rows if r["status"] == "On Leave"),
            "absent": sum(1 for r in rows if r["status"] == "Absent"),
        },
        "rows": rows,
    }


@router.get("/summary")
def get_monthly_summary(
    month: str | None = Query(default=None, description="YYYY-MM"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    start, end = parse_month(month)

    employees = (
        db.query(models.Employee)
        .filter(models.Employee.status == "Active")
        .order_by(models.Employee.employee_id)
        .all()
    )
    records = (
        db.query(models.Attendance)
        .filter(
            models.Attendance.work_date >= start,
            models.Attendance.work_date <= end,
        )
        .all()
    )

    by_employee: dict[int, list[models.Attendance]] = {}
    for r in records:
        by_employee.setdefault(r.employee_id, []).append(r)

    rows = []
    for emp in employees:
        mine = by_employee.get(emp.id, [])
        rows.append(
            {
                "employee_id": emp.id,
                "employee_code": emp.employee_id,
                "name": f"{emp.first_name} {emp.last_name}",
                "days_present": len(mine),
                "wfh_days": sum(1 for r in mine if r.work_mode == "WFH"),
                "total_hours": round(sum(hours_between(r) or 0 for r in mine), 2),
            }
        )

    return {"month": f"{start.year:04d}-{start.month:02d}", "rows": rows}
