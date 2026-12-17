import { useEffect, useState } from "react";
import { getReportingLines, setReportingLine } from "../../services/LeaveApi";

interface Props {
  token: string;
}

interface Manager {
  user_id: number;
  name: string;
  designation: string | null;
}

interface Row {
  employee_id: number;
  employee_code: string;
  name: string;
  designation: string | null;
  has_account: boolean;
  team_lead_user_id: number | null;
}

export default function ReportingLines({ token }: Props) {
  const [managers, setManagers] = useState<Manager[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getReportingLines(token)
      .then((data) => {
        if (!active) return;
        setManagers(data.managers);
        setRows(data.employees);
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load reporting lines");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  async function change(row: Row, value: string) {
    setMessage("");
    setNotice("");
    try {
      const result = await setReportingLine(token, row.employee_id, value === "" ? null : Number(value));
      const moved = result.pending_requests_moved as number;
      setNotice(
        `${row.name}: ${result.message.toLowerCase()}.` +
          (moved > 0 ? ` ${moved} pending leave request(s) moved to the new reviewer.` : ""),
      );
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update");
    }
  }

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Leave</span>
          <h1>Reporting Lines</h1>
          <p>
            Choose who each employee reports to. That person recommends approval of leave requests; HR
            makes the final decision.
          </p>
        </div>
      </div>

      <div className="flow-note" style={{ maxWidth: "none" }}>
        Only employees who have a login account (linked under Employees) can be a reporting person.
        With no reporting person, requests go straight to HR.
      </div>

      {message && <p className="error-message">{message}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="employee-panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>EMPLOYEE</th>
                <th>REPORTS TO</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.employee_id}>
                  <td>
                    <strong>{row.name}</strong>
                    <br />
                    <small>
                      {row.employee_code}
                      {row.designation ? ` · ${row.designation}` : ""}
                      {!row.has_account && " · no login yet"}
                    </small>
                  </td>
                  <td>
                    <select
                      value={row.team_lead_user_id ?? ""}
                      onChange={(e) => change(row, e.target.value)}
                      style={{ minWidth: 240, padding: "9px 11px", border: "1px solid #e5e5ed", borderRadius: 7 }}
                    >
                      <option value="">None (goes straight to HR)</option>
                      {managers
                        .filter((m) => m.name !== row.name)
                        .map((m) => (
                          <option key={m.user_id} value={m.user_id}>
                            {m.name}
                            {m.designation ? ` · ${m.designation}` : ""}
                          </option>
                        ))}
                    </select>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={2}>No active employees found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
