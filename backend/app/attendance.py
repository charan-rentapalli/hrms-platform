import os
import re
from calendar import monthrange
from datetime import date, datetime, timedelta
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


# ---------------- Session maths (shared with payroll) ----------------

def serialize_session(s: models.AttendanceSession) -> dict:
    hours = None
    if s.check_out is not None:
        hours = round(max((s.check_out - s.check_in).total_seconds(), 0) / 3600, 2)
    return {
        "id": s.id,
        "check_in": s.check_in,
        "check_out": s.check_out,
        "work_mode": s.work_mode,
        "hours": hours,
    }


def summarize_day(
    day_sessions: list[models.AttendanceSession], now: datetime
) -> dict:
    """Combine all sessions of one day into worked time, break time and status."""
    sessions = sorted(day_sessions, key=lambda s: s.check_in)
    work_date = sessions[0].work_date
    is_today = work_date == now.date()

    worked_seconds = 0.0
    break_seconds = 0.0
    open_session = None

    for index, s in enumerate(sessions):
        if s.check_out is None:
            open_session = s
            if is_today:
                worked_seconds += max((now - s.check_in).total_seconds(), 0)
        else:
            worked_seconds += max((s.check_out - s.check_in).total_seconds(), 0)

        if index > 0:
            previous = sessions[index - 1]
            if previous.check_out is not None:
                break_seconds += max((s.check_in - previous.check_out).total_seconds(), 0)

    closed_outs = [s.check_out for s in sessions if s.check_out is not None]
    modes = sorted({s.work_mode for s in sessions})

    return {
        "work_date": work_date,
        "first_check_in": sessions[0].check_in,
        "last_check_out": max(closed_outs) if (closed_outs and open_session is None) else None,
        "worked_hours": round(worked_seconds / 3600, 2),
        "break_minutes": int(round(break_seconds / 60)),
        "session_count": len(sessions),
        "work_mode": modes[0] if len(modes) == 1 else "Mixed",
        "working_now": open_session is not None and is_today,
        "missed_checkout": open_session is not None and not is_today,
        "sessions": [serialize_session(s) for s in sessions],
    }


def load_day_summaries(
    db: Session, employee_id: int | None, start: date, end: date, now: datetime
) -> dict[tuple[int, date], dict]:
    """Day summaries keyed by (employee_id, date). employee_id=None loads everyone."""
    query = db.query(models.AttendanceSession).filter(
        models.AttendanceSession.work_date >= start,
        models.AttendanceSession.work_date <= end,
    )
    if employee_id is not None:
        query = query.filter(models.AttendanceSession.employee_id == employee_id)

    grouped: dict[tuple[int, date], list[models.AttendanceSession]] = {}
    for s in query.all():
        grouped.setdefault((s.employee_id, s.work_date), []).append(s)

    return {key: summarize_day(items, now) for key, items in grouped.items()}


def corrected_dates(db: Session, employee_id: int, start: date, end: date) -> set[date]:
    """Days in the range where HR changed this employee's attendance."""
    rows = (
        db.query(models.AttendanceCorrection.work_date)
        .filter(
            models.AttendanceCorrection.employee_id == employee_id,
            models.AttendanceCorrection.work_date >= start,
            models.AttendanceCorrection.work_date <= end,
        )
        .distinct()
        .all()
    )
    return {r[0] for r in rows}


def todays_sessions(db: Session, employee_id: int, today: date):
    return (
        db.query(models.AttendanceSession)
        .filter(
            models.AttendanceSession.employee_id == employee_id,
            models.AttendanceSession.work_date == today,
        )
        .order_by(models.AttendanceSession.check_in)
        .all()
    )


# ---------------- EMPLOYEE ----------------

