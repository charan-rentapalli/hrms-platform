import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import {
  createJob,
  getApplications,
  getHiringMeta,
  getJobs,
  updateApplication,
  updateJob,
} from "../../services/HiringApi";
import type { Application, HiringMeta, Job, JobInput } from "../../types/Hiring";
import { timeAgo } from "../../utils/time";

interface Props {
  token: string;
}

interface JobForm {
  title: string;
  department: string;
  location: string;
  employment_type: string;
  experience: string;
  openings: string;
  description: string;
  requirements: string;
  status: "Open" | "Closed";
}

const EMPTY_FORM: JobForm = {
  title: "",
  department: "",
  location: "",
  employment_type: "Full-time",
  experience: "",
  openings: "1",
  description: "",
  requirements: "",
  status: "Open",
};

function toJobInput(form: JobForm): JobInput {
  const orNull = (v: string) => (v.trim() === "" ? null : v.trim());
  return {
    title: form.title.trim(),
    department: orNull(form.department),
    location: orNull(form.location),
    employment_type: form.employment_type,
    experience: orNull(form.experience),
    openings: Math.max(1, Number(form.openings) || 1),
    description: form.description.trim(),
    requirements: orNull(form.requirements),
    status: form.status,
  };
}

function fromJob(job: Job): JobForm {
  return {
    title: job.title,
    department: job.department ?? "",
    location: job.location ?? "",
    employment_type: job.employment_type,
    experience: job.experience ?? "",
    openings: String(job.openings),
    description: job.description,
    requirements: job.requirements ?? "",
    status: job.status,
  };
}

