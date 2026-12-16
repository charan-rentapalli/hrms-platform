import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import {
  applyToJob,
  getJobs,
  getMyApplications,
  referCandidate,
} from "../../services/HiringApi";
import type { Job, MyApplication } from "../../types/Hiring";
import { timeAgo } from "../../utils/time";

interface Props {
  token: string;
}

type Modal = { kind: "apply" | "refer"; job: Job } | null;

function blankToNull(value: string) {
  return value.trim() === "" ? null : value.trim();
}

function ApplyForm({
  job,
  token,
  onDone,
  onClose,
}: {
  job: Job;
  token: string;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const [phone, setPhone] = useState("");
  const [resume, setResume] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    try {
      await applyToJob(token, job.id, {
        phone: blankToNull(phone),
        resume_url: blankToNull(resume),
        note: blankToNull(note),
      });
      onDone(`You applied for ${job.title}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not apply");
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="employee-form">
        <div className="form-heading">
          <div>
            <h2>Apply: {job.title}</h2>
            <p>Your name and email are sent automatically.</p>
          </div>
          <button className="close-button" onClick={onClose}>×</button>
        </div>
        {error && <p className="error-message">{error}</p>}
        <div className="form-grid">
          <label>
            Phone (optional)
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            Resume link (optional)
            <input
              value={resume}
              placeholder="https://drive.google.com/…"
              onChange={(e) => setResume(e.target.value)}
            />
          </label>
          <label style={{ gridColumn: "1 / -1" }}>
            Why are you interested? (optional)
            <textarea rows={3} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <div className="form-actions">
          <button className="secondary-button" onClick={onClose}>Cancel</button>
          <button className="primary-button" onClick={submit}>Submit application</button>
        </div>
      </div>
    </div>
  );
}

function ReferForm({
  job,
  token,
  onDone,
  onClose,
}: {
  job: Job;
  token: string;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [resume, setResume] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function submit() {
    try {
      await referCandidate(token, job.id, {
        candidate_name: name,
        candidate_email: email,
        candidate_phone: blankToNull(phone),
        resume_url: blankToNull(resume),
        note: blankToNull(note),
      });
      onDone(`You referred ${name} for ${job.title}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit referral");
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="employee-form">
        <div className="form-heading">
          <div>
            <h2>Refer a candidate: {job.title}</h2>
            <p>HR will contact the candidate and you can track the status.</p>
          </div>
          <button className="close-button" onClick={onClose}>×</button>
        </div>
        {error && <p className="error-message">{error}</p>}
        <div className="form-grid">
          <label>
            Candidate name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Candidate email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Phone (optional)
            <input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label>
            Resume link (optional)
            <input
              value={resume}
              placeholder="https://drive.google.com/…"
              onChange={(e) => setResume(e.target.value)}
            />
          </label>
          <label style={{ gridColumn: "1 / -1" }}>
            How do you know them? (optional)
            <textarea rows={3} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>
        <div className="form-actions">
          <button className="secondary-button" onClick={onClose}>Cancel</button>
          <button
            className="primary-button"
            disabled={!name.trim() || !email.trim()}
            onClick={submit}
          >
            Submit referral
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Jobs({ token }: Props) {
  const [tab, setTab] = useState<"open" | "mine">("open");
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [mine, setMine] = useState<MyApplication[]>([]);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([getJobs(token), getMyApplications(token)])
      .then(([jobList, myList]) => {
        if (!active) return;
        setJobs(jobList);
        setMine(myList);
        setMessage("");
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load jobs");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  function finished(text: string) {
    setModal(null);
    setNotice(text);
    setReloadKey((key) => key + 1);
  }

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Hiring</span>
          <h1>Hiring</h1>
          <p>Apply for open roles in the company, or refer someone you know.</p>
        </div>
      </div>

      <div className="tab-row">
        <button className={tab === "open" ? "primary-button" : "secondary-button"} onClick={() => setTab("open")}>
          Open positions {jobs ? `(${jobs.length})` : ""}
        </button>
        <button className={tab === "mine" ? "primary-button" : "secondary-button"} onClick={() => setTab("mine")}>
          My applications & referrals {mine.length > 0 ? `(${mine.length})` : ""}
        </button>
      </div>

      {message && <p className="error-message">{message}</p>}
      {notice && <p className="notice">{notice}</p>}

      {tab === "open" && jobs && (
        <div className="feed">
          {jobs.length === 0 && (
            <div className="employee-panel">
              <p className="muted">There are no open positions right now. Check back soon!</p>
            </div>
          )}
          {jobs.map((job) => (
            <div key={job.id} className="employee-panel">
              <div className="panel-heading">
                <div>
                  <h2>{job.title}</h2>
                  <p>
                    {[job.department, job.location, job.employment_type, job.experience]
                      .filter(Boolean)
                      .join(" · ")}
                    {" · "}
                    {job.openings} opening{job.openings === 1 ? "" : "s"} · posted {timeAgo(job.created_at)}
                  </p>
                </div>
              </div>

              {expanded === job.id && (
                <div className="job-detail">
                  <h3>About the role</h3>
                  <p>{job.description}</p>
                  {job.requirements && (
                    <>
                      <h3>Requirements</h3>
                      <p>{job.requirements}</p>
                    </>
                  )}
                </div>
              )}

              <div className="tab-row" style={{ marginBottom: 0 }}>
                <button className="link-button" onClick={() => setExpanded(expanded === job.id ? null : job.id)}>
                  {expanded === job.id ? "Hide details" : "View details"}
                </button>
                {job.applied_by_me ? (
                  <span className="pill pill-green">✓ You applied</span>
                ) : (
                  <button className="primary-button" onClick={() => setModal({ kind: "apply", job })}>
                    Apply
                  </button>
                )}
                <button className="secondary-button" onClick={() => setModal({ kind: "refer", job })}>
                  Refer a candidate
                </button>
                {job.my_referrals > 0 && (
                  <span className="muted">You referred {job.my_referrals}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "mine" && (
        <div className="employee-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>TYPE</th>
                  <th>JOB</th>
                  <th>CANDIDATE</th>
                  <th>STATUS</th>
                  <th>SUBMITTED</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((a) => (
                  <tr key={a.id}>
                    <td><StatusPill value={a.kind} /></td>
                    <td>{a.job_title}</td>
                    <td>{a.candidate_name}</td>
                    <td><StatusPill value={a.status} /></td>
                    <td>{timeAgo(a.created_at)}</td>
                  </tr>
                ))}
                {mine.length === 0 && (
                  <tr>
                    <td colSpan={5}>You haven't applied or referred anyone yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal?.kind === "apply" && (
        <ApplyForm job={modal.job} token={token} onDone={finished} onClose={() => setModal(null)} />
      )}
      {modal?.kind === "refer" && (
        <ReferForm job={modal.job} token={token} onDone={finished} onClose={() => setModal(null)} />
      )}
    </section>
  );
}
