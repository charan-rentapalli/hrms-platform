import { useState } from "react";
import Holidays from "./payroll/Holidays";
import PayrollRun from "./payroll/PayrollRun";
import SalaryStructures from "./payroll/SalaryStructures";

interface Props {
  token: string;
}

type Tab = "run" | "structures" | "holidays";

export default function Payroll({ token }: Props) {
  const [tab, setTab] = useState<Tab>("run");

  const tabs: { id: Tab; label: string }[] = [
    { id: "run", label: "Payroll run" },
    { id: "structures", label: "Salary structures" },
    { id: "holidays", label: "Holidays" },
  ];

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Payroll</span>
          <h1>Payroll</h1>
          <p>Set salaries and holidays, run monthly payroll, and publish payslips.</p>
        </div>
      </div>

      <div className="tab-row">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={tab === t.id ? "primary-button" : "secondary-button"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "run" && <PayrollRun token={token} />}
      {tab === "structures" && <SalaryStructures token={token} />}
      {tab === "holidays" && <Holidays token={token} />}
    </section>
  );
}