@router.post("/check-in")
def check_in(
    body: CheckInRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Start work, or resume after a break."""
    employee = get_my_employee(db, current_user)

    if body.work_mode not in WORK_MODES:
        raise HTTPException(status_code=422, detail="Work mode must be Office or WFH")

    now = now_local()
    sessions = todays_sessions(db, employee.id, now.date())
    if any(s.check_out is None for s in sessions):
        raise HTTPException(
            status_code=409, detail="You are already checked in. Check out first."
        )

    db.add(
        models.AttendanceSession(
            employee_id=employee.id,
            work_date=now.date(),
            check_in=now,
            work_mode=body.work_mode,
        )
    )
    db.commit()
    return get_today(db=db, current_user=current_user)


@router.post("/check-out")
def check_out(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """End work, or start a break."""
    employee = get_my_employee(db, current_user)
    now = now_local()

    open_session = next(
        (s for s in todays_sessions(db, employee.id, now.date()) if s.check_out is None),
        None,
    )
    if not open_session:
        raise HTTPException(status_code=409, detail="You are not checked in right now")

    open_session.check_out = now
    db.commit()
    return get_today(db=db, current_user=current_user)


@router.get("/today")
def get_today(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)
    now = now_local()
    sessions = todays_sessions(db, employee.id, now.date())

    if not sessions:
        return {
            "date": now.date(),
            "status": "not_started",
            "worked_hours": 0,
            "break_minutes": 0,
            "session_count": 0,
            "first_check_in": None,
            "sessions": [],
        }

    summary = summarize_day(sessions, now)
    summary["date"] = now.date()
    summary["status"] = "working" if summary["working_now"] else "checked_out"
    return summary


@router.get("/me")
def get_my_attendance(
    month: str | None = Query(default=None, description="YYYY-MM"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)
    start, end = parse_month(month)

    summaries = load_day_summaries(db, employee.id, start, end, now_local())
    days = sorted(summaries.values(), key=lambda d: d["work_date"], reverse=True)

    corrected = corrected_dates(db, employee.id, start, end)
    for d in days:
        d["corrected"] = d["work_date"] in corrected

    return {
        "month": f"{start.year:04d}-{start.month:02d}",
        "summary": {
            "days_present": len(days),
            "wfh_days": sum(1 for d in days if d["work_mode"] == "WFH"),
            "total_hours": round(sum(d["worked_hours"] for d in days), 2),
            "missed_checkouts": sum(1 for d in days if d["missed_checkout"]),
        },
        "days": days,
    }


# ---------------- HR ADMIN ----------------

@router.get("/daily")
def get_daily_attendance(
    day: date | None = Query(default=None, description="YYYY-MM-DD"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    now = now_local()
    day = day or now.date()

    employees = (
        db.query(models.Employee)
        .filter(models.Employee.status == "Active")
        .order_by(models.Employee.employee_id)
        .all()
    )
    summaries = load_day_summaries(db, None, day, day, now)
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
        summary = summaries.get((emp.id, day))
        if summary:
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
                "first_check_in": summary["first_check_in"] if summary else None,
                "last_check_out": summary["last_check_out"] if summary else None,
                "worked_hours": summary["worked_hours"] if summary else None,
                "break_minutes": summary["break_minutes"] if summary else None,
                "session_count": summary["session_count"] if summary else 0,
                "work_mode": summary["work_mode"] if summary else None,
                "working_now": summary["working_now"] if summary else False,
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
    summaries = load_day_summaries(db, None, start, end, now_local())

    by_employee: dict[int, list[dict]] = {}
    for (employee_id, _), summary in summaries.items():
        by_employee.setdefault(employee_id, []).append(summary)

    rows = []
    for emp in employees:
        mine = by_employee.get(emp.id, [])
        rows.append(
            {
                "employee_id": emp.id,
                "employee_code": emp.employee_id,
                "name": f"{emp.first_name} {emp.last_name}",
                "days_present": len(mine),
                "wfh_days": sum(1 for d in mine if d["work_mode"] == "WFH"),
                "total_hours": round(sum(d["worked_hours"] for d in mine), 2),
                "missed_checkouts": sum(1 for d in mine if d["missed_checkout"]),
            }
        )

    return {"month": f"{start.year:04d}-{start.month:02d}", "rows": rows}
