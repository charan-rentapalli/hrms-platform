import { useEffect, useState } from "react";
import { getDepartments, getDirectory } from "../../services/DirectoryApi";
import type { DepartmentOption, DirectoryPerson } from "../../types/Directory";
import { initials } from "../../utils/time";

interface Props {
  token: string;
}

export default function Directory({ token }: Props) {
  const [people, setPeople] = useState<DirectoryPerson[] | null>(null);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [search, setSearch] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    getDepartments(token)
      .then((data) => active && setDepartments(data))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      getDirectory(token, search, departmentId ? Number(departmentId) : undefined)
        .then((data) => {
          if (!active) return;
          setPeople(data);
          setMessage("");
        })
        .catch((error) => {
          if (active) setMessage(error instanceof Error ? error.message : "Could not load directory");
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [token, search, departmentId]);

  return (
    <section className="content-section">
      <div className="page-header">
        <div>
          <span className="breadcrumb">Workspace / Directory</span>
          <h1>People Directory</h1>
          <p>Find and contact anyone in the company.</p>
        </div>
      </div>

      <div className="tab-row">
        <input
          type="search"
          value={search}
          placeholder="Search by name, role, department or email"
          style={{ minWidth: 300 }}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        {people && <span className="muted">{people.length} people</span>}
      </div>

      {message && <p className="error-message">{message}</p>}

      <div className="employee-panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>EMPLOYEE</th>
                <th>DEPARTMENT</th>
                <th>EMAIL</th>
                <th>PHONE</th>
                <th>REPORTS TO</th>
                <th>JOINED</th>
              </tr>
            </thead>
            <tbody>
              {people?.map((person) => (
                <tr key={person.id}>
                  <td>
                    <div className="employee-cell">
                      <div className="avatar-sm">{initials(person.name)}</div>
                      <div>
                        <strong>{person.name}</strong>
                        <br />
                        <small>
                          {person.designation ?? "—"} · {person.employee_code}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>{person.department ?? "—"}</td>
                  <td>
                    <a href={`mailto:${person.email}`}>{person.email}</a>
                  </td>
                  <td>{person.phone ?? "—"}</td>
                  <td>{person.reports_to ?? "—"}</td>
                  <td>{person.joining_date ?? "—"}</td>
                </tr>
              ))}
              {people && people.length === 0 && (
                <tr>
                  <td colSpan={6}>No one matches your search.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
