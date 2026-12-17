from datetime import date, datetime
from pydantic import BaseModel, ConfigDict


class AuthRegister(BaseModel):
    name: str
    email: str
    password: str


class AuthLogin(BaseModel):
    email: str
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: str


class EmployeeCreate(BaseModel):
    first_name: str
    last_name: str
    email: str
    phone: str | None = None
    date_of_birth: date | None = None
    gender: str | None = None
    department_id: int | None = None
    designation: str | None = None
    joining_date: date | None = None
    employment_type: str | None = "Full-time"


class EmployeeUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    email: str | None = None
    phone: str | None = None
    date_of_birth: date | None = None
    gender: str | None = None
    department_id: int | None = None
    designation: str | None = None
    joining_date: date | None = None
    employment_type: str | None = None
    status: str | None = None

class EmployeeSelfUpdate(BaseModel):
    phone: str | None = None
    date_of_birth: date | None = None
    gender: str | None = None


class EmployeeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    employee_id: str
    first_name: str
    last_name: str
    email: str
    phone: str | None
    date_of_birth: date | None
    gender: str | None
    department_id: int | None
    designation: str | None
    joining_date: date | None
    employment_type: str | None
    status: str


class DepartmentCreate(BaseModel):
    name: str


class DepartmentUpdate(BaseModel):
    name: str | None = None


class DepartmentResponse(BaseModel):
    id: int
    name: str

    model_config = ConfigDict(from_attributes=True)





class LeaveTypeCreate(BaseModel):
    name: str
    code: str
    annual_allowance: int = 0
    carry_forward: bool = False
    max_carry_forward: int = 0
    is_paid: bool = True
    requires_document: bool = False


class LeaveTypeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    annual_allowance: int
    carry_forward: bool
    max_carry_forward: int
    is_paid: bool
    requires_document: bool
    is_active: bool


class LeaveApplicationCreate(BaseModel):
    leave_type_id: int
    start_date: date
    end_date: date
    reason: str


class LeaveReview(BaseModel):
    decision: str
    remarks: str | None = None


class LeaveApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    employee_id: int
    leave_type_id: int
    start_date: date
    end_date: date
    reason: str
    team_lead_status: str
    team_lead_remarks: str | None
    hr_status: str
    hr_remarks: str | None
    status: str
    applied_at: datetime
    employee_name: str | None = None
    employee_code: str | None = None
    leave_type_name: str | None = None
    leave_type_code: str | None = None
    is_paid: bool | None = None
    days: int | None = None
    reviewer_name: str | None = None

class LeaveTypeUpdate(BaseModel):
    name: str | None = None
    annual_allowance: int | None = None
    carry_forward: bool | None = None
    max_carry_forward: int | None = None
    is_paid: bool | None = None
    requires_document: bool | None = None
    is_active: bool | None = None

