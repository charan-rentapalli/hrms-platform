import { useEffect, useState } from "react";
import { getStructures, saveStructure } from "../../../services/PayrollApi";
import type { StructureInput, StructureRow } from "../../../types/Payroll";
import { formatMoney } from "../../../utils/format";

interface Props {
  token: string;
}

interface FormState {
  basic: string;
  hra: string;
  special_allowance: string;
  other_allowance: string;
  pf_enabled: boolean;
  pf_on_actual_wages: boolean;
  tds_override: string;
}

function toForm(row: StructureRow): FormState {
  const s = row.structure;
  return {
    basic: s ? String(s.basic) : "",
    hra: s ? String(s.hra) : "0",
    special_allowance: s ? String(s.special_allowance) : "0",
    other_allowance: s ? String(s.other_allowance) : "0",
    pf_enabled: s ? s.pf_enabled : true,
    pf_on_actual_wages: s ? s.pf_on_actual_wages : false,
    tds_override: s && s.tds_monthly_override !== null ? String(s.tds_monthly_override) : "",
  };
}

export default function SalaryStructures({ token }: Props) {
  const [rows, setRows] = useState<StructureRow[]>([]);
  const [editing, setEditing] = useState<StructureRow | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [message, setMessage] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getStructures(token)
      .then((data) => active && setRows(data))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load structures");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  function openEditor(row: StructureRow) {
    setEditing(row);
    setForm(toForm(row));
    setMessage("");
  }

  function closeEditor() {
    setEditing(null);
    setForm(null);
  }

  async function handleSave() {
    if (!editing || !form) return;

    const body: StructureInput = {
      basic: Number(form.basic),
      hra: Number(form.hra || 0),
      special_allowance: Number(form.special_allowance || 0),
      other_allowance: Number(form.other_allowance || 0),
      pf_enabled: form.pf_enabled,
      pf_on_actual_wages: form.pf_on_actual_wages,
      tds_monthly_override: form.tds_override === "" ? null : Number(form.tds_override),
    };

    try {
      const result = await saveStructure(token, editing.employee_id, body);
      setWarnings(result.warnings);
      closeEditor();
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save");
    }
  }

  function field(name: "basic" | "hra" | "special_allowance" | "other_allowance", label: string) {
    return (
      <label>
        {label}
        <input
          type="number"
          min={0}
          value={form ? form[name] : ""}
          onChange={(e) => setForm((f) => (f ? { ...f, [name]: e.target.value } : f))}
        />
      </label>
    );
  }

  return (
    <div className="employee-panel">
      <div className="panel-heading">
        <div>
          <h2>Salary structures</h2>
          <p>Monthly amounts per employee. Payroll cannot run for employees without one.</p>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="warning-box">
          <strong>Saved, with a note:</strong>
          <ul>
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      {message && !editing && <p className="error-message">{message}</p>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>EMPLOYEE</th>
              <th className="num">BASIC</th>
              <th className="num">HRA</th>
              <th className="num">SPECIAL</th>
              <th className="num">OTHER</th>
              <th className="num">GROSS / MONTH</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employee_id}>
                <td>
                  <div className="employee-cell">
                    <div>
                      <strong>{row.name}</strong>
                      <br />
                      <small>{row.employee_code}</small>
                    </div>
                  </div>
                </td>
                {row.structure ? (
                  <>
                    <td className="num">{formatMoney(row.structure.basic)}</td>
                    <td className="num">{formatMoney(row.structure.hra)}</td>
                    <td className="num">{formatMoney(row.structure.special_allowance)}</td>
                    <td className="num">{formatMoney(row.structure.other_allowance)}</td>
                    <td className="num">
                      <strong>{formatMoney(row.structure.gross)}</strong>
                    </td>
                  </>
                ) : (
                  <td colSpan={5}>
                    <span className="pill pill-orange">Not set</span>
                  </td>
                )}
                <td>
                  <button className="link-button" onClick={() => openEditor(row)}>
                    {row.structure ? "Edit" : "Set salary"}
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7}>No active employees found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && form && (
        <div className="modal-backdrop">
          <div className="employee-form">
            <div className="form-heading">
              <div>
                <h2>Salary structure</h2>
                <p>
                  {editing.name} · {editing.employee_code}
                </p>
              </div>
              <button className="close-button" onClick={closeEditor}>
                ×
              </button>
            </div>

            {message && <p className="error-message">{message}</p>}

            <div className="form-grid">
              {field("basic", "Basic (₹ / month)")}
              {field("hra", "HRA (₹ / month)")}
              {field("special_allowance", "Special allowance (₹ / month)")}
              {field("other_allowance", "Other allowance (₹ / month)")}
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.pf_enabled}
                  onChange={(e) => setForm({ ...form, pf_enabled: e.target.checked })}
                />
                Deduct Provident Fund
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.pf_on_actual_wages}
                  onChange={(e) => setForm({ ...form, pf_on_actual_wages: e.target.checked })}
                />
                PF on actual basic (not capped at ₹25,000)
              </label>
              <label style={{ gridColumn: "1 / -1" }}>
                Monthly income tax (TDS) override, optional
                <input
                  type="number"
                  min={0}
                  placeholder="Leave empty to estimate automatically"
                  value={form.tds_override}
                  onChange={(e) => setForm({ ...form, tds_override: e.target.value })}
                />
              </label>
            </div>

            <div className="form-actions">
              <button className="secondary-button" onClick={closeEditor}>
                Cancel
              </button>
              <button className="primary-button" onClick={handleSave}>
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
