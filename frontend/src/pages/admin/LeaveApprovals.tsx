import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import { getLeaveReviewQueue, reviewAsHR } from "../../services/LeaveApi";
import type { LeaveApplication } from "../../types/Leave";

interface Props {
  token: string;
}

export default function LeaveApprovals({ token }: Props) {
  const [applications, setApplications] = useState<LeaveApplication[] | null>(null);
  const [filter, setFilter] = useState<"pending" | "all">("pending");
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
      const result = await reviewAsHR(token, id, { decision, remarks: remarks[id] || "" });
      setNotice(result.message || "Decision saved.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed");
    } finally {
      setBusyId(null);
    }
  }

  const visible = (applications ?? []).filter((a) => filter === "all" || a.hr_status === "Pending");
  const pendingCount = (applications ?? []).filter((a) => a.hr_status === "Pending").length;

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Leave</span>
          <h1>Leave Approvals</h1>
          <p>You make the final decision. The reporting person's recommendation is shown for each request.</p>
        </div>
      </div>

      <div className="tab-row">
        <button className={filter === "pending" ? "primary-button" : "secondary-button"} onClick={() => setFilter("pending")}>
          Needs decision ({pendingCount})
        </button>
        <button className={filter === "all" ? "primary-button" : "secondary-button"} onClick={() => setFilter("all")}>
          All requests
        </button>
      </div>

      {message && <p className="error-message">{message}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="feed">
        {applications && visible.length === 0 && (
          <div className="employee-panel">
            <p className="muted">
              {filter === "pending" ? "No requests are waiting for a decision." : "No leave requests yet."}
            </p>
          </div>
        )}

        {visible.map((a) => (
          <div key={a.id} className="employee-panel leave-card">
            <div className="panel-heading">
              <div>
                <h2>{a.employee_name}</h2>
                <p>{a.employee_code}</p>
              </div>
              <StatusPill value={a.status} />
            </div>

            <div className="meta">
              <strong>{a.leave_type_name}</strong>
              <span>
                {a.start_date}
                {a.end_date !== a.start_date && <> → {a.end_date}</>} · {a.days} day
                {a.days === 1 ? "" : "s"}
              </span>
              <span className={`pill ${a.is_paid ? "pill-green" : "pill-grey"}`}>
                {a.is_paid ? "Paid" : "Unpaid"}
              </span>
            </div>

            <p style={{ margin: 0, fontSize: 13 }}>{a.reason}</p>

            <div className="decision-line">
              {a.reviewer_name ? (
                <>
                  Reporting person <strong>{a.reviewer_name}</strong>: <StatusPill value={a.team_lead_status} />
                  {a.team_lead_remarks && <> · “{a.team_lead_remarks}”</>}
                </>
              ) : (
                <span className="muted">No reporting person assigned.</span>
              )}
            </div>

            {a.hr_status === "Pending" ? (
              <>
                <textarea
                  placeholder="Remarks (optional)"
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
              </>
            ) : (
              <div className="decision-line">
                HR decision: <StatusPill value={a.hr_status} />
                {a.hr_remarks && <> · “{a.hr_remarks}”</>}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
