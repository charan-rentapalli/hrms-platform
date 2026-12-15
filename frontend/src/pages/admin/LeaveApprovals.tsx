
import { useEffect, useState } from "react";
import { getLeaveReviewQueue, reviewAsHR } from "../../services/LeaveApi";
import type { LeaveApplication } from "../../types/Leave";

interface Props {
  token: string;
}

export default function LeaveApprovals({ token }: Props) {
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [message, setMessage] = useState("Loading applications...");

  async function loadApplications() {
    try {
      const data = await getLeaveReviewQueue(token);
      setApplications(data);
      setMessage(data.length ? "" : "No leave applications found.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load applications.");
    }
  }

  useEffect(() => {
    loadApplications();
  }, [token]);

  async function handleReview(id: number, decision: "Approve" | "Reject") {
    try {
      setLoadingId(id);
      setMessage("");

      const result = await reviewAsHR(token, id, {
        decision,
        remarks: remarks[id] || "",
      });

      setMessage(result.message || "HR decision submitted.");
      await loadApplications();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review failed.");
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <div>
      <h2>HR Leave Approvals</h2>

      {message && <p>{message}</p>}

      {applications.map((application) => (
        <div key={application.id} className="leave-review-card">
          <h3>Application #{application.id}</h3>
          <p>Employee ID: {application.employee_id}</p>
          <p>Leave Type ID: {application.leave_type_id}</p>
          <p>From: {application.start_date}</p>
          <p>To: {application.end_date}</p>
          <p>Reason: {application.reason}</p>
          <p>Team Lead Decision: {application.team_lead_status}</p>
          <p>HR Status: {application.hr_status}</p>

          {application.hr_status === "Pending" && (
            <>
              <textarea
                placeholder="Enter HR remarks (optional)"
                value={remarks[application.id] || ""}
                onChange={(e) =>
                  setRemarks((current) => ({
                    ...current,
                    [application.id]: e.target.value,
                  }))
                }
              />

              <button
                disabled={loadingId !== null}
                onClick={() => handleReview(application.id, "Approve")}
              >
                {loadingId === application.id ? "Processing..." : "Final Approve"}
              </button>

              <button
                disabled={loadingId !== null}
                onClick={() => handleReview(application.id, "Reject")}
              >
                Final Reject
              </button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
