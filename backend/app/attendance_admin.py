"""HR tools to correct attendance: fix missed check-outs, add or edit sessions,
remove wrong ones. Every change needs a reason and is kept in an audit trail."""
import json
from datetime import date, datetime, time

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import models
from app.attendance import (
    WORK_MODES,
    corrected_dates,
    load_day_summaries,
    now_local,
    parse_month,
    require_admin,
)
from app.database import get_db

router = APIRouter(prefix="/attendance/admin", tags=["Attendance corrections"])


class SessionCreate(BaseModel):
    employee_id: int
    work_date: date
    check_in: time
    check_out: time
    work_mode: str = "Office"
    reason: str = Field(min_length=1, max_length=300)


class SessionUpdate(BaseModel):
    check_in: time
    check_out: time | None = None
    work_mode: str = "Office"
    reason: str = Field(min_length=1, max_length=300)


def month_label(day: date) -> str:
    return f"{day.year:04d}-{day.month:02d}"


def clean_reason(reason: str) -> str:
    reason = reason.strip()
    if len(reason) < 3:
        raise HTTPException(status_code=422, detail="Please give a reason for the correction")
    return reason


def snapshot(s: models.AttendanceSession | None) -> str | None:
    if s is None:
        return None
    return json.dumps(
        {
            "check_in": s.check_in.strftime("%H:%M"),
            "check_out": s.check_out.strftime("%H:%M") if s.check_out else None,
            "work_mode": s.work_mode,
        }
    )


def ensure_month_open(db: Session, employee_id: int, work_date: date):
    """Payslips that are already finalized must not change silently."""
    finalized = (
        db.query(models.Payslip)
        .filter(
            models.Payslip.employee_id == employee_id,
            models.Payslip.month == month_label(work_date),
            models.Payslip.status == "Finalized",
        )
        .first()
    )
    if finalized:
        raise HTTPException(
            status_code=409,
            detail=(
                f"Payroll for {month_label(work_date)} is finalized. "
                "Reopen that month in Payroll before correcting attendance."
            ),
        )


def validate_times(
    db: Session,
    employee_id: int,
    work_date: date,
    check_in: time,
    check_out: time | None,
    work_mode: str,
    exclude_id: int | None,
) -> tuple[datetime, datetime | None]:
    now = now_local()
    if work_mode not in WORK_MODES:
        raise HTTPException(status_code=422, detail="Work mode must be Office or WFH")

    start = datetime.combine(work_date, check_in)
    end = datetime.combine(work_date, check_out) if check_out is not None else None

    if end is None and work_date != now.date():
        raise HTTPException(
            status_code=422, detail="A check-out time is required for days before today"
        )
    if end is not None and end <= start:
        raise HTTPException(status_code=422, detail="Check-out must be after check-in")
    if start > now or (end is not None and end > now):
        raise HTTPException(status_code=422, detail="Times cannot be in the future")

    others = (
        db.query(models.AttendanceSession)
        .filter(
            models.AttendanceSession.employee_id == employee_id,
            models.AttendanceSession.work_date == work_date,
        )
        .all()
    )
    new_end = end or now
    for other in others:
        if exclude_id is not None and other.id == exclude_id:
            continue
        if other.check_out is None and end is None:
            raise HTTPException(status_code=409, detail="There is already an open session on this day")
        # A session still open on a past day has an unknown end: treat it as a point in time
        other_end = other.check_out or (now if work_date == now.date() else other.check_in)
        if start < other_end and other.check_in < new_end:
            raise HTTPException(
                status_code=409,
                detail=(
                    "These times overlap another session on the same day "
                    f"({other.check_in:%H:%M} to {other_end:%H:%M})"
                ),
            )
    return start, end


def log_correction(
    db: Session,
    admin: models.User,
    employee_id: int,
    work_date: date,
    session_id: int | None,
    action: str,
    before: str | None,
    after: str | None,
    reason: str,
):
    db.add(
        models.AttendanceCorrection(
            employee_id=employee_id,
            work_date=work_date,
            session_id=session_id,
            action=action,
            before_data=before,
            after_data=after,
            reason=reason,
            corrected_by=admin.id,
            created_at=datetime.utcnow(),
        )
    )


