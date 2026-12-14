from uuid import uuid4

from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import text

from app.database import engine, Base, get_db
from app import models, schemas
from app.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="HRMS API")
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
def get_departments(db: Session = Depends(get_db)):
    return db.query(models.Department).order_by(models.Department.name).all()


@app.get("/departments/{department_id}", response_model=schemas.DepartmentResponse)
def get_department(department_id: int, db: Session = Depends(get_db)):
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
