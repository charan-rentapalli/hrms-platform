import { useEffect, useState } from "react";
import {
  getDailyAttendance,
  getMonthlySummary,
} from "../../services/AttendanceApi";
import type { DailyResponse, SummaryResponse } from "../../types/Attendance";

interface Props {
  token: string;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formatTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AttendanceOverview({ token }: Props) {
  const [tab, setTab] = useState<"daily" | "monthly">("daily");
  const [day, setDay] = useState(todayString());
  const [month, setMonth] = useState(todayString().slice(0, 7));
  const [daily, setDaily] = useState<DailyResponse | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    const load =
      tab === "daily"
        ? getDailyAttendance(token, day).then((data) => active && setDaily(data))
        : getMonthlySummary(token, month).then((data) => active && setSummary(data));

    load
      .then(() => active && setMessage(""))
      .catch((error) => {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Could not load attendance");
        }
      });

    return () => {
      active = false;
    };
  }, [token, tab, day, month]);

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Attendance</span>
          <h1>Attendance</h1>
          <p>See who is present, absent or on leave, and monthly totals.</p>
        </div>
      </div>

      <div className="actions">
        <button
          className={tab === "daily" ? "primary-button" : "secondary-button"}
          onClick={() => setTab("daily")}
        >
          Daily
        </button>
        <button
          className={tab === "monthly" ? "primary-button" : "secondary-button"}
          onClick={() => setTab("monthly")}
        >
          Monthly summary
        </button>
        {tab === "daily" ? (
          <input
            type="date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
        ) : (
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        )}
      </div>

      {message && <p className="error-message">{message}</p>}

      {tab === "daily" && daily && (
        <>
          <p>
            Present: <strong>{daily.totals.present}</strong> · On leave:{" "}
            <strong>{daily.totals.on_leave}</strong> · Absent:{" "}
            <strong>{daily.totals.absent}</strong>
          </p>
          <div className="employee-table">
            <table>
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Check in</th>
                  <th>Check out</th>
                  <th>Mode</th>
                  <th>Hours</th>
                </tr>
              </thead>
              <tbody>
                {daily.rows.map((row) => (
                  <tr key={row.employee_id}>
                    <td>{row.employee_code}</td>
                    <td>{row.name}</td>
                    <td>{row.status}</td>
                    <td>{formatTime(row.check_in)}</td>
                    <td>{formatTime(row.check_out)}</td>
                    <td>{row.work_mode ?? "—"}</td>
                    <td>{row.hours_worked ?? "—"}</td>
                  </tr>
                ))}
                {daily.rows.length === 0 && (
                  <tr>
                    <td colSpan={7}>No active employees found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "monthly" && summary && (
        <div className="employee-table">
          <table>
            <thead>
              <tr>
                <th>Employee ID</th>
                <th>Name</th>
                <th>Days present</th>
                <th>WFH days</th>
                <th>Total hours</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => (
                <tr key={row.employee_id}>
                  <td>{row.employee_code}</td>
                  <td>{row.name}</td>
                  <td>{row.days_present}</td>
                  <td>{row.wfh_days}</td>
                  <td>{row.total_hours}</td>
                </tr>
              ))}
              {summary.rows.length === 0 && (
                <tr>
                  <td colSpan={5}>No active employees found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
