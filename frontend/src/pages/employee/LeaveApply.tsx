
import { useEffect, useState } from "react";
import { applyForLeave, getLeaveTypes } from "../../services/LeaveApi";
import type { LeaveType } from "../../types/Leave";

interface Props {
  token: string;
}

export default function LeaveApply({ token }: Props) {
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getLeaveTypes(token)
      .then((data) => setLeaveTypes(data))
      .catch((error) => setMessage(error.message));
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");

    if (new Date(endDate) < new Date(startDate)) {
      setMessage("End date cannot be before start date.");
      return;
    }

    try {
      setLoading(true);

      const result = await applyForLeave(token, {
        leave_type_id: Number(leaveTypeId),
        start_date: startDate,
        end_date: endDate,
        reason,
      });

      setMessage(result.message || "Leave application submitted successfully.");
      setLeaveTypeId("");
      setStartDate("");
      setEndDate("");
      setReason("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Submission failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2>Apply for Leave</h2>

      <form onSubmit={handleSubmit}>
        <label>Leave Type</label>
        <select
          value={leaveTypeId}
          onChange={(e) => setLeaveTypeId(e.target.value)}
          required
        >
          <option value="">Select leave type</option>
          {leaveTypes
            .filter((type) => type.is_active)
            .map((type) => (
              <option key={type.id} value={type.id}>
                {type.name} ({type.code})
              </option>
            ))}
        </select>

        <label>Start Date</label>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          required
        />

        <label>End Date</label>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          min={startDate}
          required
        />

        <label>Reason</label>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Enter the reason for your leave"
          required
        />

        <button type="submit" disabled={loading}>
          {loading ? "Submitting..." : "Submit Application"}
        </button>
      </form>

      {message && <p>{message}</p>}
    </div>
  );
}

