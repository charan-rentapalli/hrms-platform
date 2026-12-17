import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import {
  addSession,
  deleteSession,
  editSession,
  getCorrections,
  getEmployeeMonth,
  getMissedCheckouts,
} from "../../services/AttendanceApi";
import { getDirectory } from "../../services/DirectoryApi";
import type {
  AttendanceSession,
  Correction,
  DaySummary,
  EmployeeMonthResponse,
  MissedRow,
  SessionSnapshot,
} from "../../types/Attendance";
import type { DirectoryPerson } from "../../types/Directory";
import { formatHours, formatMinutes } from "../../utils/format";
import { timeAgo } from "../../utils/time";

interface Props {
  token: string;
}

type Modal =
  | { mode: "add"; date: string }
  | { mode: "edit"; session: AttendanceSession; date: string }
  | { mode: "delete"; session: AttendanceSession; date: string }
  | null;

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function today() {
  const now = new Date();
  return `${currentMonth()}-${String(now.getDate()).padStart(2, "0")}`;
}

const hhmm = (iso: string | null) => (iso ? iso.slice(11, 16) : "");

function describe(snapshot: SessionSnapshot | null) {
  if (!snapshot) return "—";
  return `${snapshot.check_in} → ${snapshot.check_out ?? "no check-out"} (${snapshot.work_mode})`;
}

