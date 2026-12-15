import { useEffect, useState } from "react";
import {
  checkIn,
  checkOut,
  getMyAttendance,
  getTodayAttendance,
} from "../../services/AttendanceApi";
import type {
  AttendanceRecord,
  MyAttendanceResponse,
} from "../../types/Attendance";

interface Props {
  token: string;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Attendance({ token }: Props) {
  const [today, setToday] = useState<AttendanceRecord | null>(null);
  const [history, setHistory] = useState<MyAttendanceResponse | null>(null);
  const [month, setMonth] = useState(currentMonth());
  const [workMode, setWorkMode] = useState("Office");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([getTodayAttendance(token), getMyAttendance(token, month)])
      .then(([todayRecord, monthData]) => {
        if (!active) return;
        setToday(todayRecord);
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

  const checkedIn = today !== null;
  const checkedOut = today?.check_out != null;

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Attendance</span>
          <h1>Attendance</h1>
          <p>Check in and out, and review your attendance history.</p>
        </div>
      </div>

      {message && <p className="error-message">{message}</p>}

      <div className="employee-panel">
        <h2>Today</h2>
        {!checkedIn && (
          <p>
            <label>
              Working from{" "}
              <select value={workMode} onChange={(e) => setWorkMode(e.target.value)}>
                <option value="Office">Office</option>
                <option value="WFH">Home (WFH)</option>
              </select>
            </label>{" "}
            <button
              className="primary-button"
              disabled={busy}
              onClick={() => handleAction(() => checkIn(token, workMode))}
            >
              Check In
            </button>
          </p>
        )}
        {checkedIn && (
          <>
            <p>
              Checked in at <strong>{formatTime(today.check_in)}</strong> ({today.work_mode})
            </p>
            {checkedOut ? (
              <p>
                Checked out at <strong>{formatTime(today.check_out)}</strong>
                {today.hours_worked !== null && <> — {today.hours_worked} hours worked</>}
              </p>
            ) : (
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => handleAction(() => checkOut(token))}
              >
                Check Out
              </button>
            )}
          </>
        )}
      </div>

      <div className="employee-panel">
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
            <p>
              Days present: <strong>{history.summary.days_present}</strong> · WFH days:{" "}
              <strong>{history.summary.wfh_days}</strong> · Total hours:{" "}
              <strong>{history.summary.total_hours}</strong>
              {history.summary.missed_checkouts > 0 && (
                <> · Missed check-outs: <strong>{history.summary.missed_checkouts}</strong></>
              )}
            </p>

            <div className="employee-table">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Check in</th>
                    <th>Check out</th>
                    <th>Mode</th>
                    <th>Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {history.records.map((record) => (
                    <tr key={record.id}>
                      <td>{record.work_date}</td>
                      <td>{formatTime(record.check_in)}</td>
                      <td>{formatTime(record.check_out)}</td>
                      <td>{record.work_mode}</td>
                      <td>{record.hours_worked ?? "—"}</td>
                    </tr>
                  ))}
                  {history.records.length === 0 && (
                    <tr>
                      <td colSpan={5}>No attendance recorded for this month.</td>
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
