from sqlalchemy import Column, Integer, String, Date, DateTime, Boolean, ForeignKey, UniqueConstraint
from datetime import datetime
from app.database import Base


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="employee")


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(String(20), unique=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=True)

    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)

    email = Column(String(150), unique=True, nullable=False)
    phone = Column(String(20))

    date_of_birth = Column(Date)
    gender = Column(String(20))

    department_id = Column(Integer, ForeignKey("departments.id"))
    team_lead_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    designation = Column(String(100))

    joining_date = Column(Date)
    employment_type = Column(String(30))
    status = Column(String(30), default="Active")


class LeaveType(Base):
    __tablename__ = "leave_types"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False)
    code = Column(String(20), unique=True, nullable=False)
    annual_allowance = Column(Integer, nullable=False, default=0)
    carry_forward = Column(Boolean, default=False)
    max_carry_forward = Column(Integer, default=0)
    is_paid = Column(Boolean, default=True)
    requires_document = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)


class LeaveApplication(Base):
    __tablename__ = "leave_applications"

    id = Column(Integer, primary_key=True, index=True)

    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False)
    leave_type_id = Column(Integer, ForeignKey("leave_types.id"), nullable=False)

    assigned_team_lead_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    reason = Column(String(1000), nullable=False)

    team_lead_status = Column(String(20), default="Pending")
    team_lead_remarks = Column(String(500))

    hr_status = Column(String(20), default="Pending")
    hr_remarks = Column(String(500))

    status = Column(String(20), default="Pending")
    applied_at = Column(DateTime, default=datetime.utcnow)


class Attendance(Base):
    __tablename__ = "attendance"
    __table_args__ = (
        UniqueConstraint("employee_id", "work_date", name="uq_attendance_employee_date"),
    )

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    work_date = Column(Date, nullable=False, index=True)
    check_in = Column(DateTime, nullable=False)
    check_out = Column(DateTime, nullable=True)
    work_mode = Column(String(20), nullable=False, default="Office")
