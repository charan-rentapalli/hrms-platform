from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app import models
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/directory", tags=["Directory"])


@router.get("")
def company_directory(
    search: str | None = Query(default=None, max_length=100),
    department_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Colleague directory for every logged-in user. Shows work details only
    (no date of birth, gender, salary or leave information)."""
    query = (
        db.query(models.Employee, models.Department)
        .outerjoin(models.Department, models.Department.id == models.Employee.department_id)
        .filter(models.Employee.status == "Active")
    )
    if department_id is not None:
        query = query.filter(models.Employee.department_id == department_id)
    if search and search.strip():
        like = f"%{search.strip()}%"
        query = query.filter(
            or_(
                models.Employee.first_name.ilike(like),
                models.Employee.last_name.ilike(like),
                models.Employee.email.ilike(like),
                models.Employee.designation.ilike(like),
                models.Employee.employee_id.ilike(like),
                models.Department.name.ilike(like),
            )
        )

    rows = query.order_by(models.Employee.first_name, models.Employee.last_name).all()

    manager_ids = {e.team_lead_user_id for e, _ in rows if e.team_lead_user_id}
    managers = (
        {u.id: u.name for u in db.query(models.User).filter(models.User.id.in_(manager_ids))}
        if manager_ids
        else {}
    )

    return [
        {
            "id": e.id,
            "employee_code": e.employee_id,
            "name": f"{e.first_name} {e.last_name}",
            "designation": e.designation,
            "department": d.name if d else None,
            "email": e.email,
            "phone": e.phone,
            "employment_type": e.employment_type,
            "joining_date": e.joining_date,
            "reports_to": managers.get(e.team_lead_user_id),
        }
        for e, d in rows
    ]
