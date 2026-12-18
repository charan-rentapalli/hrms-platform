from dotenv import load_dotenv

load_dotenv()
from uuid import uuid4

from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import text

from app.database import engine, Base, get_db
from app import models, schemas
from app.attendance import router as attendance_router
from app.attendance_admin import router as attendance_admin_router
from app.payroll import router as payroll_router
from app.engage import router as engage_router
from app.hiring import router as hiring_router
from app.directory import router as directory_router
from app.employee_import import router as employee_import_router
from app.migrate import ensure_schema
from app.leave_extras import (
    router as leave_extras_router,
    enrich_leave_applications,
    find_overlapping_leave,
    seed_default_leave_types,
)
from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

# Create database tables
ensure_schema()
seed_default_leave_types()

app = FastAPI(title="HRMS API")
app.include_router(attendance_router)
app.include_router(attendance_admin_router)
app.include_router(payroll_router)
app.include_router(engage_router)
app.include_router(hiring_router)
app.include_router(directory_router)
app.include_router(employee_import_router)
app.include_router(leave_extras_router)
def require_admin(
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role.lower() != "admin":
        raise HTTPException(
            status_code=403,
            detail="HR Admin access required",
        )
    return current_user


@app.get("/")
def home():
    return {"message": "HRMS API is running"}


@app.post("/auth/register", response_model=schemas.AuthResponse)
def register(user: schemas.AuthRegister, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(models.User.email == user.email.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    if len(user.password) < 8:
        raise HTTPException(status_code=422, detail="Password must be at least 8 characters")

    new_user = models.User(
        name=user.name.strip(),
        email=user.email.strip().lower(),
        password_hash=hash_password(user.password),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return {
    "access_token": create_access_token(new_user.email),
    "role": new_user.role
}


@app.post("/auth/login", response_model=schemas.AuthResponse)
def login(credentials: schemas.AuthLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(
        models.User.email == credentials.email.strip().lower()
    ).first()
    if not user or not verify_password(credentials.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    return {
    "access_token": create_access_token(user.email),
    "role": user.role
}


@app.get("/auth/me", response_model=schemas.UserResponse)
def get_me(current_user: models.User = Depends(get_current_user)):
    return current_user


@app.get("/db-check")
def database_check():
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"database": "Connected successfully"}


# Register employee
@app.post("/employees", response_model=schemas.EmployeeResponse)
def create_employee(
    employee: schemas.EmployeeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    new_employee = models.Employee(
        **employee.model_dump(),
        employee_id=f"EMP-{uuid4().hex[:8].upper()}"
    )

    try:
        db.add(new_employee)
        db.commit()
        db.refresh(new_employee)
        return new_employee
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Employee email already exists"
        )


# Get all employees
@app.get("/employees", response_model=list[schemas.EmployeeResponse])
def get_employees(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    return db.query(models.Employee).order_by(models.Employee.id).all()

# Get logged-in employee's own profile
@app.get("/employees/me", response_model=schemas.EmployeeResponse)
def get_my_employee_profile(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role.lower() != "employee":
        raise HTTPException(
            status_code=403,
            detail="Employee access required"
        )

    employee = db.query(models.Employee).filter(
        models.Employee.user_id == current_user.id
    ).first()

    if not employee:
        raise HTTPException(
            status_code=404,
            detail="No employee record linked to this account"
        )

    return employee    

# Update logged-in employee's own profile
@app.put("/employees/me", response_model=schemas.EmployeeResponse)
def update_my_employee_profile(
    updates: schemas.EmployeeSelfUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role.lower() != "employee":
        raise HTTPException(
            status_code=403,
            detail="Employee access required"
        )

    employee = db.query(models.Employee).filter(
        models.Employee.user_id == current_user.id
    ).first()

    if not employee:
        raise HTTPException(
            status_code=404,
            detail="No employee record linked to this account"
        )

    for key, value in updates.model_dump(exclude_unset=True).items():
        setattr(employee, key, value)

    db.commit()
    db.refresh(employee)

    return employee


# Get one employee
@app.get("/employees/{employee_id}", response_model=schemas.EmployeeResponse)
def get_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = db.query(models.Employee).filter(
        models.Employee.id == employee_id
    ).first()

    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    return employee
    # Link employee to login account
@app.post("/employees/{employee_id}/link-account")
def link_employee_account(
    employee_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = db.query(models.Employee).filter(
        models.Employee.id == employee_id
    ).first()

    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    if employee.user_id is not None:
        raise HTTPException(
            status_code=409,
            detail="Employee already has a login account"
        )

    users = db.query(models.User).all()

    user = next(
        (
            u for u in users
            if u.email.strip().lower() == employee.email.strip().lower()
        ),
        None
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="No registered account found with matching email"
        )

    if user.role.lower() != "employee":
        raise HTTPException(
            status_code=403,
            detail="Only employee accounts can be linked"
        )

    existing_link = db.query(models.Employee).filter(
        models.Employee.user_id == user.id
    ).first()

    if existing_link:
        raise HTTPException(
            status_code=409,
            detail="This account is already linked to another employee"
        )

    employee.user_id = user.id

    try:
        db.commit()
        return {"message": "Employee account linked successfully"}
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Account is already linked to another employee"
        )


# Update employee
@app.put("/employees/{employee_id}", response_model=schemas.EmployeeResponse)
def update_employee(
    employee_id: int,
    updates: schemas.EmployeeUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = db.query(models.Employee).filter(
        models.Employee.id == employee_id
    ).first()

    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    for key, value in updates.model_dump(exclude_unset=True).items():
        setattr(employee, key, value)

    try:
        db.commit()
        db.refresh(employee)
        return employee
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Email already exists")


# Delete employee
@app.delete("/employees/{employee_id}")
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = db.query(models.Employee).filter(
        models.Employee.id == employee_id
    ).first()

    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    db.delete(employee)
    db.commit()

    return {"message": "Employee deleted successfully"}


# ---------------- DEPARTMENT MANAGEMENT ----------------

@app.post("/departments", response_model=schemas.DepartmentResponse)
def create_department(department: schemas.DepartmentCreate, db: Session = Depends(get_db),current_user: models.User = Depends(require_admin)):
    name = department.name.strip()

    if not name:
        raise HTTPException(status_code=422, detail="Department name is required")

    existing = db.query(models.Department).filter(
        models.Department.name == name
    ).first()

    if existing:
        raise HTTPException(status_code=409, detail="Department already exists")

    new_department = models.Department(name=name)
    db.add(new_department)
    db.commit()
    db.refresh(new_department)

    return new_department


@app.get("/departments", response_model=list[schemas.DepartmentResponse])
def get_departments(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return db.query(models.Department).order_by(models.Department.name).all()


@app.get("/departments/{department_id}", response_model=schemas.DepartmentResponse)
def get_department(
    department_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    department = db.query(models.Department).filter(
        models.Department.id == department_id
    ).first()

    if not department:
        raise HTTPException(status_code=404, detail="Department not found")

    return department


@app.put("/departments/{department_id}", response_model=schemas.DepartmentResponse)
def update_department(
    department_id: int,
    department_data: schemas.DepartmentUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin)
):
    department = db.query(models.Department).filter(
        models.Department.id == department_id
    ).first()

    if not department:
        raise HTTPException(status_code=404, detail="Department not found")

    if department_data.name is not None:
        name = department_data.name.strip()

        if not name:
            raise HTTPException(status_code=422, detail="Department name is required")

        duplicate = db.query(models.Department).filter(
            models.Department.name == name,
            models.Department.id != department_id
        ).first()

        if duplicate:
            raise HTTPException(status_code=409, detail="Department already exists")

        department.name = name

    db.commit()
    db.refresh(department)
    return department


@app.delete("/departments/{department_id}")
def delete_department(department_id: int, db: Session = Depends(get_db),current_user: models.User = Depends(require_admin)):
    department = db.query(models.Department).filter(
        models.Department.id == department_id
    ).first()

    if not department:
        raise HTTPException(status_code=404, detail="Department not found")

    assigned_employees = db.query(models.Employee).filter(
        models.Employee.department_id == department_id
    ).count()

    if assigned_employees > 0:
        raise HTTPException(
            status_code=409,
            detail=f"Cannot delete department. {assigned_employees} employee(s) are assigned to it."
        )

    db.delete(department)
    db.commit()

    return {"message": "Department deleted successfully"}
# ---------------- LEAVE TYPE MANAGEMENT ----------------

@app.post("/leave-types", response_model=schemas.LeaveTypeResponse)
def create_leave_type(
    leave_type: schemas.LeaveTypeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    name = leave_type.name.strip()
    code = leave_type.code.strip().upper()

    if not name or not code:
        raise HTTPException(
            status_code=422,
            detail="Leave type name and code are required"
        )

    existing = db.query(models.LeaveType).filter(
        (models.LeaveType.name == name) |
        (models.LeaveType.code == code)
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="Leave type name or code already exists"
        )

    new_leave_type = models.LeaveType(
        **leave_type.model_dump(exclude={"name", "code"}),
        name=name,
        code=code,
    )

    db.add(new_leave_type)
    db.commit()
    db.refresh(new_leave_type)

    return new_leave_type


@app.get("/leave-types", response_model=list[schemas.LeaveTypeResponse])
def get_leave_types(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.LeaveType)

    if current_user.role.lower() != "admin":
        query = query.filter(models.LeaveType.is_active == True)

    return query.order_by(models.LeaveType.name).all()

# ---------------- LEAVE APPLICATION ----------------

@app.post(
    "/leave-applications",
    response_model=schemas.LeaveApplicationResponse
)
def apply_for_leave(
    application: schemas.LeaveApplicationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role.lower() != "employee":
        raise HTTPException(
            status_code=403,
            detail="Employee access required"
        )

    employee = db.query(models.Employee).filter(
        models.Employee.user_id == current_user.id
    ).first()

    if not employee:
        raise HTTPException(
            status_code=404,
            detail="No employee record linked to this account"
        )

    if application.start_date > application.end_date:
        raise HTTPException(
            status_code=422,
            detail="End date cannot be before start date"
        )

    if not application.reason.strip():
        raise HTTPException(
            status_code=422,
            detail="Leave reason is required"
        )

    leave_type = db.query(models.LeaveType).filter(
        models.LeaveType.id == application.leave_type_id,
        models.LeaveType.is_active == True
    ).first()

    if not leave_type:
        raise HTTPException(
            status_code=404,
            detail="Active leave type not found"
        )

    overlap = find_overlapping_leave(
        db, employee.id, application.start_date, application.end_date
    )
    if overlap:
        raise HTTPException(
            status_code=409,
            detail=(
                "You already have a leave request for these dates "
                f"({overlap.start_date} to {overlap.end_date}, {overlap.status})"
            ),
        )

    new_application = models.LeaveApplication(
        employee_id=employee.id,
        leave_type_id=application.leave_type_id,
        assigned_team_lead_id=employee.team_lead_user_id,
        start_date=application.start_date,
        end_date=application.end_date,
        reason=application.reason.strip(),
    )

    db.add(new_application)
    db.commit()
    db.refresh(new_application)

    return enrich_leave_applications(db, [new_application])[0]

@app.get(
    "/leave-applications/me",
    response_model=list[schemas.LeaveApplicationResponse]
)
def get_my_leave_applications(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role.lower() != "employee":
        raise HTTPException(
            status_code=403,
            detail="Employee access required"
        )

    employee = db.query(models.Employee).filter(
        models.Employee.user_id == current_user.id
    ).first()

    if not employee:
        raise HTTPException(
            status_code=404,
            detail="No employee record linked to this account"
        )

    rows = db.query(models.LeaveApplication).filter(
        models.LeaveApplication.employee_id == employee.id
    ).order_by(
        models.LeaveApplication.applied_at.desc()
    ).all()

    return enrich_leave_applications(db, rows)

# ---------------- TEAM LEAD LEAVE REVIEW ----------------

@app.put("/leave-applications/{application_id}/team-lead-review")
def team_lead_review(
    application_id: int,
    review: schemas.LeaveReview,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    application = db.query(models.LeaveApplication).filter(
        models.LeaveApplication.id == application_id
    ).first()

    if not application:
        raise HTTPException(status_code=404, detail="Leave application not found")

    if application.assigned_team_lead_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You are not the assigned Team Lead"
        )

    if application.hr_status != "Pending":
        raise HTTPException(
            status_code=409,
            detail="HR has already made the final decision"
        )

    decision = review.decision.strip().lower()

    if decision not in ["approve", "reject"]:
        raise HTTPException(
            status_code=422,
            detail="Decision must be approve or reject"
        )

    application.team_lead_status = (
        "Approved" if decision == "approve" else "Rejected"
    )
    application.team_lead_remarks = review.remarks

    db.commit()

    return {
        "message": "Team Lead review submitted. Awaiting HR's final decision.",
        "team_lead_status": application.team_lead_status,
        "hr_status": application.hr_status,
        "final_status": application.status
    }

# ---------------- HR FINAL LEAVE DECISION ----------------

@app.put("/leave-applications/{application_id}/hr-review")
def hr_leave_review(
    application_id: int,
    review: schemas.LeaveReview,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    application = db.query(models.LeaveApplication).filter(
        models.LeaveApplication.id == application_id
    ).first()

    if not application:
        raise HTTPException(
            status_code=404,
            detail="Leave application not found"
        )

    if application.hr_status != "Pending":
        raise HTTPException(
            status_code=409,
            detail="HR has already made the final decision"
        )

    decision = review.decision.strip().lower()

    if decision not in ["approve", "reject"]:
        raise HTTPException(
            status_code=422,
            detail="Decision must be approve or reject"
        )

    final_status = "Approved" if decision == "approve" else "Rejected"

    application.hr_status = final_status
    application.hr_remarks = review.remarks
    application.status = final_status

    db.commit()
    db.refresh(application)

    return {
        "message": f"Leave application {final_status.lower()} by HR",
        "final_status": application.status
    }

# ---------------- LEAVE REVIEW QUEUE ----------------

@app.get(
    "/leave-applications/review-queue",
    response_model=list[schemas.LeaveApplicationResponse]
)
def get_leave_review_queue(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role.lower() == "admin":
        query = db.query(models.LeaveApplication)

    else:
        is_team_lead = db.query(models.Employee).filter(
            models.Employee.team_lead_user_id == current_user.id
        ).first()

        if not is_team_lead:
            raise HTTPException(
                status_code=403,
                detail="HR Admin or assigned Team Lead access required"
            )

        query = db.query(models.LeaveApplication).filter(
            models.LeaveApplication.assigned_team_lead_id == current_user.id
        )

    rows = query.order_by(
        models.LeaveApplication.applied_at.desc()
    ).all()

    return enrich_leave_applications(db, rows)

# ---------------- TEAM LEAD ASSIGNMENT ----------------

@app.put("/employees/{employee_id}/assign-team-lead")
def assign_team_lead(
    employee_id: int,
    team_lead_user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    employee = db.query(models.Employee).filter(
        models.Employee.id == employee_id
    ).first()

    if not employee:
        raise HTTPException(status_code=404, detail="Employee not found")

    team_lead = db.query(models.User).filter(
        models.User.id == team_lead_user_id,
        models.User.role == "employee"
    ).first()

    if not team_lead:
        raise HTTPException(
            status_code=404,
            detail="Team Lead account not found"
        )

    linked_employee = db.query(models.Employee).filter(
        models.Employee.user_id == team_lead_user_id
    ).first()

    if not linked_employee:
        raise HTTPException(
            status_code=400,
            detail="Team Lead must be linked to an employee record"
        )

    if employee.id == linked_employee.id:
        raise HTTPException(
            status_code=400,
            detail="An employee cannot be their own Team Lead"
        )

    employee.team_lead_user_id = team_lead_user_id
    db.commit()

    return {"message": "Team Lead assigned successfully"}

@app.put("/leave-types/{leave_type_id}", response_model=schemas.LeaveTypeResponse)
def update_leave_type(
    leave_type_id: int,
    updates: schemas.LeaveTypeUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    leave_type = db.query(models.LeaveType).filter(
        models.LeaveType.id == leave_type_id
    ).first()

    if not leave_type:
        raise HTTPException(status_code=404, detail="Leave type not found")

    data = updates.model_dump(exclude_unset=True)

    if "name" in data and data["name"] is not None:
       data["name"] = data["name"].strip()
       if not data["name"]:
        raise HTTPException(status_code=422, detail="Name cannot be empty")

    if data.get("annual_allowance") is not None and data["annual_allowance"] < 0:
        raise HTTPException(status_code=422, detail="Allowance cannot be negative")

    if data.get("max_carry_forward") is not None and data["max_carry_forward"] < 0:
        raise HTTPException(status_code=422, detail="Carry-forward limit cannot be negative")

    if data.get("carry_forward") is False:
        data["max_carry_forward"] = 0

    for key, value in data.items():
        setattr(leave_type, key, value)

    try:
        db.commit()
        db.refresh(leave_type)
        return leave_type
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Leave type name already exists")