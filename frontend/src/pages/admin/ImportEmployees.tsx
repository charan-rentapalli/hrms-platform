import { useState } from "react";
import { importEmployees } from "../../services/ImportApi";
import type { ImportResult } from "../../services/ImportApi";
import { parseEmployeeCsv, TEMPLATE_CSV } from "../../utils/csv";

interface Props {
  token: string;
}

const MAX_ROWS = 500;

export default function ImportEmployees({ token }: Props) {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [ignored, setIgnored] = useState<string[]>([]);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [inputKey, setInputKey] = useState(0);

  function reset() {
    setFileName("");
    setRows([]);
    setIgnored([]);
    setPreview(null);
    setInputKey((key) => key + 1);
  }

  function downloadTemplate() {
    const blob = new Blob([TEMPLATE_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "employee-import-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setMessage("");
    setNotice("");
    setPreview(null);
    if (!file) return;

    const parsed = parseEmployeeCsv(await file.text());
    setFileName(file.name);
    setIgnored(parsed.ignoredColumns);

    if (parsed.missingColumns.length > 0) {
      setRows([]);
      setMessage(
        `The file is missing required column(s): ${parsed.missingColumns.join(", ")}. ` +
          "Download the template to see the expected columns.",
      );
      return;
    }
    if (parsed.rows.length === 0) {
      setRows([]);
      setMessage("The file has no employee rows.");
      return;
    }
    if (parsed.rows.length > MAX_ROWS) {
      setRows([]);
      setMessage(`The file has ${parsed.rows.length} rows. Please import at most ${MAX_ROWS} at a time.`);
      return;
    }

    setRows(parsed.rows);
    setBusy(true);
    try {
      setPreview(await importEmployees(token, parsed.rows, true));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not check the file");
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    setBusy(true);
    setMessage("");
    try {
      const result = await importEmployees(token, rows, false);
      if (result.imported > 0) {
        setNotice(
          `${result.imported} employee${result.imported === 1 ? "" : "s"} imported. ` +
            "They can now register with their email, and you can link their accounts under Employees.",
        );
        reset();
      } else {
        setPreview(result);
        setMessage("Nothing was imported. Please fix the problems below and try again.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  const problems = preview?.errors ?? [];
  const canImport = preview !== null && problems.length === 0 && preview.valid > 0 && !busy;

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Employees</span>
          <h1>Import Employees</h1>
          <p>Add many employees at once from a spreadsheet instead of typing each one.</p>
        </div>
      </div>

      {message && <p className="error-message">{message}</p>}
      {notice && <p className="notice">{notice}</p>}

      <div className="employee-panel">
        <h2>1. Get the template</h2>
        <p className="muted">
          Fill it in Excel or Google Sheets and save as <strong>CSV</strong>. Required: first name, last
          name, email. Dates are best as YYYY-MM-DD (DD/MM/YYYY also works). Leave employee_id empty to
          generate one automatically, or use your existing employee codes.
        </p>
        <button className="secondary-button" onClick={downloadTemplate}>
          Download template
        </button>
      </div>

      <div className="employee-panel" style={{ marginTop: 20 }}>
        <h2>2. Upload your file</h2>
        <p className="muted">We check every row first. Nothing is saved until you confirm.</p>
        <input key={inputKey} type="file" accept=".csv,text/csv" onChange={handleFile} disabled={busy} />
        {fileName && (
          <p className="muted">
            {fileName} · {rows.length} row{rows.length === 1 ? "" : "s"} read
          </p>
        )}
        {ignored.length > 0 && (
          <div className="warning-box">
            These columns are not used and were ignored: {ignored.join(", ")}
          </div>
        )}
      </div>

      {preview && (
        <div className="employee-panel" style={{ marginTop: 20 }}>
          <h2>3. Check and import</h2>
          <p>
            <strong>{preview.valid}</strong> of <strong>{preview.total}</strong> rows are ready
            {problems.length > 0 && (
              <>
                {" "}
                · <span style={{ color: "#bd4242" }}>{problems.length} with problems</span>
              </>
            )}
          </p>

          {preview.new_departments.length > 0 && problems.length === 0 && (
            <p className="muted">
              These departments don't exist yet and will be created: {preview.new_departments.join(", ")}
            </p>
          )}

          {problems.length > 0 && (
            <>
              <p className="muted">
                Fix these rows in your spreadsheet and upload it again. Row numbers match your spreadsheet
                (row 1 is the header).
              </p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ROW</th>
                      <th>PROBLEM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {problems.map((problem) => (
                      <tr key={`${problem.row}-${problem.message}`}>
                        <td>{problem.row || "—"}</td>
                        <td>{problem.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="tab-row" style={{ marginBottom: 0 }}>
            <button className="primary-button" disabled={!canImport} onClick={runImport}>
              {busy ? "Working…" : `Import ${preview.valid} employee${preview.valid === 1 ? "" : "s"}`}
            </button>
            <button className="secondary-button" onClick={reset} disabled={busy}>
              Start over
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
