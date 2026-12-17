import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import { getLeaveReviewQueue, reviewAsTeamLead } from "../../services/LeaveApi";
import type { LeaveApplication } from "../../types/Leave";

interface Props {
  token: string;
}

export default function LeaveReviews({ token }: Props) {
  const [applications, setApplications] = useState<LeaveApplication[] | null>(null);
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getLeaveReviewQueue(token)
      .then((data) => active && setApplications(data))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load requests");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  async function review(id: number, decision: "Approve" | "Reject") {
    setBusyId(id);
    setMessage("");
    setNotice("");
    try {
      await reviewAsTeamLead(token, id, { decision, remarks: remarks[id] || "" });
      setNotice("Your recommendation was sent to HR for the final decision.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed");
    } finally {
      setBusyId(null);
    }
  }

  const waiting = applications?.filter((a) => a.team_lead_status === "Pending" && a.hr_status === "Pending") ?? [];
  const others = applications?.filter((a) => !waiting.includes(a)) ?? [];

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Leave</span>
          <h1>Team Leave Requests</h1>
          <p>Approve or reject your team's requests. HR makes the final decision.</p>
        </div>
      </div>

      {message && <p className="error-message">{message}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="feed">
        {applications && waiting.length === 0 && (
          <div className="employee-panel">
            <p className="muted">No requests are waiting for your review.</p>
          </div>
        )}

        {waiting.map((a) => (
          <div key={a.id} className="employee-panel leave-card">
            <div className="panel-heading">
              <div>
                <h2>{a.employee_name}</h2>
                <p>{a.employee_code}</p>
              </div>
              <StatusPill value="Pending" />
            </div>
            <div className="meta">
              <strong>{a.leave_type_name}</strong>
              <span>
                {a.start_date}
                {a.end_date !== a.start_date && <> → {a.end_date}</>} · {a.days} day
                {a.days === 1 ? "" : "s"}
              </span>
              {a.is_paid === false && <span className="pill pill-grey">Unpaid</span>}
            </div>
            <p style={{ margin: 0, fontSize: 13 }}>{a.reason}</p>
            <textarea
              placeholder="Remarks for HR (optional)"
              value={remarks[a.id] || ""}
              onChange={(e) => setRemarks((current) => ({ ...current, [a.id]: e.target.value }))}
            />
            <div className="tab-row" style={{ margin: 0 }}>
              <button className="primary-button" disabled={busyId !== null} onClick={() => review(a.id, "Approve")}>
                Approve
              </button>
              <button className="reject-button" disabled={busyId !== null} onClick={() => review(a.id, "Reject")}>
                Reject
              </button>
            </div>
          </div>
        ))}

        {others.length > 0 && <h3 style={{ margin: "10px 0 0", fontSize: 13 }}>Already reviewed</h3>}
        {others.map((a) => (
          <div key={a.id} className="employee-panel leave-card">
            <div className="panel-heading">
              <div>
                <h2>{a.employee_name}</h2>
                <p>
                  {a.leave_type_name} · {a.start_date}
                  {a.end_date !== a.start_date && <> → {a.end_date}</>} · {a.days} day
                  {a.days === 1 ? "" : "s"}
                </p>
              </div>
              <StatusPill value={a.status} />
            </div>
            <div className="decision-line">
              Your recommendation: <StatusPill value={a.team_lead_status} /> · HR decision:{" "}
              <StatusPill value={a.hr_status} />
              {a.hr_remarks && <> · “{a.hr_remarks}”</>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
