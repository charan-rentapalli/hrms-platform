import type { ReactNode } from "react";
import type { Payslip } from "../types/Payroll";
import { formatMoney, formatMonth } from "../utils/format";

interface Props {
  payslip: Payslip;
  children?: ReactNode;
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <tr>
      <td>{label}</td>
      <td>{formatMoney(value)}</td>
    </tr>
  );
}

export default function PayslipView({ payslip: p, children }: Props) {
  return (
    <div className="employee-panel" style={{ marginTop: 20 }}>
      <div className="panel-heading">
        <div>
          <h2>
            {p.employee_name} · {formatMonth(p.month)}
          </h2>
          <p>
            {p.employee_code}
            {p.designation ? ` · ${p.designation}` : ""}
          </p>
        </div>
        <span className={p.status === "Finalized" ? "pill pill-green" : "pill pill-orange"}>
          {p.status}
        </span>
      </div>

      <p className="muted">
        Paid days <strong>{p.paid_days}</strong> of {p.month_days} · Loss of pay{" "}
        <strong>{p.lop_days}</strong> · Paid leave <strong>{p.paid_leave_days}</strong> · Days
        worked <strong>{p.days_present}</strong> of {p.working_days} working days
        {p.pre_joining_days > 0 && <> · Before joining {p.pre_joining_days}</>}
        {p.missed_checkouts > 0 && <> · Missed check-outs {p.missed_checkouts}</>}
      </p>

      <div className="slip-grid">
        <div>
          <h3>Earnings</h3>
          <table className="slip-table">
            <tbody>
              <Row label="Basic" value={p.basic} />
              <Row label="HRA" value={p.hra} />
              <Row label="Special allowance" value={p.special_allowance} />
              <Row label="Other allowance" value={p.other_allowance} />
              {p.other_earnings > 0 && <Row label="Other earnings" value={p.other_earnings} />}
              <tr className="total">
                <td>Gross earnings</td>
                <td>{formatMoney(p.gross_earnings)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div>
          <h3>Deductions</h3>
          <table className="slip-table">
            <tbody>
              <Row label="Provident Fund (employee)" value={p.pf_employee} />
              <Row label="ESI (employee)" value={p.esi_employee} />
              <Row label="Professional tax" value={p.professional_tax} />
              <Row label="Income tax (TDS)" value={p.tds} />
              {p.other_deductions > 0 && (
                <Row label="Other deductions" value={p.other_deductions} />
              )}
              <tr className="total">
                <td>Total deductions</td>
                <td>{formatMoney(p.total_deductions)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="net-pay">
        <span>Net pay</span>
        <strong>{formatMoney(p.net_pay)}</strong>
      </div>

      <p className="muted" style={{ marginTop: 14 }}>
        Employer contributions (not deducted from you): PF {formatMoney(p.pf_employer)} · ESI{" "}
        {formatMoney(p.esi_employer)}
      </p>
      {p.remarks && <p className="muted">Note: {p.remarks}</p>}

      {children}
    </div>
  );
}
