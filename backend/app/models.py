from sqlalchemy import Column, Integer, String, Date, DateTime, Boolean, Float, ForeignKey, UniqueConstraint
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


class AttendanceSession(Base):
    """One check-in/check-out pair. An employee can have many per day (breaks)."""
    __tablename__ = "attendance_sessions"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    work_date = Column(Date, nullable=False, index=True)
    check_in = Column(DateTime, nullable=False)
    check_out = Column(DateTime, nullable=True)
    work_mode = Column(String(20), nullable=False, default="Office")


class Holiday(Base):
    __tablename__ = "holidays"

    id = Column(Integer, primary_key=True, index=True)
    holiday_date = Column(Date, unique=True, nullable=False, index=True)
    name = Column(String(150), nullable=False)


class SalaryStructure(Base):
    """Monthly salary components for one employee."""
    __tablename__ = "salary_structures"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), unique=True, nullable=False)
    basic = Column(Float, nullable=False, default=0)
    hra = Column(Float, nullable=False, default=0)
    special_allowance = Column(Float, nullable=False, default=0)
    other_allowance = Column(Float, nullable=False, default=0)
    pf_enabled = Column(Boolean, nullable=False, default=True)
    pf_on_actual_wages = Column(Boolean, nullable=False, default=False)
    tds_monthly_override = Column(Float, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow)


class Payslip(Base):
    __tablename__ = "payslips"
    __table_args__ = (
        UniqueConstraint("employee_id", "month", name="uq_payslip_employee_month"),
    )

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    month = Column(String(7), nullable=False, index=True)  # YYYY-MM
    status = Column(String(20), nullable=False, default="Draft")  # Draft / Finalized

    # Attendance summary
    month_days = Column(Integer, nullable=False, default=0)
    working_days = Column(Integer, nullable=False, default=0)
    pre_joining_days = Column(Integer, nullable=False, default=0)
    days_present = Column(Float, nullable=False, default=0)
    paid_leave_days = Column(Float, nullable=False, default=0)
    lop_days = Column(Float, nullable=False, default=0)
    paid_days = Column(Float, nullable=False, default=0)
    missed_checkouts = Column(Integer, nullable=False, default=0)

    # Earnings
    basic = Column(Float, nullable=False, default=0)
    hra = Column(Float, nullable=False, default=0)
    special_allowance = Column(Float, nullable=False, default=0)
    other_allowance = Column(Float, nullable=False, default=0)
    other_earnings = Column(Float, nullable=False, default=0)
    gross_earnings = Column(Float, nullable=False, default=0)

    # Deductions
    pf_wages = Column(Float, nullable=False, default=0)
    pf_employee = Column(Float, nullable=False, default=0)
    esi_employee = Column(Float, nullable=False, default=0)
    professional_tax = Column(Float, nullable=False, default=0)
    tds = Column(Float, nullable=False, default=0)
    other_deductions = Column(Float, nullable=False, default=0)
    total_deductions = Column(Float, nullable=False, default=0)
    net_pay = Column(Float, nullable=False, default=0)

    # Employer contributions (cost to company, not deducted from the employee)
    pf_employer = Column(Float, nullable=False, default=0)
    esi_employer = Column(Float, nullable=False, default=0)

    # HR adjustments, kept so a re-run does not lose them
    lop_override = Column(Float, nullable=True)
    remarks = Column(String(500), nullable=True)

    generated_at = Column(DateTime, default=datetime.utcnow)
    finalized_at = Column(DateTime, nullable=True)


# ---------------- Engage ----------------

class Post(Base):
    __tablename__ = "posts"

    id = Column(Integer, primary_key=True, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    kind = Column(String(20), nullable=False, default="post")  # post / poll / appreciation
    content = Column(String(2000), nullable=False)
    recipient_employee_id = Column(Integer, ForeignKey("employees.id"), nullable=True)
    badge = Column(String(40), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class PollOption(Base):
    __tablename__ = "poll_options"

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False, index=True)
    text = Column(String(100), nullable=False)
    position = Column(Integer, nullable=False, default=0)


class PollVote(Base):
    __tablename__ = "poll_votes"
    __table_args__ = (UniqueConstraint("post_id", "user_id", name="uq_poll_vote_user"),)

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False, index=True)
    option_id = Column(Integer, ForeignKey("poll_options.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)


class PostLike(Base):
    __tablename__ = "post_likes"
    __table_args__ = (UniqueConstraint("post_id", "user_id", name="uq_post_like_user"),)

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)


class PostComment(Base):
    __tablename__ = "post_comments"

    id = Column(Integer, primary_key=True, index=True)
    post_id = Column(Integer, ForeignKey("posts.id"), nullable=False, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(String(1000), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


# ---------------- Hiring ----------------

class Job(Base):
    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(150), nullable=False)
    department = Column(String(100), nullable=True)
    location = Column(String(100), nullable=True)
    employment_type = Column(String(30), nullable=False, default="Full-time")
    experience = Column(String(50), nullable=True)
    openings = Column(Integer, nullable=False, default=1)
    description = Column(String(5000), nullable=False)
    requirements = Column(String(3000), nullable=True)
    status = Column(String(20), nullable=False, default="Open")  # Open / Closed
    posted_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class JobApplication(Base):
    """An employee applying themselves (kind=Applied) or referring someone (kind=Referral)."""
    __tablename__ = "job_applications"

    id = Column(Integer, primary_key=True, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False, index=True)
    kind = Column(String(20), nullable=False)
    submitted_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    candidate_name = Column(String(150), nullable=False)
    candidate_email = Column(String(150), nullable=False)
    candidate_phone = Column(String(30), nullable=True)
    resume_url = Column(String(500), nullable=True)
    note = Column(String(1000), nullable=True)
    status = Column(String(20), nullable=False, default="New")
    hr_notes = Column(String(1000), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)


class AttendanceCorrection(Base):
    """Audit trail of every change HR makes to attendance."""
    __tablename__ = "attendance_corrections"

    id = Column(Integer, primary_key=True, index=True)
    employee_id = Column(Integer, ForeignKey("employees.id"), nullable=False, index=True)
    work_date = Column(Date, nullable=False, index=True)
    session_id = Column(Integer, nullable=True)  # no FK: the session may be deleted
    action = Column(String(20), nullable=False)  # added / edited / deleted
    before_data = Column(String(500), nullable=True)  # JSON
    after_data = Column(String(500), nullable=True)  # JSON
    reason = Column(String(300), nullable=False)
    corrected_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
