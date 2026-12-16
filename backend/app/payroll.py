from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app import models
from app import payroll_rules as rules
from app.attendance import (
    get_my_employee,
    load_day_summaries,
    now_local,
    parse_month,
    require_admin,
)
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/payroll", tags=["Payroll"])


# ---------------- Schemas ----------------

class SalaryStructureInput(BaseModel):
    basic: float = Field(gt=0)
    hra: float = Field(default=0, ge=0)
    special_allowance: float = Field(default=0, ge=0)
    other_allowance: float = Field(default=0, ge=0)
    pf_enabled: bool = True
    pf_on_actual_wages: bool = False
    tds_monthly_override: float | None = Field(default=None, ge=0)


class HolidayInput(BaseModel):
    holiday_date: date
    name: str = Field(min_length=1, max_length=150)


class RunRequest(BaseModel):
    month: str


class PayslipAdjustment(BaseModel):
    lop_days_override: float | None = Field(default=None, ge=0)
    other_earnings: float = Field(default=0, ge=0)
    other_deductions: float = Field(default=0, ge=0)
    remarks: str | None = Field(default=None, max_length=500)


# ---------------- Helpers ----------------

def full_name(emp: models.Employee) -> str:
    return f"{emp.first_name} {emp.last_name}"


def structure_gross(s: models.SalaryStructure) -> float:
    return s.basic + s.hra + s.special_allowance + s.other_allowance


def serialize_structure(s: models.SalaryStructure | None):
    if s is None:
        return None
    return {
        "basic": s.basic,
        "hra": s.hra,
        "special_allowance": s.special_allowance,
        "other_allowance": s.other_allowance,
        "gross": structure_gross(s),
        "pf_enabled": s.pf_enabled,
        "pf_on_actual_wages": s.pf_on_actual_wages,
        "tds_monthly_override": s.tds_monthly_override,
    }


PAYSLIP_FIELDS = [
    "id", "employee_id", "month", "status",
    "month_days", "working_days", "pre_joining_days", "days_present",
    "paid_leave_days", "lop_days", "paid_days", "missed_checkouts",
    "basic", "hra", "special_allowance", "other_allowance", "other_earnings",
    "gross_earnings", "pf_wages", "pf_employee", "esi_employee",
    "professional_tax", "tds", "other_deductions", "total_deductions", "net_pay",
    "pf_employer", "esi_employer", "lop_override", "remarks",
    "generated_at", "finalized_at",
]


def serialize_payslip(p: models.Payslip, emp: models.Employee) -> dict:
    data = {field: getattr(p, field) for field in PAYSLIP_FIELDS}
    data["employee_code"] = emp.employee_id
    data["employee_name"] = full_name(emp)
    data["designation"] = emp.designation
    return data


def month_label(start: date) -> str:
    return f"{start.year:04d}-{start.month:02d}"


def get_holidays(db: Session, start: date, end: date) -> set[date]:
    return {
        h.holiday_date
        for h in db.query(models.Holiday).filter(
            models.Holiday.holiday_date >= start, models.Holiday.holiday_date <= end
        )
    }


def leave_days_for(db: Session, employee_id: int, start: date, end: date) -> dict[date, bool]:
    """Approved leave days in the month -> True if the leave type is paid."""
    rows = (
        db.query(models.LeaveApplication, models.LeaveType)
        .join(models.LeaveType, models.LeaveType.id == models.LeaveApplication.leave_type_id)
        .filter(
            models.LeaveApplication.employee_id == employee_id,
            models.LeaveApplication.status == "Approved",
            models.LeaveApplication.start_date <= end,
            models.LeaveApplication.end_date >= start,
        )
        .all()
    )
    days: dict[date, bool] = {}
    for application, leave_type in rows:
        d = max(application.start_date, start)
        last = min(application.end_date, end)
        while d <= last:
            days[d] = days.get(d, False) or bool(leave_type.is_paid)
            d += timedelta(days=1)
    return days


# ---------------- Core calculation ----------------