function ReviewPanel({
  application,
  statuses,
  token,
  onSaved,
}: {
  application: Application;
  statuses: string[];
  token: string;
  onSaved: () => void;
}) {
  const [status, setStatus] = useState(application.status);
  const [notes, setNotes] = useState(application.hr_notes ?? "");
  const [message, setMessage] = useState("");

  async function save() {
    try {
      await updateApplication(token, application.id, status, notes.trim() === "" ? null : notes.trim());
      setMessage("");
      onSaved();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save");
    }
  }

  return (
    <div className="employee-panel" style={{ marginTop: 20 }}>
      <div className="panel-heading">
        <div>
          <h2>{application.candidate_name}</h2>
          <p>
            {application.job_title} ·{" "}
            {application.kind === "Referral"
              ? `Referred by ${application.submitted_by}`
              : "Internal application"}
          </p>
        </div>
        <StatusPill value={application.kind} />
      </div>

      <p className="muted">
        <a href={`mailto:${application.candidate_email}`}>{application.candidate_email}</a>
        {application.candidate_phone && <> · {application.candidate_phone}</>}
        {application.resume_url && (
          <>
            {" · "}
            <a href={application.resume_url} target="_blank" rel="noreferrer">
              Resume
            </a>
          </>
        )}
      </p>
      {application.note && <p>“{application.note}”</p>}

      {message && <p className="error-message">{message}</p>}

      <div className="inline-form">
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {statuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label style={{ flex: 1, minWidth: 220 }}>
          HR notes (only HR can see these)
          <input value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <button className="primary-button" onClick={save}>Save</button>
      </div>
    </div>
  );
}

export default function Hiring({ token }: Props) {
  const [tab, setTab] = useState<"jobs" | "applications">("jobs");
  const [meta, setMeta] = useState<HiringMeta | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [jobFilter, setJobFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Job | "new" | null>(null);
  const [form, setForm] = useState<JobForm>(EMPTY_FORM);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getHiringMeta(token),
      getJobs(token),
      getApplications(
        token,
        jobFilter ? Number(jobFilter) : undefined,
        statusFilter || undefined,
        kindFilter || undefined,
      ),
    ])
      .then(([metaData, jobList, applicationList]) => {
        if (!active) return;
        setMeta(metaData);
        setJobs(jobList);
        setApplications(applicationList);
        setMessage("");
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load hiring data");
      });
    return () => {
      active = false;
    };
  }, [token, jobFilter, statusFilter, kindFilter, reloadKey]);

  function openEditor(job: Job | "new") {
    setEditing(job);
    setForm(job === "new" ? EMPTY_FORM : fromJob(job));
    setFormError("");
  }

  async function saveJob() {
    if (!editing) return;
    try {
      const body = toJobInput(form);
      if (editing === "new") await createJob(token, body);
      else await updateJob(token, editing.id, body);
      setEditing(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save the job");
    }
  }

  async function toggleStatus(job: Job) {
    try {
      await updateJob(token, job.id, {
        ...toJobInput(fromJob(job)),
        status: job.status === "Open" ? "Closed" : "Open",
      });
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update the job");
    }
  }

  function setField<K extends keyof JobForm>(key: K, value: JobForm[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const selected = applications.find((a) => a.id === selectedId) ?? null;

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Hiring</span>
          <h1>Hiring</h1>
          <p>Post jobs, then review applications and employee referrals.</p>
        </div>
        <button className="primary-button" onClick={() => openEditor("new")}>
          + Post a job
        </button>
      </div>

      <div className="tab-row">
        <button className={tab === "jobs" ? "primary-button" : "secondary-button"} onClick={() => setTab("jobs")}>
          Jobs
        </button>
        <button
          className={tab === "applications" ? "primary-button" : "secondary-button"}
          onClick={() => setTab("applications")}
        >
          Applications & referrals
        </button>
      </div>

      {message && <p className="error-message">{message}</p>}

      {tab === "jobs" && (
        <div className="employee-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>JOB</th>
                  <th>DEPARTMENT</th>
                  <th>LOCATION</th>
                  <th className="num">OPENINGS</th>
                  <th className="num">APPLICATIONS</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id}>
                    <td>
                      <strong>{job.title}</strong>
                      <br />
                      <small>
                        {job.employment_type} · posted {timeAgo(job.created_at)}
                      </small>
                    </td>
                    <td>{job.department ?? "—"}</td>
                    <td>{job.location ?? "—"}</td>
                    <td className="num">{job.openings}</td>
                    <td className="num">
                      <button
                        className="link-button"
                        onClick={() => {
                          setJobFilter(String(job.id));
                          setTab("applications");
                        }}
                      >
                        {job.application_count ?? 0}
                      </button>
                    </td>
                    <td><StatusPill value={job.status} /></td>
                    <td>
                      <button className="link-button" onClick={() => openEditor(job)}>Edit</button>{" "}
                      <button className="link-button" onClick={() => toggleStatus(job)}>
                        {job.status === "Open" ? "Close" : "Reopen"}
                      </button>
                    </td>
                  </tr>
                ))}
                {jobs.length === 0 && (
                  <tr>
                    <td colSpan={7}>No jobs posted yet. Click “Post a job” to add one.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "applications" && (
        <>
          <div className="tab-row" style={{ marginTop: 0 }}>
            <select value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
              <option value="">All jobs</option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>{job.title}</option>
              ))}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {meta?.application_statuses.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
              <option value="">Applied + Referred</option>
              <option value="Applied">Applied</option>
              <option value="Referral">Referred</option>
            </select>
          </div>

          <div className="employee-panel">
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>CANDIDATE</th>
                    <th>JOB</th>
                    <th>TYPE</th>
                    <th>SUBMITTED BY</th>
                    <th>STATUS</th>
                    <th>WHEN</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {applications.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>{a.candidate_name}</strong>
                        <br />
                        <small>{a.candidate_email}</small>
                      </td>
                      <td>{a.job_title}</td>
                      <td><StatusPill value={a.kind} /></td>
                      <td>{a.submitted_by}</td>
                      <td><StatusPill value={a.status} /></td>
                      <td>{timeAgo(a.created_at)}</td>
                      <td>
                        <button className="link-button" onClick={() => setSelectedId(a.id)}>Review</button>
                      </td>
                    </tr>
                  ))}
                  {applications.length === 0 && (
                    <tr>
                      <td colSpan={7}>No applications match these filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {selected && meta && (
            <ReviewPanel
              key={`${selected.id}-${selected.status}-${selected.hr_notes}`}
              application={selected}
              statuses={meta.application_statuses}
              token={token}
              onSaved={() => setReloadKey((key) => key + 1)}
            />
          )}
        </>
      )}

      {editing && (
        <div className="modal-backdrop">
          <div className="employee-form">
            <div className="form-heading">
              <div>
                <h2>{editing === "new" ? "Post a job" : "Edit job"}</h2>
                <p>Employees can see open jobs, apply, and refer candidates.</p>
              </div>
              <button className="close-button" onClick={() => setEditing(null)}>×</button>
            </div>

            {formError && <p className="error-message">{formError}</p>}

            <div className="form-grid">
              <label style={{ gridColumn: "1 / -1" }}>
                Job title
                <input value={form.title} maxLength={150} onChange={(e) => setField("title", e.target.value)} />
              </label>
              <label>
                Department
                <input value={form.department} onChange={(e) => setField("department", e.target.value)} />
              </label>
              <label>
                Location
                <input value={form.location} onChange={(e) => setField("location", e.target.value)} />
              </label>
              <label>
                Employment type
                <select value={form.employment_type} onChange={(e) => setField("employment_type", e.target.value)}>
                  {(meta?.employment_types ?? ["Full-time"]).map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label>
                Experience
                <input
                  value={form.experience}
                  placeholder="e.g. 2-4 years"
                  onChange={(e) => setField("experience", e.target.value)}
                />
              </label>
              <label>
                Openings
                <input type="number" min={1} value={form.openings} onChange={(e) => setField("openings", e.target.value)} />
              </label>
              <label>
                Status
                <select value={form.status} onChange={(e) => setField("status", e.target.value as "Open" | "Closed")}>
                  <option value="Open">Open</option>
                  <option value="Closed">Closed</option>
                </select>
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Description
                <textarea rows={4} value={form.description} maxLength={5000} onChange={(e) => setField("description", e.target.value)} />
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Requirements (optional)
                <textarea rows={3} value={form.requirements} maxLength={3000} onChange={(e) => setField("requirements", e.target.value)} />
              </label>
            </div>

            <div className="form-actions">
              <button className="secondary-button" onClick={() => setEditing(null)}>Cancel</button>
              <button
                className="primary-button"
                disabled={!form.title.trim() || !form.description.trim()}
                onClick={saveJob}
              >
                {editing === "new" ? "Post job" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
