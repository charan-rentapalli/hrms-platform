import { useEffect, useState } from "react";
import { getDailyAttendance, getMonthlySummary } from "../../services/AttendanceApi";
import type { DailyResponse, SummaryResponse } from "../../types/Attendance";
import AttendanceCorrections from "./AttendanceCorrections";
import { formatHours, formatMinutes, formatTime } from "../../utils/format";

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

export default function AttendanceOverview({ token }: Props) {
  const [tab, setTab] = useState<"daily" | "monthly" | "corrections">("daily");
  const [day, setDay] = useState(todayString());
  const [month, setMonth] = useState(todayString().slice(0, 7));
  const [daily, setDaily] = useState<DailyResponse | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (tab === "corrections") return;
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

      <div className="tab-row">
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
        <button
          className={tab === "corrections" ? "primary-button" : "secondary-button"}
          onClick={() => setTab("corrections")}
        >
          Corrections
        </button>
        {tab === "corrections" ? null : tab === "daily" ? (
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

      {tab === "corrections" && <AttendanceCorrections token={token} />}

      {message && tab !== "corrections" && <p className="error-message">{message}</p>}

      {tab === "daily" && daily && (
        <div className="employee-panel">
          <p className="muted">
            Present: <strong>{daily.totals.present}</strong> · On leave:{" "}
            <strong>{daily.totals.on_leave}</strong> · Absent:{" "}
            <strong>{daily.totals.absent}</strong>
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>EMPLOYEE ID</th>
                  <th>NAME</th>
                  <th>STATUS</th>
                  <th>FIRST IN</th>
                  <th>LAST OUT</th>
                  <th>SESSIONS</th>
                  <th>BREAKS</th>
                  <th>WORKED</th>
                  <th>MODE</th>
                </tr>
              </thead>
              <tbody>
                {daily.rows.map((row) => (
                  <tr key={row.employee_id}>
                    <td>{row.employee_code}</td>
                    <td>{row.name}</td>
                    <td>
                      {row.working_now ? (
                        <span className="pill pill-green">Working now</span>
                      ) : (
                        <span
                          className={
                            row.status === "Present"
                              ? "pill pill-blue"
                              : row.status === "On Leave"
                                ? "pill pill-orange"
                                : "pill pill-red"
                          }
                        >
                          {row.status}
                        </span>
                      )}
                    </td>
                    <td>{formatTime(row.first_check_in)}</td>
                    <td>{formatTime(row.last_check_out)}</td>
                    <td>{row.session_count || "—"}</td>
                    <td>{formatMinutes(row.break_minutes)}</td>
                    <td>{formatHours(row.worked_hours)}</td>
                    <td>{row.work_mode ?? "—"}</td>
                  </tr>
                ))}
                {daily.rows.length === 0 && (
                  <tr>
                    <td colSpan={9}>No active employees found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "monthly" && summary && (
        <div className="employee-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>EMPLOYEE ID</th>
                  <th>NAME</th>
                  <th>DAYS PRESENT</th>
                  <th>WFH DAYS</th>
                  <th>TOTAL WORKED</th>
                  <th>MISSED CHECK-OUTS</th>
                </tr>
              </thead>
              <tbody>
                {summary.rows.map((row) => (
                  <tr key={row.employee_id}>
                    <td>{row.employee_code}</td>
                    <td>{row.name}</td>
                    <td>{row.days_present}</td>
                    <td>{row.wfh_days}</td>
                    <td>{formatHours(row.total_hours)}</td>
                    <td>{row.missed_checkouts || "—"}</td>
                  </tr>
                ))}
                {summary.rows.length === 0 && (
                  <tr>
                    <td colSpan={6}>No active employees found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
