import { useEffect, useState } from "react";
import PayslipView from "../../components/PayslipView";
import { getMyPayslips } from "../../services/PayrollApi";
import type { Payslip } from "../../types/Payroll";
import { formatMoney, formatMonth } from "../../utils/format";

interface Props {
  token: string;
}

export default function MyPayslips({ token }: Props) {
  const [payslips, setPayslips] = useState<Payslip[] | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    getMyPayslips(token)
      .then((data: Payslip[]) => {
        if (!active) return;
        setPayslips(data);
        setSelectedId(data.length > 0 ? data[0].id : null);
      })
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load payslips");
      });
    return () => {
      active = false;
    };
  }, [token]);

  const selected = payslips?.find((p) => p.id === selectedId) ?? null;

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / My Payslips</span>
          <h1>My Payslips</h1>
          <p>Payslips appear here once HR has finalized the month's payroll.</p>
        </div>
      </div>

      {message && <p className="error-message">{message}</p>}

      {payslips && payslips.length === 0 && !message && (
        <div className="employee-panel">
          <p className="muted">No payslips available yet.</p>
        </div>
      )}

      {payslips && payslips.length > 0 && (
        <div className="employee-panel">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>MONTH</th>
                  <th className="num">GROSS</th>
                  <th className="num">DEDUCTIONS</th>
                  <th className="num">NET PAY</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {payslips.map((p) => (
                  <tr key={p.id}>
                    <td>{formatMonth(p.month)}</td>
                    <td className="num">{formatMoney(p.gross_earnings)}</td>
                    <td className="num">{formatMoney(p.total_deductions)}</td>
                    <td className="num">
                      <strong>{formatMoney(p.net_pay)}</strong>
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
        </div>
      )}

      {selected && <PayslipView payslip={selected} />}
    </section>
  );
}
