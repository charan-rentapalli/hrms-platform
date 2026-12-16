import { useEffect, useState } from "react";
import { addHoliday, deleteHoliday, getHolidays } from "../../../services/PayrollApi";
import type { Holiday } from "../../../types/Payroll";

interface Props {
  token: string;
}

export default function Holidays({ token }: Props) {
  const [year, setYear] = useState(new Date().getFullYear());
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getHolidays(token, year)
      .then((data) => active && setHolidays(data))
      .catch((error) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load holidays");
      });
    return () => {
      active = false;
    };
  }, [token, year, reloadKey]);

  async function handleAdd() {
    setMessage("");
    try {
      await addHoliday(token, date, name);
      setDate("");
      setName("");
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not add holiday");
    }
  }

  async function handleDelete(id: number) {
    setMessage("");
    try {
      await deleteHoliday(token, id);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete holiday");
    }
  }

  return (
    <div className="employee-panel">
      <div className="panel-heading">
        <div>
          <h2>Company holidays</h2>
          <p>Holidays are not counted as loss of pay. Weekends are off by default (Sat and Sun).</p>
        </div>
        <input
          type="number"
          value={year}
          min={2020}
          max={2100}
          style={{ width: 90 }}
          onChange={(e) => e.target.value && setYear(Number(e.target.value))}
        />
      </div>

      {message && <p className="error-message">{message}</p>}

      <div className="inline-form" style={{ margin: "18px 0" }}>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Name
          <input
            value={name}
            placeholder="e.g. Sankranti"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button className="primary-button" disabled={!date || !name.trim()} onClick={handleAdd}>
          Add holiday
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>DATE</th>
              <th>NAME</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {holidays.map((holiday) => (
              <tr key={holiday.id}>
                <td>{holiday.holiday_date}</td>
                <td>{holiday.name}</td>
                <td>
                  <button className="link-button danger" onClick={() => handleDelete(holiday.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {holidays.length === 0 && (
              <tr>
                <td colSpan={3}>No holidays added for {year}.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