def compute_payslip_values(
    db: Session,
    emp: models.Employee,
    structure: models.SalaryStructure,
    start: date,
    end: date,
    holidays: set[date],
    lop_override: float | None,
    other_earnings: float,
    other_deductions: float,
) -> dict:
    month_days = (end - start).days + 1

    # Days before the joining date are not payable
    first_day = start
    if emp.joining_date and emp.joining_date > start:
        first_day = emp.joining_date
    pre_joining_days = min((first_day - start).days, month_days)

    leave_days = leave_days_for(db, emp.id, start, end)
    summaries = load_day_summaries(db, emp.id, start, end, now_local())
    day_data = {d: s for (_, d), s in summaries.items()}

    working_days = 0
    present = 0.0
    paid_leave = 0.0
    lop = 0.0

    d = first_day
    while d <= end:
        if d.weekday() not in rules.WEEKLY_OFF_DAYS and d not in holidays:
            working_days += 1
            if d in leave_days:
                if leave_days[d]:
                    paid_leave += 1
                else:
                    lop += 1
            else:
                hours = day_data[d]["worked_hours"] if d in day_data else 0
                credit = rules.day_credit(hours)
                present += credit
                lop += 1 - credit
        d += timedelta(days=1)

    payable_window = month_days - pre_joining_days
    if lop_override is not None:
        lop = min(lop_override, payable_window)
    paid_days = max(payable_window - lop, 0)
    factor = paid_days / month_days

    # Earnings, pro-rated by paid days
    basic = rules.rupees(structure.basic * factor)
    hra = rules.rupees(structure.hra * factor)
    special = rules.rupees(structure.special_allowance * factor)
    other_allow = rules.rupees(structure.other_allowance * factor)
    structure_earned = basic + hra + special + other_allow
    extra = rules.rupees(other_earnings)
    gross = structure_earned + extra

    # Statutory deductions
    pf_wage_amount = 0.0
    pf_emp = pf_er = 0
    if structure.pf_enabled and structure_earned > 0:
        pf_wage_amount = rules.pf_wages(basic, structure_earned, structure.pf_on_actual_wages)
        pf_emp = rules.rupees(pf_wage_amount * rules.PF_EMPLOYEE_RATE)
        pf_er = rules.rupees(pf_wage_amount * rules.PF_EMPLOYER_RATE)

    esi_emp, esi_er = rules.esi_amounts(structure_gross(structure), gross)
    prof_tax = rules.professional_tax(gross) if gross > 0 else 0

    if gross <= 0:
        tds = 0
    elif structure.tds_monthly_override is not None:
        tds = rules.rupees(structure.tds_monthly_override)
    else:
        tds = rules.monthly_tds(structure_gross(structure) * 12)

    other_ded = rules.rupees(other_deductions)
    total_deductions = pf_emp + esi_emp + prof_tax + tds + other_ded

    return {
        "month_days": month_days,
        "working_days": working_days,
        "pre_joining_days": pre_joining_days,
        "days_present": present,
        "paid_leave_days": paid_leave,
        "lop_days": lop,
        "paid_days": paid_days,
        "missed_checkouts": sum(1 for s in day_data.values() if s["missed_checkout"]),
        "basic": basic,
        "hra": hra,
        "special_allowance": special,
        "other_allowance": other_allow,
        "other_earnings": extra,
        "gross_earnings": gross,
        "pf_wages": pf_wage_amount,
        "pf_employee": pf_emp,
        "esi_employee": esi_emp,
        "professional_tax": prof_tax,
        "tds": tds,
        "other_deductions": other_ded,
        "total_deductions": total_deductions,
        "net_pay": gross - total_deductions,
        "pf_employer": pf_er,
        "esi_employer": esi_er,
    }


# ---------------- Salary structures ----------------

