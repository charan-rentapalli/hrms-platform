import { useEffect, useState } from "react";
import {
  checkIn,
  checkOut,
  getMyAttendance,
  getTodayAttendance,
} from "../../services/AttendanceApi";
import type { MyAttendanceResponse, TodayResponse } from "../../types/Attendance";
import { formatHours, formatMinutes, formatTime } from "../../utils/format";

interface Props {
  token: string;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const STATUS_LABEL = {
  not_started: { text: "Not started", className: "pill pill-grey" },
  working: { text: "Working", className: "pill pill-green" },
  checked_out: { text: "On break / checked out", className: "pill pill-orange" },
};

export default function Attendance({ token }: Props) {
  const [today, setToday] = useState<TodayResponse | null>(null);
  const [history, setHistory] = useState<MyAttendanceResponse | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const [workMode, setWorkMode] = useState("Office");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([getTodayAttendance(token), getMyAttendance(token, month)])
      .then(([todayData, monthData]) => {
        if (!active) return;
        setToday(todayData);
        setHistory(monthData);
        setMessage("");
      })
      .catch((error) => {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Could not load attendance");
        }
      });

    return () => {
      active = false;
    };
  }, [token, month, reloadKey]);

  async function handleAction(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  const status = today?.status ?? "not_started";
  const label = STATUS_LABEL[status];

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Attendance</span>
          <h1>Attendance</h1>
          <p>Check in and out as often as you need. Breaks are the gaps between sessions.</p>
        </div>
      </div>

      {message && <p className="error-message">{message}</p>}

      <div className="employee-panel">
        <div className="panel-heading">
          <h2>Today</h2>
          <span className={label.className}>{label.text}</span>
        </div>

        <div className="tab-row">
          {status === "working" ? (
            <button
              className="primary-button"
              disabled={busy}
              onClick={() => handleAction(() => checkOut(token))}
            >
              Check Out (break or end of day)
            </button>
          ) : (
            <>
              <select value={workMode} onChange={(e) => setWorkMode(e.target.value)}>
                <option value="Office">Office</option>
                <option value="WFH">Home (WFH)</option>
              </select>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => handleAction(() => checkIn(token, workMode))}
              >
                {status === "not_started" ? "Check In" : "Resume Work (Check In)"}
              </button>
            </>
          )}
        </div>

        {today && today.session_count > 0 && (
          <>
            <p className="muted">
              First in <strong>{formatTime(today.first_check_in)}</strong> · Worked{" "}
              <strong>{formatHours(today.worked_hours)}</strong> · Breaks{" "}
              <strong>{formatMinutes(today.break_minutes)}</strong> · Sessions{" "}
              <strong>{today.session_count}</strong>
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>CHECK IN</th>
                    <th>CHECK OUT</th>
                    <th>DURATION</th>
                    <th>MODE</th>
                  </tr>
                </thead>
                <tbody>
                  {today.sessions.map((session) => (
                    <tr key={session.id}>
                      <td>{formatTime(session.check_in)}</td>
                      <td>{session.check_out ? formatTime(session.check_out) : "In progress"}</td>
                      <td>{formatHours(session.hours)}</td>
                      <td>{session.work_mode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="employee-panel" style={{ marginTop: 20 }}>
        <div className="panel-heading">
          <h2>Monthly history</h2>
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        </div>

        {history && (
          <>
            <p className="muted">
              Days present: <strong>{history.summary.days_present}</strong> · WFH days:{" "}
              <strong>{history.summary.wfh_days}</strong> · Total worked:{" "}
              <strong>{formatHours(history.summary.total_hours)}</strong>
              {history.summary.missed_checkouts > 0 && (
                <>
                  {" "}· Missed check-outs: <strong>{history.summary.missed_checkouts}</strong>
                </>
              )}
            </p>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>FIRST IN</th>
                    <th>LAST OUT</th>
                    <th>SESSIONS</th>
                    <th>BREAKS</th>
                    <th>WORKED</th>
                    <th>MODE</th>
                  </tr>
                </thead>
                <tbody>
                  {history.days.map((day) => (
                    <tr key={day.work_date}>
                      <td>
                        {day.work_date}
                        {day.corrected && (
                          <>
                            {" "}
                            <span className="pill pill-blue" title="HR updated this day's attendance">
                              Corrected by HR
                            </span>
                          </>
                        )}
                      </td>
                      <td>{formatTime(day.first_check_in)}</td>
                      <td>
                        {day.missed_checkout ? (
                          <span className="pill pill-red">Missed check-out</span>
                        ) : (
                          formatTime(day.last_check_out)
                        )}
                      </td>
                      <td>{day.session_count}</td>
                      <td>{formatMinutes(day.break_minutes)}</td>
                      <td>{formatHours(day.worked_hours)}</td>
                      <td>{day.work_mode}</td>
                    </tr>
                  ))}
                  {history.days.length === 0 && (
                    <tr>
                      <td colSpan={7}>No attendance recorded for this month.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
