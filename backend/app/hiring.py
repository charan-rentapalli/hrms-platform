import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app import models
from app.attendance import require_admin
from app.auth import get_current_user
from app.database import get_db

router = APIRouter(prefix="/hiring", tags=["Hiring"])

EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Internship"]
JOB_STATUSES = ["Open", "Closed"]
APPLICATION_STATUSES = ["New", "Shortlisted", "Interviewing", "Offered", "Hired", "Rejected"]
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class JobInput(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    department: str | None = Field(default=None, max_length=100)
    location: str | None = Field(default=None, max_length=100)
    employment_type: str = "Full-time"
    experience: str | None = Field(default=None, max_length=50)
    openings: int = Field(default=1, ge=1, le=500)
    description: str = Field(min_length=1, max_length=5000)
    requirements: str | None = Field(default=None, max_length=3000)
    status: str = "Open"


class ApplyRequest(BaseModel):
    phone: str | None = Field(default=None, max_length=30)
    resume_url: str | None = Field(default=None, max_length=500)
    note: str | None = Field(default=None, max_length=1000)


class ReferRequest(BaseModel):
    candidate_name: str = Field(min_length=1, max_length=150)
    candidate_email: str = Field(min_length=3, max_length=150)
    candidate_phone: str | None = Field(default=None, max_length=30)
    resume_url: str | None = Field(default=None, max_length=500)
    note: str | None = Field(default=None, max_length=1000)


class ApplicationUpdate(BaseModel):
    status: str
    hr_notes: str | None = Field(default=None, max_length=1000)


def iso_utc(value: datetime | None) -> str | None:
    return value.isoformat() + "Z" if value else None


def clean(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


def check_job_input(body: JobInput):
    if body.employment_type not in EMPLOYMENT_TYPES:
        raise HTTPException(status_code=422, detail=f"Employment type must be one of: {', '.join(EMPLOYMENT_TYPES)}")
    if body.status not in JOB_STATUSES:
        raise HTTPException(status_code=422, detail="Status must be Open or Closed")
    if not body.title.strip() or not body.description.strip():
        raise HTTPException(status_code=422, detail="Title and description are required")


def check_resume_url(url: str | None) -> str | None:
    url = clean(url)
    if url and not re.match(r"^https?://", url, re.IGNORECASE):
        raise HTTPException(status_code=422, detail="Resume link must start with http:// or https://")
    return url


def serialize_job(job: models.Job, counts: dict, applied_ids: set, referral_counts: dict, admin: bool) -> dict:
    data = {
        "id": job.id,
        "title": job.title,
        "department": job.department,
        "location": job.location,
        "employment_type": job.employment_type,
        "experience": job.experience,
        "openings": job.openings,
        "description": job.description,
        "requirements": job.requirements,
        "status": job.status,
        "created_at": iso_utc(job.created_at),
        "applied_by_me": job.id in applied_ids,
        "my_referrals": referral_counts.get(job.id, 0),
    }
    if admin:
        data["application_count"] = counts.get(job.id, 0)
    return data


def job_context(db: Session, jobs: list[models.Job], me: models.User):
    ids = [j.id for j in jobs]
    if not ids:
        return {}, set(), {}
    counts = dict(
        db.query(models.JobApplication.job_id, func.count(models.JobApplication.id))
        .filter(models.JobApplication.job_id.in_(ids))
        .group_by(models.JobApplication.job_id)
        .all()
    )
    mine = db.query(models.JobApplication).filter(
        models.JobApplication.job_id.in_(ids),
        models.JobApplication.submitted_by_user_id == me.id,
    )
    applied = set()
    referrals: dict[int, int] = {}
    for a in mine:
        if a.kind == "Applied":
            applied.add(a.job_id)
        else:
            referrals[a.job_id] = referrals.get(a.job_id, 0) + 1
    return counts, applied, referrals


def get_open_job(db: Session, job_id: int) -> models.Job:
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status != "Open":
        raise HTTPException(status_code=409, detail="This job is no longer accepting applications")
    return job


# ---------------- Jobs ----------------

@router.get("/meta")
def hiring_meta(current_user: models.User = Depends(get_current_user)):
    return {
        "employment_types": EMPLOYMENT_TYPES,
        "application_statuses": APPLICATION_STATUSES,
    }


@router.get("/jobs")
def list_jobs(
    status: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    admin = current_user.role.lower() == "admin"
    query = db.query(models.Job)
    if not admin:
        query = query.filter(models.Job.status == "Open")
    elif status in JOB_STATUSES:
        query = query.filter(models.Job.status == status)

    jobs = query.order_by(models.Job.id.desc()).all()
    counts, applied, referrals = job_context(db, jobs, current_user)
    return [serialize_job(j, counts, applied, referrals, admin) for j in jobs]


@router.post("/jobs")
def create_job(
    body: JobInput,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    check_job_input(body)
    job = models.Job(
        title=body.title.strip(),
        department=clean(body.department),
        location=clean(body.location),
        employment_type=body.employment_type,
        experience=clean(body.experience),
        openings=body.openings,
        description=body.description.strip(),
        requirements=clean(body.requirements),
        status=body.status,
        posted_by=current_user.id,
        created_at=datetime.utcnow(),
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return serialize_job(job, {}, set(), {}, True)


@router.put("/jobs/{job_id}")
def update_job(
    job_id: int,
    body: JobInput,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    check_job_input(body)
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    job.title = body.title.strip()
    job.department = clean(body.department)
    job.location = clean(body.location)
    job.employment_type = body.employment_type
    job.experience = clean(body.experience)
    job.openings = body.openings
    job.description = body.description.strip()
    job.requirements = clean(body.requirements)
    job.status = body.status
    db.commit()
    db.refresh(job)

    counts, applied, referrals = job_context(db, [job], current_user)
    return serialize_job(job, counts, applied, referrals, True)


@router.post("/jobs/{job_id}/apply")
def apply_to_job(
    job_id: int,
    body: ApplyRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = get_open_job(db, job_id)

    already = (
        db.query(models.JobApplication)
        .filter(
            models.JobApplication.job_id == job.id,
            models.JobApplication.submitted_by_user_id == current_user.id,
            models.JobApplication.kind == "Applied",
        )
        .first()
    )
    if already:
        raise HTTPException(status_code=409, detail="You have already applied for this job")

    employee = db.query(models.Employee).filter(models.Employee.user_id == current_user.id).first()
    application = models.JobApplication(
        job_id=job.id,
        kind="Applied",
        submitted_by_user_id=current_user.id,
        candidate_name=current_user.name,
        candidate_email=current_user.email,
        candidate_phone=clean(body.phone) or (employee.phone if employee else None),
        resume_url=check_resume_url(body.resume_url),
        note=clean(body.note),
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )
    db.add(application)
    db.commit()
    return {"message": "Application submitted"}


@router.post("/jobs/{job_id}/refer")
def refer_candidate(
    job_id: int,
    body: ReferRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    job = get_open_job(db, job_id)

    email = body.candidate_email.strip().lower()
    if not EMAIL_PATTERN.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid candidate email")
    name = body.candidate_name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="Enter the candidate's name")

    duplicate = (
        db.query(models.JobApplication)
        .filter(
            models.JobApplication.job_id == job.id,
            func.lower(models.JobApplication.candidate_email) == email,
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="This candidate has already been referred or has applied for this job",
        )

    db.add(
        models.JobApplication(
            job_id=job.id,
            kind="Referral",
            submitted_by_user_id=current_user.id,
            candidate_name=name,
            candidate_email=email,
            candidate_phone=clean(body.candidate_phone),
            resume_url=check_resume_url(body.resume_url),
            note=clean(body.note),
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
    )
    db.commit()
    return {"message": "Referral submitted"}


# ---------------- My applications / referrals ----------------

@router.get("/my")
def my_applications(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    rows = (
        db.query(models.JobApplication, models.Job)
        .join(models.Job, models.Job.id == models.JobApplication.job_id)
        .filter(models.JobApplication.submitted_by_user_id == current_user.id)
        .order_by(models.JobApplication.id.desc())
        .all()
    )
    return [
        {
            "id": a.id,
            "kind": a.kind,
            "job_id": j.id,
            "job_title": j.title,
            "job_status": j.status,
            "candidate_name": a.candidate_name,
            "status": a.status,
            "created_at": iso_utc(a.created_at),
        }
        for a, j in rows
    ]


# ---------------- HR: applications ----------------

@router.get("/applications")
def list_applications(
    job_id: int | None = Query(default=None),
    status: str | None = Query(default=None),
    kind: str | None = Query(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    query = (
        db.query(models.JobApplication, models.Job)
        .join(models.Job, models.Job.id == models.JobApplication.job_id)
    )
    if job_id is not None:
        query = query.filter(models.JobApplication.job_id == job_id)
    if status in APPLICATION_STATUSES:
        query = query.filter(models.JobApplication.status == status)
    if kind in ("Applied", "Referral"):
        query = query.filter(models.JobApplication.kind == kind)

    rows = query.order_by(models.JobApplication.id.desc()).all()

    user_ids = {a.submitted_by_user_id for a, _ in rows}
    users = (
        {u.id: u for u in db.query(models.User).filter(models.User.id.in_(user_ids))}
        if user_ids
        else {}
    )
    employees = (
        {e.user_id: e for e in db.query(models.Employee).filter(models.Employee.user_id.in_(user_ids))}
        if user_ids
        else {}
    )

    result = []
    for a, j in rows:
        submitter = users.get(a.submitted_by_user_id)
        emp = employees.get(a.submitted_by_user_id)
        result.append(
            {
                "id": a.id,
                "kind": a.kind,
                "job_id": j.id,
                "job_title": j.title,
                "candidate_name": a.candidate_name,
                "candidate_email": a.candidate_email,
                "candidate_phone": a.candidate_phone,
                "resume_url": a.resume_url,
                "note": a.note,
                "status": a.status,
                "hr_notes": a.hr_notes,
                "submitted_by": submitter.name if submitter else "Former employee",
                "submitted_by_code": emp.employee_id if emp else None,
                "created_at": iso_utc(a.created_at),
            }
        )
    return result


@router.patch("/applications/{application_id}")
def update_application(
    application_id: int,
    body: ApplicationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    if body.status not in APPLICATION_STATUSES:
        raise HTTPException(
            status_code=422, detail=f"Status must be one of: {', '.join(APPLICATION_STATUSES)}"
        )
    application = (
        db.query(models.JobApplication)
        .filter(models.JobApplication.id == application_id)
        .first()
    )
    if not application:
        raise HTTPException(status_code=404, detail="Application not found")

    application.status = body.status
    application.hr_notes = clean(body.hr_notes)
    application.updated_at = datetime.utcnow()
    db.commit()
    return {"id": application.id, "status": application.status, "hr_notes": application.hr_notes}
