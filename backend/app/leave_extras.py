"""
Leave module helpers: default leave types, enriched leave responses (names instead
of bare IDs), overlap checks, and HR's "reports to" (reporting line) management.
"""
from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app import models
from app.attendance import require_admin
from app.auth import get_current_user
from app.database import SessionLocal, get_db

router = APIRouter(tags=["Leave"])

# name, code, yearly allowance, paid, carry forward, max carry forward
DEFAULT_LEAVE_TYPES = [
    ("Casual Leave", "CL", 12, True, False, 0),
    ("Sick Leave", "SL", 12, True, False, 0),
    ("Earned Leave", "EL", 15, True, True, 30),
    ("Loss of Pay", "LOP", 0, False, False, 0),
]


def seed_default_leave_types() -> None:
    """Create starter leave types the first time, so employees have something to apply for.
    Only runs while there are no leave types at all, so HR's own setup is never overwritten."""
    db = SessionLocal()
    try:
        if db.query(models.LeaveType).count() > 0:
            return
        for name, code, allowance, paid, carry, max_carry in DEFAULT_LEAVE_TYPES:
            db.add(
                models.LeaveType(
                    name=name,
                    code=code,
                    annual_allowance=allowance,
                    is_paid=paid,
                    carry_forward=carry,
                    max_carry_forward=max_carry,
                    requires_document=False,
                    is_active=True,
                )
            )
        db.commit()
    finally:
        db.close()


def enrich_leave_applications(db: Session, applications: list[models.LeaveApplication]) -> list[dict]:
    """Attach employee, leave type and reviewer names to leave applications."""
    if not applications:
        return []

    employee_ids = {a.employee_id for a in applications}
    type_ids = {a.leave_type_id for a in applications}
    reviewer_ids = {a.assigned_team_lead_id for a in applications if a.assigned_team_lead_id}

    employees = {e.id: e for e in db.query(models.Employee).filter(models.Employee.id.in_(employee_ids))}
    types = {t.id: t for t in db.query(models.LeaveType).filter(models.LeaveType.id.in_(type_ids))}
    reviewers = (
        {u.id: u.name for u in db.query(models.User).filter(models.User.id.in_(reviewer_ids))}
        if reviewer_ids
        else {}
    )

    result = []
    for a in applications:
        emp = employees.get(a.employee_id)
        leave_type = types.get(a.leave_type_id)
        result.append(
            {
                "id": a.id,
                "employee_id": a.employee_id,
                "leave_type_id": a.leave_type_id,
                "start_date": a.start_date,
                "end_date": a.end_date,
                "reason": a.reason,
                "team_lead_status": a.team_lead_status,
                "team_lead_remarks": a.team_lead_remarks,
                "hr_status": a.hr_status,
                "hr_remarks": a.hr_remarks,
                "status": a.status,
                "applied_at": a.applied_at,
                "employee_name": f"{emp.first_name} {emp.last_name}" if emp else None,
                "employee_code": emp.employee_id if emp else None,
                "leave_type_name": leave_type.name if leave_type else None,
                "leave_type_code": leave_type.code if leave_type else None,
                "is_paid": bool(leave_type.is_paid) if leave_type else None,
                "days": (a.end_date - a.start_date).days + 1,
                "reviewer_name": reviewers.get(a.assigned_team_lead_id),
            }
        )
    return result


def find_overlapping_leave(
    db: Session, employee_id: int, start: date, end: date
) -> models.LeaveApplication | None:
    """An existing pending or approved application that overlaps these dates."""
    return (
        db.query(models.LeaveApplication)
        .filter(
            models.LeaveApplication.employee_id == employee_id,
            models.LeaveApplication.status.in_(["Pending", "Approved"]),
            models.LeaveApplication.start_date <= end,
            models.LeaveApplication.end_date >= start,
        )
        .first()
    )


# ---------------- Employee: who reviews my leave? ----------------

@router.get("/leave-applications/flow")
def leave_flow(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = db.query(models.Employee).filter(models.Employee.user_id == current_user.id).first()
    reviewer = None
    if employee and employee.team_lead_user_id:
        user = db.query(models.User).filter(models.User.id == employee.team_lead_user_id).first()
        reviewer = user.name if user else None
    return {"reports_to": reviewer}


# ---------------- HR: reporting lines ----------------

class ReportingLineUpdate(BaseModel):
    team_lead_user_id: int | None = None


@router.get("/reporting-lines")
def list_reporting_lines(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employees = (
        db.query(models.Employee)
        .filter(models.Employee.status == "Active")
        .order_by(models.Employee.employee_id)
        .all()
    )
    users = {u.id: u for u in db.query(models.User).all()}

    def manager_ok(emp: models.Employee) -> bool:
        user = users.get(emp.user_id) if emp.user_id else None
        return bool(user and user.role.lower() == "employee")

    return {
        "managers": [
            {"user_id": e.user_id, "name": f"{e.first_name} {e.last_name}", "designation": e.designation}
            for e in employees
            if manager_ok(e)
        ],
        "employees": [
            {
                "employee_id": e.id,
                "employee_code": e.employee_id,
                "name": f"{e.first_name} {e.last_name}",
                "designation": e.designation,
                "has_account": e.user_id is not None,
                "team_lead_user_id": e.team_lead_user_id,
            }
            for e in employees
        ],
    }


@router.put("/reporting-lines/{employee_id}")
def set_reporting_line(
    employee_id: int,
    body: ReportingLineUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    """Set (or clear, with null) who an employee reports to."""
    employee = db.query(models.Employee).filter(models.Employee.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    new_lead = body.team_lead_user_id
    if new_lead is not None:
        manager_user = db.query(models.User).filter(models.User.id == new_lead).first()
        manager_emp = db.query(models.Employee).filter(models.Employee.user_id == new_lead).first()
        if not manager_user or manager_user.role.lower() != "employee" or not manager_emp:
            raise HTTPException(
                status_code=404,
                detail="The reporting person must be an employee with a linked login account",
            )
        if manager_emp.id == employee.id:
            raise HTTPException(status_code=400, detail="An employee cannot report to themselves")

    employee.team_lead_user_id = new_lead

    # Leave requests still waiting for the reporting person's review follow the new assignment
    pending = db.query(models.LeaveApplication).filter(
        models.LeaveApplication.employee_id == employee.id,
        models.LeaveApplication.team_lead_status == "Pending",
        models.LeaveApplication.hr_status == "Pending",
    )
    moved = 0
    for application in pending:
        application.assigned_team_lead_id = new_lead
        moved += 1

    db.commit()
    return {
        "message": "Reporting person updated" if new_lead else "Reporting person removed",
        "pending_requests_moved": moved,
    }
