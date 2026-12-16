import { useEffect, useState } from "react";
import PayslipView from "../../../components/PayslipView";
import {
  adjustPayslip,
  finalizeMonth,
  getPayslips,
  reopenMonth,
  runPayroll,
} from "../../../services/PayrollApi";
import type { Payslip, PayslipList, RunResult } from "../../../types/Payroll";
import { formatMoney } from "../../../utils/format";

interface Props {
  token: string;
}

function lastMonth() {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function AdjustForm({
  payslip,
  token,
  onSaved,
  onError,
}: {
  payslip: Payslip;
  token: string;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [lop, setLop] = useState(payslip.lop_override === null ? "" : String(payslip.lop_override));
  const [earnings, setEarnings] = useState(String(payslip.other_earnings));
  const [deductions, setDeductions] = useState(String(payslip.other_deductions));
  const [remarks, setRemarks] = useState(payslip.remarks ?? "");

  async function save() {
    try {
      await adjustPayslip(token, payslip.id, {
        lop_days_override: lop === "" ? null : Number(lop),
        other_earnings: Number(earnings || 0),
        other_deductions: Number(deductions || 0),
        remarks: remarks.trim() === "" ? null : remarks.trim(),
      });
      onSaved();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not save adjustment");
    }
  }

  return (
    <div style={{ marginTop: 22, borderTop: "1px solid #eeeef3", paddingTop: 18 }}>
      <h3 style={{ fontSize: 13, margin: "0 0 4px" }}>Adjust this payslip</h3>
      <p className="muted" style={{ marginTop: 0 }}>
        Use this to correct loss of pay (for example a verified missed check-out) or add a bonus or
        recovery.
      </p>
      <div className="inline-form">
        <label>
          Loss of pay days
          <input
            type="number"
            min={0}
            step={0.5}
            placeholder={`Auto (${payslip.lop_days})`}
            value={lop}
            onChange={(e) => setLop(e.target.value)}
          />
        </label>
        <label>
          Other earnings (₹)
          <input type="number" min={0} value={earnings} onChange={(e) => setEarnings(e.target.value)} />
        </label>
        <label>
          Other deductions (₹)
          <input
            type="number"
            min={0}
            value={deductions}
            onChange={(e) => setDeductions(e.target.value)}
          />
        </label>
        <label>
          Remarks
          <input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </label>
        <button className="primary-button" onClick={save}>
          Save adjustment
        </button>
      </div>
    </div>
  );
}

export default function PayrollRun({ token }: Props) {
  const [month, setMonth] = useState(lastMonth());
  const [data, setData] = useState<PayslipList | null>(null);
  const [runInfo, setRunInfo] = useState<RunResult | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getPayslips(token, month)
      .then((result: PayslipList) => {
        if (!active) return;
        setData(result);
        setMessage("");
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load payslips");
      });
    return () => {
      active = false;
    };
  }, [token, month, reloadKey]);

  async function act(action: () => Promise<unknown>, success?: (result: never) => void) {
    setBusy(true);
    setMessage("");
    setNotice("");
    try {
      const result = await action();
      success?.(result as never);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  const selected = data?.payslips.find((p) => p.id === selectedId) ?? null;
  const hasDrafts = data?.payslips.some((p) => p.status === "Draft") ?? false;

  return (
    <>
      <div className="employee-panel">
        <div className="panel-heading">
          <div>
            <h2>Monthly payroll</h2>
            <p>
              Run payroll for a completed month. Attendance, leave and holidays are applied
              automatically.
            </p>
          </div>
        </div>

        <div className="tab-row">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              if (e.target.value) {
                setMonth(e.target.value);
                setRunInfo(null);
                setSelectedId(null);
              }
            }}
          />
          <button
            className="primary-button"
            disabled={busy}
            onClick={() => act(() => runPayroll(token, month), (r) => setRunInfo(r as RunResult))}
          >
            {data && data.payslips.length > 0 ? "Re-run payroll" : "Run payroll"}
          </button>
          {hasDrafts && (
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() =>
                act(
                  () => finalizeMonth(token, month),
                  (r) => setNotice((r as { message: string }).message),
                )
              }
            >
              Finalize all
            </button>
          )}
          {data?.all_finalized && (
            <button
              className="secondary-button"
              disabled={busy}
              onClick={() =>
                act(
                  () => reopenMonth(token, month),
                  (r) => setNotice((r as { message: string }).message),
                )
              }
            >
              Reopen month
            </button>
          )}
        </div>

        {message && <p className="error-message">{message}</p>}
        {notice && <p className="notice">{notice}</p>}

        {runInfo && (
          <>
            {runInfo.missing_structure.length > 0 && (
              <div className="warning-box">
                <strong>No salary structure, so skipped:</strong> {runInfo.missing_structure.join(", ")}
              </div>
            )}
            {runInfo.review_flags.length > 0 && (
              <div className="warning-box">
                <strong>Please review before finalizing.</strong> These employees have days with a
                missed check-out, which count as loss of pay unless you adjust them:
                <ul>
                  {runInfo.review_flags.map((flag) => (
                    <li key={flag.employee}>
                      {flag.employee}: {flag.missed_checkouts} day(s)
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {runInfo.skipped_finalized.length > 0 && (
              <div className="warning-box">
                Already finalized and left unchanged: {runInfo.skipped_finalized.join(", ")}
              </div>
            )}
          </>
        )}

        {data && data.payslips.length > 0 && (
          <>
            <p className="muted">
              Gross <strong>{formatMoney(data.totals.gross)}</strong> · Deductions{" "}
              <strong>{formatMoney(data.totals.deductions)}</strong> · Net pay{" "}
              <strong>{formatMoney(data.totals.net)}</strong> · Employer PF + ESI{" "}
              <strong>{formatMoney(data.totals.employer_cost)}</strong>
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>EMPLOYEE</th>
                    <th className="num">PAID DAYS</th>
                    <th className="num">LOP</th>
                    <th className="num">GROSS</th>
                    <th className="num">DEDUCTIONS</th>
                    <th className="num">NET PAY</th>
                    <th>STATUS</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.payslips.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.employee_name}</strong>
                        <br />
                        <small>{p.employee_code}</small>
                        {p.missed_checkouts > 0 && (
                          <>
                            {" "}
                            <span className="pill pill-red">{p.missed_checkouts} missed check-out</span>
                          </>
                        )}
                      </td>
                      <td className="num">{p.paid_days}</td>
                      <td className="num">{p.lop_days}</td>
                      <td className="num">{formatMoney(p.gross_earnings)}</td>
                      <td className="num">{formatMoney(p.total_deductions)}</td>
                      <td className="num">
                        <strong>{formatMoney(p.net_pay)}</strong>
                      </td>
                      <td>
                        <span className={p.status === "Finalized" ? "pill pill-green" : "pill pill-orange"}>
                          {p.status}
                        </span>
                      </td>
                      <td>
                        <button className="link-button" onClick={() => setSelectedId(p.id)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {data && data.payslips.length === 0 && !message && (
          <p className="muted">No payroll has been run for this month yet.</p>
        )}
      </div>

      {selected && (
        <PayslipView payslip={selected}>
          {selected.status === "Draft" && (
            <AdjustForm
              key={`${selected.id}-${selected.net_pay}-${selected.lop_override}`}
              payslip={selected}
              token={token}
              onSaved={() => setReloadKey((key) => key + 1)}
              onError={setMessage}
            />
          )}
        </PayslipView>
      )}
    </>
  );
}