@router.get("/structures")
def list_structures(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employees = (
        db.query(models.Employee)
        .filter(models.Employee.status == "Active")
        .order_by(models.Employee.employee_id)
        .all()
    )
    structures = {s.employee_id: s for s in db.query(models.SalaryStructure).all()}
    return [
        {
            "employee_id": e.id,
            "employee_code": e.employee_id,
            "name": full_name(e),
            "designation": e.designation,
            "structure": serialize_structure(structures.get(e.id)),
        }
        for e in employees
    ]


@router.put("/structures/{employee_id}")
def save_structure(
    employee_id: int,
    body: SalaryStructureInput,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = db.query(models.Employee).filter(models.Employee.id == employee_id).first()
    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    structure = (
        db.query(models.SalaryStructure)
        .filter(models.SalaryStructure.employee_id == employee_id)
        .first()
    )
    if not structure:
        structure = models.SalaryStructure(employee_id=employee_id)
        db.add(structure)

    for field, value in body.model_dump().items():
        setattr(structure, field, value)
    structure.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(structure)

    warnings = []
    gross = structure_gross(structure)
    if structure.basic < 0.5 * gross:
        warnings.append(
            "Basic is below 50% of gross. Under the Labour Codes the excess is "
            "added back to wages, so PF is calculated on 50% of gross instead."
        )

    return {"structure": serialize_structure(structure), "warnings": warnings}


# ---------------- Holidays ----------------

@router.get("/holidays")
def list_holidays(
    year: int | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    year = year or now_local().year
    return (
        db.query(models.Holiday)
        .filter(
            models.Holiday.holiday_date >= date(year, 1, 1),
            models.Holiday.holiday_date <= date(year, 12, 31),
        )
        .order_by(models.Holiday.holiday_date)
        .all()
    )


@router.post("/holidays")
def add_holiday(
    body: HolidayInput,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    if db.query(models.Holiday).filter(models.Holiday.holiday_date == body.holiday_date).first():
        raise HTTPException(status_code=409, detail="A holiday already exists on that date")
    holiday = models.Holiday(holiday_date=body.holiday_date, name=body.name.strip())
    db.add(holiday)
    db.commit()
    db.refresh(holiday)
    return holiday


@router.delete("/holidays/{holiday_id}")
def delete_holiday(
    holiday_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    holiday = db.query(models.Holiday).filter(models.Holiday.id == holiday_id).first()
    if not holiday:
        raise HTTPException(status_code=404, detail="Holiday not found")
    db.delete(holiday)
    db.commit()
    return {"message": "Holiday deleted"}


# ---------------- Payroll run ----------------

def month_totals(rows: list[models.Payslip]) -> dict:
    return {
        "gross": sum(p.gross_earnings for p in rows),
        "deductions": sum(p.total_deductions for p in rows),
        "net": sum(p.net_pay for p in rows),
        "employer_cost": sum(p.pf_employer + p.esi_employer for p in rows),
    }


@router.post("/run")
def run_payroll(
    body: RunRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    start, end = parse_month(body.month)
    if end >= now_local().date():
        raise HTTPException(
            status_code=422,
            detail="Payroll can only be run for a month that has fully ended",
        )

    label = month_label(start)
    holidays = get_holidays(db, start, end)
    employees = (
        db.query(models.Employee)
        .filter(models.Employee.status == "Active")
        .order_by(models.Employee.employee_id)
        .all()
    )
    structures = {s.employee_id: s for s in db.query(models.SalaryStructure).all()}
    existing = {
        p.employee_id: p
        for p in db.query(models.Payslip).filter(models.Payslip.month == label)
    }

    missing_structure, skipped_finalized, review_flags = [], [], []
    generated = 0

    for emp in employees:
        structure = structures.get(emp.id)
        if not structure:
            missing_structure.append(full_name(emp))
            continue

        payslip = existing.get(emp.id)
        if payslip and payslip.status == "Finalized":
            skipped_finalized.append(full_name(emp))
            continue

        values = compute_payslip_values(
            db, emp, structure, start, end, holidays,
            lop_override=payslip.lop_override if payslip else None,
            other_earnings=payslip.other_earnings if payslip else 0,
            other_deductions=payslip.other_deductions if payslip else 0,
        )
        if not payslip:
            payslip = models.Payslip(employee_id=emp.id, month=label)
            db.add(payslip)
        for field, value in values.items():
            setattr(payslip, field, value)
        payslip.status = "Draft"
        payslip.generated_at = datetime.utcnow()
        generated += 1

        if values["missed_checkouts"] > 0:
            review_flags.append(
                {"employee": full_name(emp), "missed_checkouts": values["missed_checkouts"]}
            )

    db.commit()

    rows = db.query(models.Payslip).filter(models.Payslip.month == label).all()
    return {
        "month": label,
        "generated": generated,
        "skipped_finalized": skipped_finalized,
        "missing_structure": missing_structure,
        "review_flags": review_flags,
        "totals": month_totals(rows),
    }


@router.get("/payslips")
def list_payslips(
    month: str = Query(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    start, _ = parse_month(month)
    label = month_label(start)
    rows = (
        db.query(models.Payslip, models.Employee)
        .join(models.Employee, models.Employee.id == models.Payslip.employee_id)
        .filter(models.Payslip.month == label)
        .order_by(models.Employee.employee_id)
        .all()
    )
    return {
        "month": label,
        "totals": month_totals([p for p, _ in rows]),
        "all_finalized": bool(rows) and all(p.status == "Finalized" for p, _ in rows),
        "payslips": [serialize_payslip(p, e) for p, e in rows],
    }


@router.get("/me")
def my_payslips(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    employee = get_my_employee(db, current_user)
    rows = (
        db.query(models.Payslip)
        .filter(
            models.Payslip.employee_id == employee.id,
            models.Payslip.status == "Finalized",
        )
        .order_by(models.Payslip.month.desc())
        .all()
    )
    return [serialize_payslip(p, employee) for p in rows]


@router.get("/payslips/{payslip_id}")
def get_payslip(
    payslip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    payslip = db.query(models.Payslip).filter(models.Payslip.id == payslip_id).first()
    if not payslip:
        raise HTTPException(status_code=404, detail="Payslip not found")
    emp = db.query(models.Employee).filter(models.Employee.id == payslip.employee_id).first()

    is_admin = current_user.role.lower() == "admin"
    is_owner = emp.user_id == current_user.id
    if not is_admin and not (is_owner and payslip.status == "Finalized"):
        raise HTTPException(status_code=404, detail="Payslip not found")

    return serialize_payslip(payslip, emp)


@router.patch("/payslips/{payslip_id}")
def adjust_payslip(
    payslip_id: int,
    body: PayslipAdjustment,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    payslip = db.query(models.Payslip).filter(models.Payslip.id == payslip_id).first()
    if not payslip:
        raise HTTPException(status_code=404, detail="Payslip not found")
    if payslip.status == "Finalized":
        raise HTTPException(status_code=409, detail="Reopen the month to edit a finalized payslip")

    emp = db.query(models.Employee).filter(models.Employee.id == payslip.employee_id).first()
    structure = (
        db.query(models.SalaryStructure)
        .filter(models.SalaryStructure.employee_id == emp.id)
        .first()
    )
    if not structure:
        raise HTTPException(status_code=409, detail="Employee has no salary structure")

    start, end = parse_month(payslip.month)
    values = compute_payslip_values(
        db, emp, structure, start, end, get_holidays(db, start, end),
        lop_override=body.lop_days_override,
        other_earnings=body.other_earnings,
        other_deductions=body.other_deductions,
    )
    for field, value in values.items():
        setattr(payslip, field, value)
    payslip.lop_override = body.lop_days_override
    payslip.remarks = body.remarks
    db.commit()
    db.refresh(payslip)
    return serialize_payslip(payslip, emp)


def set_month_status(db: Session, month: str, current: str, new: str) -> int:
    start, _ = parse_month(month)
    rows = (
        db.query(models.Payslip)
        .filter(models.Payslip.month == month_label(start), models.Payslip.status == current)
        .all()
    )
    if not rows:
        raise HTTPException(status_code=404, detail=f"No {current.lower()} payslips for that month")
    for p in rows:
        p.status = new
        p.finalized_at = datetime.utcnow() if new == "Finalized" else None
    db.commit()
    return len(rows)


@router.post("/finalize")
def finalize_month(
    body: RunRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    count = set_month_status(db, body.month, "Draft", "Finalized")
    return {"message": f"{count} payslip(s) finalized and visible to employees"}


@router.post("/reopen")
def reopen_month(
    body: RunRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    count = set_month_status(db, body.month, "Finalized", "Draft")
    return {"message": f"{count} payslip(s) reopened as drafts"}