function EditorModal({
  modal,
  employeeId,
  token,
  onClose,
  onDone,
}: {
  modal: NonNullable<Modal>;
  employeeId: number;
  token: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const existing = modal.mode === "add" ? null : modal.session;
  const [date, setDate] = useState(modal.date);
  const [checkIn, setCheckIn] = useState(existing ? hhmm(existing.check_in) : "09:00");
  const [checkOut, setCheckOut] = useState(existing ? hhmm(existing.check_out) : "17:00");
  const [workMode, setWorkMode] = useState(existing?.work_mode ?? "Office");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError("");
    try {
      if (modal.mode === "add") {
        await addSession(token, {
          employee_id: employeeId,
          work_date: date,
          check_in: checkIn,
          check_out: checkOut,
          work_mode: workMode,
          reason,
        });
        onDone("Session added.");
      } else if (modal.mode === "edit") {
        await editSession(token, modal.session.id, {
          check_in: checkIn,
          check_out: checkOut === "" ? null : checkOut,
          work_mode: workMode,
          reason,
        });
        onDone("Session updated.");
      } else {
        await deleteSession(token, modal.session.id, reason);
        onDone("Session deleted.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the correction");
    } finally {
      setBusy(false);
    }
  }

  const title =
    modal.mode === "add" ? "Add a session" : modal.mode === "edit" ? "Edit session" : "Delete session";

  return (
    <div className="modal-backdrop">
      <div className="employee-form">
        <div className="form-heading">
          <div>
            <h2>{title}</h2>
            <p>Every correction is recorded with your name and reason.</p>
          </div>
          <button className="close-button" onClick={onClose}>×</button>
        </div>

        {error && <p className="error-message">{error}</p>}

        <div className="form-grid">
          {modal.mode !== "delete" && (
            <>
              <label>
                Date
                <input
                  type="date"
                  value={date}
                  max={today()}
                  disabled={modal.mode === "edit"}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <label>
                Work mode
                <select value={workMode} onChange={(e) => setWorkMode(e.target.value)}>
                  <option value="Office">Office</option>
                  <option value="WFH">Home (WFH)</option>
                </select>
              </label>
              <label>
                Check in
                <input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
              </label>
              <label>
                Check out
                <input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
              </label>
            </>
          )}
          {modal.mode === "delete" && existing && (
            <p style={{ gridColumn: "1 / -1", margin: 0, fontSize: 13 }}>
              Delete the session {hhmm(existing.check_in)} → {hhmm(existing.check_out) || "no check-out"} on{" "}
              {modal.date}?
            </p>
          )}
          <label style={{ gridColumn: "1 / -1" }}>
            Reason (required)
            <textarea
              rows={2}
              value={reason}
              maxLength={300}
              placeholder="e.g. Employee confirmed she left at 5 pm"
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </div>

        <div className="form-actions">
          <button className="secondary-button" onClick={onClose}>Cancel</button>
          <button
            className={modal.mode === "delete" ? "reject-button" : "primary-button"}
            disabled={busy || reason.trim().length < 3}
            onClick={save}
          >
            {modal.mode === "delete" ? "Delete session" : "Save correction"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AttendanceCorrections({ token }: Props) {
  const [month, setMonth] = useState(currentMonth());
  const [people, setPeople] = useState<DirectoryPerson[]>([]);
  const [missed, setMissed] = useState<MissedRow[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [loaded, setLoaded] = useState<{ employeeId: string; month: string; data: EmployeeMonthResponse; log: Correction[] } | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getDirectory(token)
      .then((data) => active && setPeople(data))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    let active = true;
    getMissedCheckouts(token, month)
      .then((data) => active && setMissed(data.rows))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load missed check-outs");
      });
    return () => {
      active = false;
    };
  }, [token, month, reloadKey]);

  useEffect(() => {
    if (!employeeId) return;
    let active = true;
    Promise.all([
      getEmployeeMonth(token, Number(employeeId), month),
      getCorrections(token, Number(employeeId), month),
    ])
      .then(([data, log]) => active && setLoaded({ employeeId, month, data, log }))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load attendance");
      });
    return () => {
      active = false;
    };
  }, [token, employeeId, month, reloadKey]);

  const view = loaded && loaded.employeeId === employeeId && loaded.month === month ? loaded : null;
  const locked = view?.data.payroll_finalized ?? false;

  function done(text: string) {
    setModal(null);
    setNotice(text);
    setMessage("");
    setReloadKey((key) => key + 1);
  }

  function renderSessions(day: DaySummary) {
    return day.sessions.map((session) => (
      <div key={session.id} style={{ marginBottom: 4 }}>
        {hhmm(session.check_in)} → {session.check_out ? hhmm(session.check_out) : <em>no check-out</em>}{" "}
        <small>({session.work_mode})</small>{" "}
        {!locked && (
          <>
            <button className="link-button" onClick={() => setModal({ mode: "edit", session, date: day.work_date })}>
              Edit
            </button>{" "}
            <button
              className="link-button danger"
              onClick={() => setModal({ mode: "delete", session, date: day.work_date })}
            >
              Delete
            </button>
          </>
        )}
      </div>
    ));
  }

  return (
    <>
      <div className="tab-row">
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
        />
        <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
          <option value="">Choose an employee to correct…</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name} · {person.employee_code}
            </option>
          ))}
        </select>
        {employeeId && !locked && (
          <button className="primary-button" onClick={() => setModal({ mode: "add", date: today() })}>
            + Add attendance
          </button>
        )}
      </div>

      {message && <p className="error-message">{message}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="employee-panel">
        <div className="panel-heading">
          <div>
            <h2>Needs attention</h2>
            <p>Days where someone checked in but never checked out. They count as loss of pay until fixed.</p>
          </div>
        </div>
        {missed.length === 0 ? (
          <p className="muted">No missed check-outs this month. 🎉</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>EMPLOYEE</th>
                  <th>DATE</th>
                  <th>CHECKED IN</th>
                  <th>WORKED SO FAR</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {missed.map((row) => (
                  <tr key={`${row.employee_id}-${row.work_date}`}>
                    <td>
                      <strong>{row.name}</strong>
                      <br />
                      <small>{row.employee_code}</small>
                    </td>
                    <td>{row.work_date}</td>
                    <td>{hhmm(row.first_check_in)}</td>
                    <td>{formatHours(row.worked_hours)}</td>
                    <td>
                      <button className="link-button" onClick={() => setEmployeeId(String(row.employee_id))}>
                        Fix
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {view && (
        <>
          <div className="employee-panel" style={{ marginTop: 20 }}>
            <div className="panel-heading">
              <div>
                <h2>{view.data.employee.name}</h2>
                <p>{view.data.employee.employee_code} · {view.data.month}</p>
              </div>
            </div>

            {locked && (
              <div className="warning-box">
                Payroll for this month is finalized, so attendance is locked. Reopen the month in Payroll
                to make corrections.
              </div>
            )}

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>DATE</th>
                    <th>SESSIONS</th>
                    <th>WORKED</th>
                    <th>BREAKS</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {view.data.days.map((day) => (
                    <tr key={day.work_date}>
                      <td>
                        {day.work_date}
                        <br />
                        {day.missed_checkout && <span className="pill pill-red">Missed check-out</span>}
                        {day.corrected && <span className="pill pill-blue">Corrected</span>}
                      </td>
                      <td>{renderSessions(day)}</td>
                      <td>{formatHours(day.worked_hours)}</td>
                      <td>{formatMinutes(day.break_minutes)}</td>
                      <td>
                        {!locked && (
                          <button className="link-button" onClick={() => setModal({ mode: "add", date: day.work_date })}>
                            + Session
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {view.data.days.length === 0 && (
                    <tr>
                      <td colSpan={5}>No attendance recorded this month. Use “Add attendance”.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="employee-panel" style={{ marginTop: 20 }}>
            <div className="panel-heading">
              <div>
                <h2>Correction history</h2>
                <p>Every change HR made to this employee's attendance this month.</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>WHEN</th>
                    <th>DAY</th>
                    <th>ACTION</th>
                    <th>CHANGE</th>
                    <th>REASON</th>
                    <th>BY</th>
                  </tr>
                </thead>
                <tbody>
                  {view.log.map((entry) => (
                    <tr key={entry.id}>
                      <td>{timeAgo(entry.created_at)}</td>
                      <td>{entry.work_date}</td>
                      <td>
                        <StatusPill value={entry.action === "deleted" ? "Rejected" : entry.action === "added" ? "Approved" : "Pending"} />{" "}
                        <small>{entry.action}</small>
                      </td>
                      <td>
                        <small>
                          {describe(entry.before)} → {describe(entry.after)}
                        </small>
                      </td>
                      <td>{entry.reason}</td>
                      <td>{entry.corrected_by}</td>
                    </tr>
                  ))}
                  {view.log.length === 0 && (
                    <tr>
                      <td colSpan={6}>No corrections yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {modal && employeeId && (
        <EditorModal
          key={`${modal.mode}-${"session" in modal ? modal.session.id : modal.date}`}
          modal={modal}
          employeeId={Number(employeeId)}
          token={token}
          onClose={() => setModal(null)}
          onDone={done}
        />
      )}
    </>
  );
}
