
import { useEffect, useState } from "react";
import { getMyLeaves } from "../../services/LeaveApi";
import type { LeaveApplication } from "../../types/Leave";

interface Props {
  token: string;
}

export default function MyLeaves({ token }: Props) {
  const [leaves, setLeaves] = useState<LeaveApplication[]>([]);
  const [message, setMessage] = useState("Loading leave history...");

  useEffect(() => {
    getMyLeaves(token)
      .then((data) => {
        setLeaves(data);
        setMessage(data.length ? "" : "No leave applications found.");
      })
      .catch((error) => setMessage(error.message));
  }, [token]);

  return (
    <div>
      <h2>My Leave History</h2>

      {message && <p>{message}</p>}

      {leaves.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Leave Type</th>
              <th>From</th>
              <th>To</th>
              <th>Team Lead</th>
              <th>HR</th>
              <th>Final Status</th>
            </tr>
          </thead>
          <tbody>
            {leaves.map((leave) => (
              <tr key={leave.id}>
                <td>{leave.leave_type_id}</td>
                <td>{leave.start_date}</td>
                <td>{leave.end_date}</td>
                <td>{leave.team_lead_status}</td>
                <td>{leave.hr_status}</td>
                <td>{leave.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
