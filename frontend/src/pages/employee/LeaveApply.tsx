import { useEffect, useState } from "react";
import { applyForLeave, getLeaveFlow, getLeaveTypes } from "../../services/LeaveApi";
import type { LeaveType } from "../../types/Leave";

interface Props {
  token: string;
}

function dayCount(start: string, end: string) {
  if (!start || !end) return 0;
  const diff = (new Date(end).getTime() - new Date(start).getTime()) / 86_400_000;
  return diff >= 0 ? Math.round(diff) + 1 : 0;
}

export default function LeaveApply({ token }: Props) {
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[] | null>(null);
  const [reportsTo, setReportsTo] = useState<string | null>(null);
  const [leaveTypeId, setLeaveTypeId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([getLeaveTypes(token), getLeaveFlow(token)])
      .then(([types, flow]) => {
        if (!active) return;
        setLeaveTypes(types);
        setReportsTo(flow.reports_to);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Could not load leave options");
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (dayCount(startDate, endDate) === 0) {
      setError("End date cannot be before start date.");
      return;
    }

    try {
      setLoading(true);
      await applyForLeave(token, {
        leave_type_id: Number(leaveTypeId),
        start_date: startDate,
        end_date: endDate,
        reason,
      });
      setSuccess("Leave request submitted. You can track it under My Leave History.");
      setLeaveTypeId("");
      setStartDate("");
      setEndDate("");
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setLoading(false);
    }
  }

  const activeTypes = (leaveTypes ?? []).filter((type) => type.is_active);
  const days = dayCount(startDate, endDate);
  const selectedType = activeTypes.find((type) => String(type.id) === leaveTypeId);

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Leave</span>
          <h1>Apply for Leave</h1>
          <p>Submit a leave request for approval.</p>
        </div>
      </div>

      <div className="flow-note">
        {reportsTo ? (
          <>
            Your request goes to <strong>{reportsTo}</strong> (your reporting person) for a
            recommendation, then to <strong>HR for the final decision</strong>.
          </>
        ) : (
          <>
            No reporting person is assigned to you yet, so your request goes straight to{" "}
            <strong>HR for the final decision</strong>.
          </>
        )}
      </div>

      {error && <p className="error-message">{error}</p>}
      {success && <p className="notice">{success}</p>}

      {leaveTypes && activeTypes.length === 0 && (
        <div className="warning-box">
          No leave types are set up yet. Please ask HR to add them under Leave Types.
        </div>
      )}

      <div className="employee-panel">
        <form className="plain-form" onSubmit={handleSubmit}>
          <label className="full">
            Leave type
            <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} required>
              <option value="">Select leave type</option>
              {activeTypes.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name} ({type.code}) · {type.is_paid ? "Paid" : "Unpaid"}
                </option>
              ))}
            </select>
          </label>

          <label>
            From
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </label>
          <label>
            To
            <input
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </label>

          {days > 0 && (
            <p className="muted full" style={{ margin: 0 }}>
              {days} day{days === 1 ? "" : "s"} requested
              {selectedType && !selectedType.is_paid && " (unpaid: salary is deducted for these days)"}
            </p>
          )}

          <label className="full">
            Reason
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why do you need this leave?"
              required
            />
          </label>

          <div className="full">
            <button className="primary-button" type="submit" disabled={loading || activeTypes.length === 0}>
              {loading ? "Submitting..." : "Submit request"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