def get_employee_or_404(db: Session, employee_id: int) -> models.Employee:
    employee = db.query(models.Employee).filter(models.Employee.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")
    return employee


def get_session_or_404(db: Session, session_id: int) -> models.AttendanceSession:
    session = (
        db.query(models.AttendanceSession)
        .filter(models.AttendanceSession.id == session_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


# ---------------- Views ----------------

@router.get("/missed")
def missed_checkouts(
    month: str | None = Query(default=None, description="YYYY-MM"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Days where someone checked in but never checked out."""
    start, end = parse_month(month)
    summaries = load_day_summaries(db, None, start, end, now_local())
    employees = {e.id: e for e in db.query(models.Employee).all()}

    rows = []
    for (employee_id, day), summary in summaries.items():
        if not summary["missed_checkout"]:
            continue
        emp = employees.get(employee_id)
        rows.append(
            {
                "employee_id": employee_id,
                "employee_code": emp.employee_id if emp else None,
                "name": f"{emp.first_name} {emp.last_name}" if emp else "Unknown",
                "work_date": day,
                "first_check_in": summary["first_check_in"],
                "worked_hours": summary["worked_hours"],
                "session_count": summary["session_count"],
            }
        )
    rows.sort(key=lambda r: (r["work_date"], r["name"]), reverse=True)
    return {"month": month_label(start), "rows": rows}


@router.get("/employee/{employee_id}")
def employee_month(
    employee_id: int,
    month: str | None = Query(default=None, description="YYYY-MM"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = get_employee_or_404(db, employee_id)
    start, end = parse_month(month)

    summaries = load_day_summaries(db, employee_id, start, end, now_local())
    days = sorted(summaries.values(), key=lambda d: d["work_date"], reverse=True)
    corrected = corrected_dates(db, employee_id, start, end)
    for d in days:
        d["corrected"] = d["work_date"] in corrected

    finalized = (
        db.query(models.Payslip)
        .filter(
            models.Payslip.employee_id == employee_id,
            models.Payslip.month == month_label(start),
            models.Payslip.status == "Finalized",
        )
        .first()
        is not None
    )

    return {
        "employee": {
            "id": employee.id,
            "employee_code": employee.employee_id,
            "name": f"{employee.first_name} {employee.last_name}",
        },
        "month": month_label(start),
        "payroll_finalized": finalized,
        "days": days,
    }


@router.get("/corrections")
def list_corrections(
    employee_id: int | None = Query(default=None),
    month: str | None = Query(default=None, description="YYYY-MM"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    start, end = parse_month(month)
    query = db.query(models.AttendanceCorrection).filter(
        models.AttendanceCorrection.work_date >= start,
        models.AttendanceCorrection.work_date <= end,
    )
    if employee_id is not None:
        query = query.filter(models.AttendanceCorrection.employee_id == employee_id)
    rows = query.order_by(models.AttendanceCorrection.id.desc()).limit(200).all()

    user_ids = {r.corrected_by for r in rows}
    users = (
        {u.id: u.name for u in db.query(models.User).filter(models.User.id.in_(user_ids))}
        if user_ids
        else {}
    )
    employees = {e.id: e for e in db.query(models.Employee).all()}

    result = []
    for r in rows:
        emp = employees.get(r.employee_id)
        result.append(
            {
                "id": r.id,
                "employee_id": r.employee_id,
                "employee_name": f"{emp.first_name} {emp.last_name}" if emp else "Unknown",
                "work_date": r.work_date,
                "action": r.action,
                "before": json.loads(r.before_data) if r.before_data else None,
                "after": json.loads(r.after_data) if r.after_data else None,
                "reason": r.reason,
                "corrected_by": users.get(r.corrected_by, "Unknown"),
                "created_at": r.created_at.isoformat() + "Z",
            }
        )
    return result


# ---------------- Changes ----------------

@router.post("/sessions")
def add_session(
    body: SessionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    reason = clean_reason(body.reason)
    get_employee_or_404(db, body.employee_id)
    ensure_month_open(db, body.employee_id, body.work_date)
    start, end = validate_times(
        db, body.employee_id, body.work_date, body.check_in, body.check_out, body.work_mode, None
    )

    session = models.AttendanceSession(
        employee_id=body.employee_id,
        work_date=body.work_date,
        check_in=start,
        check_out=end,
        work_mode=body.work_mode,
    )
    db.add(session)
    db.flush()
    log_correction(
        db, current_user, body.employee_id, body.work_date, session.id,
        "added", None, snapshot(session), reason,
    )
    db.commit()
    return {"message": "Session added", "session_id": session.id}


@router.put("/sessions/{session_id}")
def edit_session(
    session_id: int,
    body: SessionUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    reason = clean_reason(body.reason)
    session = get_session_or_404(db, session_id)
    ensure_month_open(db, session.employee_id, session.work_date)
    start, end = validate_times(
        db, session.employee_id, session.work_date, body.check_in, body.check_out,
        body.work_mode, session.id,
    )

    before = snapshot(session)
    session.check_in = start
    session.check_out = end
    session.work_mode = body.work_mode
    after = snapshot(session)

    if before == after:
        raise HTTPException(status_code=422, detail="Nothing was changed")

    log_correction(
        db, current_user, session.employee_id, session.work_date, session.id,
        "edited", before, after, reason,
    )
    db.commit()
    return {"message": "Session updated"}


@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: int,
    reason: str = Query(..., max_length=300),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    reason = clean_reason(reason)
    session = get_session_or_404(db, session_id)
    ensure_month_open(db, session.employee_id, session.work_date)

    log_correction(
        db, current_user, session.employee_id, session.work_date, session.id,
        "deleted", snapshot(session), None, reason,
    )
    db.delete(session)
    db.commit()
    return {"message": "Session deleted"}
