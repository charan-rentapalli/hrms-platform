import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import { getMyLeaves } from "../../services/LeaveApi";
import type { LeaveApplication } from "../../types/Leave";
import { timeAgo } from "../../utils/time";

interface Props {
  token: string;
}

export default function MyLeaves({ token }: Props) {
  const [leaves, setLeaves] = useState<LeaveApplication[] | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    getMyLeaves(token)
      .then((data) => active && setLeaves(data))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load leave history");
      });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Leave</span>
          <h1>My Leave History</h1>
          <p>Track your requests. HR gives the final decision.</p>
        </div>
      </div>

      {message && <p className="error-message">{message}</p>}

      <div className="employee-panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>LEAVE</th>
                <th>DATES</th>
                <th>REPORTING PERSON</th>
                <th>HR</th>
                <th>FINAL</th>
                <th>APPLIED</th>
              </tr>
            </thead>
            <tbody>
              {leaves?.map((leave) => (
                <tr key={leave.id}>
                  <td>
                    <strong>{leave.leave_type_name ?? `Type #${leave.leave_type_id}`}</strong>
                    <br />
                    <small>
                      {leave.days} day{leave.days === 1 ? "" : "s"}
                      {leave.is_paid === false ? " · unpaid" : ""}
                    </small>
                  </td>
                  <td>
                    {leave.start_date}
                    {leave.end_date !== leave.start_date && <> → {leave.end_date}</>}
                    <br />
                    <small>{leave.reason}</small>
                  </td>
                  <td>
                    {leave.reviewer_name ? (
                      <>
                        <StatusPill value={leave.team_lead_status} />
                        <br />
                        <small>{leave.reviewer_name}</small>
                        {leave.team_lead_remarks && (
                          <>
                            <br />
                            <small>“{leave.team_lead_remarks}”</small>
                          </>
                        )}
                      </>
                    ) : (
                      <small>None assigned</small>
                    )}
                  </td>
                  <td>
                    <StatusPill value={leave.hr_status} />
                    {leave.hr_remarks && (
                      <>
                        <br />
                        <small>“{leave.hr_remarks}”</small>
                      </>
                    )}
                  </td>
                  <td>
                    <StatusPill value={leave.status} />
                  </td>
                  <td>{timeAgo(leave.applied_at + "Z")}</td>
                </tr>
              ))}
              {leaves && leaves.length === 0 && (
                <tr>
                  <td colSpan={6}>You haven't applied for any leave yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
