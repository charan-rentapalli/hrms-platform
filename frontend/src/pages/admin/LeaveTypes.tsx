import { useEffect, useState } from "react";
import StatusPill from "../../components/StatusPill";
import { createLeaveType, getLeaveTypes, updateLeaveType } from "../../services/LeaveApi";
import type { LeaveType } from "../../types/Leave";

interface Props {
  token: string;
}

interface FormState {
  name: string;
  code: string;
  annual_allowance: string;
  is_paid: boolean;
  carry_forward: boolean;
  max_carry_forward: string;
  requires_document: boolean;
  is_active: boolean;
}

const EMPTY: FormState = {
  name: "",
  code: "",
  annual_allowance: "0",
  is_paid: true,
  carry_forward: false,
  max_carry_forward: "0",
  requires_document: false,
  is_active: true,
};

export default function LeaveTypes({ token }: Props) {
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [editing, setEditing] = useState<LeaveType | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getLeaveTypes(token)
      .then((data) => active && setTypes(data))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load leave types");
      });
    return () => {
      active = false;
    };
  }, [token, reloadKey]);

  function openEditor(target: LeaveType | "new") {
    setEditing(target);
    setFormError("");
    setForm(
      target === "new"
        ? EMPTY
        : {
            name: target.name,
            code: target.code,
            annual_allowance: String(target.annual_allowance),
            is_paid: target.is_paid,
            carry_forward: target.carry_forward,
            max_carry_forward: String(target.max_carry_forward),
            requires_document: target.requires_document,
            is_active: target.is_active,
          },
    );
  }

  async function save() {
    if (!editing) return;
    const common = {
      name: form.name.trim(),
      annual_allowance: Math.max(0, Number(form.annual_allowance) || 0),
      is_paid: form.is_paid,
      carry_forward: form.carry_forward,
      max_carry_forward: form.carry_forward ? Math.max(0, Number(form.max_carry_forward) || 0) : 0,
      requires_document: form.requires_document,
    };
    try {
      if (editing === "new") {
        await createLeaveType(token, { ...common, code: form.code.trim() });
      } else {
        await updateLeaveType(token, editing.id, { ...common, is_active: form.is_active });
      }
      setEditing(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save");
    }
  }

  async function toggleActive(type: LeaveType) {
    try {
      await updateLeaveType(token, type.id, { is_active: !type.is_active });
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
          <h1>Leave Types</h1>
          <p>Choose which leave types employees can apply for.</p>
        </div>
        <button className="primary-button" onClick={() => openEditor("new")}>
          + Add leave type
        </button>
      </div>

      <div className="flow-note" style={{ maxWidth: "none" }}>
        Paid types are not deducted from salary. Unpaid types (like Loss of Pay) reduce the month's pay
        in payroll. Yearly days are shown for reference; balances are not enforced yet.
      </div>

      {message && <p className="error-message">{message}</p>}

      <div className="employee-panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>LEAVE TYPE</th>
                <th>CODE</th>
                <th className="num">DAYS / YEAR</th>
                <th>PAY</th>
                <th>CARRY FORWARD</th>
                <th>STATUS</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {types.map((type) => (
                <tr key={type.id}>
                  <td>
                    <strong>{type.name}</strong>
                    {type.requires_document && (
                      <>
                        <br />
                        <small>Document required</small>
                      </>
                    )}
                  </td>
                  <td>{type.code}</td>
                  <td className="num">{type.annual_allowance}</td>
                  <td>{type.is_paid ? "Paid" : "Unpaid"}</td>
                  <td>{type.carry_forward ? `Up to ${type.max_carry_forward} days` : "No"}</td>
                  <td>
                    <StatusPill value={type.is_active ? "Open" : "Closed"} />
                    <small style={{ marginLeft: 6 }}>{type.is_active ? "Active" : "Hidden"}</small>
                  </td>
                  <td>
                    <button className="link-button" onClick={() => openEditor(type)}>Edit</button>{" "}
                    <button className="link-button" onClick={() => toggleActive(type)}>
                      {type.is_active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
              {types.length === 0 && (
                <tr>
                  <td colSpan={7}>No leave types yet. Click “Add leave type”.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="modal-backdrop">
          <div className="employee-form">
            <div className="form-heading">
              <div>
                <h2>{editing === "new" ? "Add leave type" : "Edit leave type"}</h2>
                <p>Employees only see active leave types.</p>
              </div>
              <button className="close-button" onClick={() => setEditing(null)}>×</button>
            </div>

            {formError && <p className="error-message">{formError}</p>}

            <div className="form-grid">
              <label>
                Name
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </label>
              <label>
                Code
                <input
                  value={form.code}
                  disabled={editing !== "new"}
                  placeholder="e.g. CL"
                  maxLength={20}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </label>
              <label>
                Days per year
                <input
                  type="number"
                  min={0}
                  value={form.annual_allowance}
                  onChange={(e) => setForm({ ...form, annual_allowance: e.target.value })}
                />
              </label>
              <label>
                Pay
                <select
                  value={form.is_paid ? "paid" : "unpaid"}
                  onChange={(e) => setForm({ ...form, is_paid: e.target.value === "paid" })}
                >
                  <option value="paid">Paid</option>
                  <option value="unpaid">Unpaid (salary deducted)</option>
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.carry_forward}
                  onChange={(e) => setForm({ ...form, carry_forward: e.target.checked })}
                />
                Carry forward unused days
              </label>
              {form.carry_forward && (
                <label>
                  Max days carried
                  <input
                    type="number"
                    min={0}
                    value={form.max_carry_forward}
                    onChange={(e) => setForm({ ...form, max_carry_forward: e.target.value })}
                  />
                </label>
              )}
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={form.requires_document}
                  onChange={(e) => setForm({ ...form, requires_document: e.target.checked })}
                />
                Supporting document required
              </label>
              {editing !== "new" && (
                <label className="check-row">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                  Active
                </label>
              )}
            </div>

            <div className="form-actions">
              <button className="secondary-button" onClick={() => setEditing(null)}>Cancel</button>
              <button
                className="primary-button"
                disabled={!form.name.trim() || (editing === "new" && !form.code.trim())}
                onClick={save}
              >
                {editing === "new" ? "Add" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
