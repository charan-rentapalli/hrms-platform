import { useEffect, useState } from "react";
import "./App.css";
import LeaveApply from "./pages/employee/LeaveApply";
import MyLeaves from "./pages/employee/MyLeaves";
import LeaveReview from "./pages/teamlead/LeaveReview";
import LeaveApprovals from "./pages/admin/LeaveApprovals";
import Attendance from "./pages/employee/Attendance";
import AttendanceOverview from "./pages/admin/AttendanceOverview";
import Payroll from "./pages/admin/Payroll";
import MyPayslips from "./pages/employee/MyPayslips";
import Engage from "./pages/shared/Engage";
import Jobs from "./pages/employee/Jobs";
import Directory from "./pages/employee/Directory";
import Hiring from "./pages/admin/Hiring";
import LeaveTypes from "./pages/admin/LeaveTypes";
import ReportingLines from "./pages/admin/ReportingLines";
import ImportEmployees from "./pages/admin/ImportEmployees";
import { getLeaveReviewQueue } from "./services/LeaveApi";

type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: string;
};

type Employee = {
  id: number;
  employee_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  designation?: string | null;
  department_id?: number | null;
  joining_date?: string | null;
  employment_type?: string | null;
  status: string;
};
type Department = {
  id: number;
  name: string;
};

const emptyForm = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  department_id: "",
  designation: "",
  joining_date: "",
  employment_type: "Full-time",
};

function App() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [myProfile, setMyProfile] = useState<Employee | null>(null);
  const [profileForm, setProfileForm] = useState({
  phone: "",
  date_of_birth: "",
  gender: "",
});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [activePage, setActivePage] = useState("dashboard");
  const [canReviewLeaves, setCanReviewLeaves] = useState(false);
  const [departmentForm, setDepartmentForm] = useState("");
  const [editingDepartmentId, setEditingDepartmentId] = useState<number | null>(
    null,
  );
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showDepartmentForm, setShowDepartmentForm] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem("hrms_token"),
  );
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
  });
  async function loadMyProfile() {
  setLoading(true);
  try {
    const response = await fetch("/api/employees/me", {
      headers: authHeaders(),
    });

    if (response.status === 401) {
      logout();
      return;
    }
    if (!response.ok) {
      throw new Error("Your employee profile is not linked to your account.");
    }

    const profile: Employee = await response.json();
    setMyProfile(profile);
    setProfileForm({
      phone: profile.phone || "",
      date_of_birth: profile.date_of_birth || "",
      gender: profile.gender || "",
    });
    await loadDepartments();
  } catch (err) {
    setError(err instanceof Error ? err.message : "Could not load profile");
  } finally {
    setLoading(false);
  }
}
  async function saveMyProfile(event: React.FormEvent<HTMLFormElement>) {
  event.preventDefault();
  setError("");

  try {
    const response = await fetch("/api/employees/me", {
      method: "PUT",
      headers: {
        ...authHeaders(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(profileForm),
    });

    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.detail || "Could not update profile");
    }

    setMyProfile(result);
    setError("Profile updated successfully.");
  } catch (err) {
    setError(err instanceof Error ? err.message : "Update failed");
  }
}

  async function loadEmployees() {
    setLoading(true);
    try {
      const response = await fetch("/api/employees", {
        headers: authHeaders(),
      });
      if (response.status === 401) {
        logout();
        return;
      }
      if (!response.ok) throw new Error("Could not load employees");
      setEmployees(await response.json());
      setError("");
    } catch {
      setError(
        "Unable to connect to the HRMS backend. Check that FastAPI is running.",
      );
    } finally {
      setLoading(false);
    }
  }

async function linkEmployeeAccount(employeeId: number) {
  const confirmed = window.confirm(
    "Link the registered login account matching this employee's email?"
  );

  if (!confirmed) return;

  try {
    const response = await fetch(
      `/api/employees/${employeeId}/link-account`,
      {
        method: "POST",
        headers: authHeaders(),
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.detail || "Could not link account");
    }

    setError("Employee account linked successfully.");
    await loadEmployees();
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Account linking failed"
    );
  }
}

  async function loadDepartments() {
    try {
      const response = await fetch("/api/departments", {
        headers: authHeaders(),
      });

      if (response.status === 401) {
        logout();
        return;
      }

      if (!response.ok) throw new Error("Could not load departments");

      setDepartments(await response.json());
    } catch {
      setError("Unable to load departments");
    }
  }
  async function saveDepartment() {
    if (!departmentForm.trim()) {
      setError("Department name is required");
      return;
    }

    try {
      const response = await fetch(
        editingDepartmentId
          ? `/api/departments/${editingDepartmentId}`
          : "/api/departments",
        {
          method: editingDepartmentId ? "PUT" : "POST",
          headers: {
            ...authHeaders(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name: departmentForm.trim() }),
        },
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Could not save department");
      }

      setDepartmentForm("");
      setEditingDepartmentId(null);
      setShowDepartmentForm(false);
      setError("");
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function deleteDepartment(id: number) {
    if (!window.confirm("Are you sure you want to delete this department?"))
      return;

    try {
      const response = await fetch(`/api/departments/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "Could not delete department");
      }

      await loadDepartments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete department",
      );
    }
  }

  function authHeaders(): Record<string, string> {
    const storedToken = localStorage.getItem("hrms_token");
    return storedToken ? { Authorization: `Bearer ${storedToken}` } : {};
  }

  function logout() {
    localStorage.removeItem("hrms_token");
    setToken(null);
    setCurrentUser(null);
    setEmployees([]);
  }

  
useEffect(() => {
  const storedToken = localStorage.getItem("hrms_token");

  if (!storedToken) {
    setAuthLoading(false);
    setLoading(false);
    return;
  }

  fetch("/api/auth/me", {
    headers: { Authorization: `Bearer ${storedToken}` },
  })
    .then(async (response) => {
      if (!response.ok) throw new Error("Session expired");

      const user: AuthUser = await response.json();
      setCurrentUser(user);
      setToken(storedToken);

      if (user.role.toLowerCase() === "admin") {
        await loadEmployees();
      } else {
        await loadMyProfile();
      }
    })
    .catch(() => logout())
    .finally(() => setAuthLoading(false));
}, []);

useEffect(() => {
  if (!token || !currentUser || currentUser.role.toLowerCase() === "admin") {
    setCanReviewLeaves(false);
    return;
  }

  getLeaveReviewQueue(token)
    .then(() => setCanReviewLeaves(true))
    .catch(() => setCanReviewLeaves(false));
}, [token, currentUser]);

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const endpoint =
      authMode === "login" ? "/api/auth/login" : "/api/auth/register";
    const body =
      authMode === "login"
        ? { email: authForm.email, password: authForm.password }
        : authForm;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.detail || "Authentication failed");

      localStorage.setItem("hrms_token", result.access_token);
      setToken(result.access_token);

      const meResponse = await fetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${result.access_token}` },
      });
      if (!meResponse.ok) throw new Error("Could not load your account");
      const user: AuthUser = await meResponse.json();
setCurrentUser(user);
setAuthForm({ name: "", email: "", password: "" });

if (user.role.toLowerCase() === "admin") {
  await loadEmployees();
} else {
  await loadMyProfile();
}
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    }
  }

  function openAddForm() {
    loadDepartments();
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function openEditForm(employee: Employee) {
    loadDepartments();
    setEditingId(employee.id);
    setForm({
      first_name: employee.first_name,
      last_name: employee.last_name,
      email: employee.email,
      phone: employee.phone || "",
      department_id: employee.department_id
        ? String(employee.department_id)
        : "",
      designation: employee.designation || "",
      joining_date: employee.joining_date || "",
      employment_type: employee.employment_type || "Full-time",
    });
    setShowForm(true);
  }
  async function saveEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const url = editingId ? `/api/employees/${editingId}` : "/api/employees";

    try {
      const response = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          ...form,
          department_id: form.department_id ? Number(form.department_id) : null,
        }),
      });

      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.detail || "Unable to save employee");
      }

      setShowForm(false);
      setForm(emptyForm);
      setEditingId(null);
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function deleteEmployee(id: number) {
    if (!window.confirm("Are you sure you want to delete this employee?"))
      return;

    try {
      const response = await fetch(`/api/employees/${id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!response.ok) throw new Error("Unable to delete employee");
      await loadEmployees();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const filteredEmployees = employees.filter((employee) =>
    `${employee.first_name} ${employee.last_name} ${employee.employee_id} ${employee.email}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const activeCount = employees.filter(
    (employee) => employee.status === "Active",
  ).length;

  if (authLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-loader">Loading...</div>
      </div>
    );
  }

  if (!token || !currentUser) {
    return (
      <main className="auth-screen">
        <section className="auth-panel">
          <div className="auth-brand">
            <div className="brand-icon">H</div>
            <span>HRMSAPP</span>
          </div>
          <h1>
            {authMode === "login" ? "Welcome back" : "Create your account"}
          </h1>
          <p>
            {authMode === "login"
              ? "Sign in to manage your workforce."
              : "Set up access to the HRMS workspace."}
          </p>

          <form className="auth-form" onSubmit={submitAuth}>
            {authMode === "register" && (
              <label>
                Full name
                <input
                  required
                  value={authForm.name}
                  onChange={(e) =>
                    setAuthForm({ ...authForm, name: e.target.value })
                  }
                />
              </label>
            )}
            <label>
              Email address
              <input
                required
                type="email"
                autoComplete="email"
                value={authForm.email}
                onChange={(e) =>
                  setAuthForm({ ...authForm, email: e.target.value })
                }
              />
            </label>
            <label>
              Password
              <input
                required
                type="password"
                autoComplete={
                  authMode === "login" ? "current-password" : "new-password"
                }
                minLength={authMode === "register" ? 8 : undefined}
                value={authForm.password}
                onChange={(e) =>
                  setAuthForm({ ...authForm, password: e.target.value })
                }
              />
            </label>
            {error && <div className="error-message">{error}</div>}
            <button className="primary-button auth-submit" type="submit">
              {authMode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <button
            className="auth-switch"
            type="button"
            onClick={() => {
              setError("");
              setAuthMode(authMode === "login" ? "register" : "login");
            }}
          >
            {authMode === "login"
              ? "New to HRMS? Create an account"
              : "Already have an account? Sign in"}
          </button>
        </section>
      </main>
    );
  }
if (currentUser.role.toLowerCase() !== "admin") {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">H</div>
          <span>HRMSAPP</span>
        </div>

        <div className="nav-label">EMPLOYEE WORKSPACE</div>
        <div
  className={`nav-item ${activePage === "profile" ? "selected" : ""}`}
  onClick={() => setActivePage("profile")}
>
  ♙ <span>My Profile</span>
</div>

<div
  className={`nav-item ${activePage === "apply-leave" ? "selected" : ""}`}
  onClick={() => setActivePage("apply-leave")}
>
  📝 <span>Apply Leave</span>
</div>

<div
  className={`nav-item ${activePage === "my-leaves" ? "selected" : ""}`}
  onClick={() => setActivePage("my-leaves")}
>
  📅 <span>My Leave History</span>
</div>

<div
  className={`nav-item ${activePage === "attendance" ? "selected" : ""}`}
  onClick={() => setActivePage("attendance")}
>
  ◷ <span>Attendance</span>
</div>

<div
  className={`nav-item ${activePage === "payslips" ? "selected" : ""}`}
  onClick={() => setActivePage("payslips")}
>
  ₹ <span>My Payslips</span>
</div>

<div
  className={`nav-item ${activePage === "engage" ? "selected" : ""}`}
  onClick={() => setActivePage("engage")}
>
  ♥ <span>Engage</span>
</div>

<div
  className={`nav-item ${activePage === "hiring" ? "selected" : ""}`}
  onClick={() => setActivePage("hiring")}
>
  ✦ <span>Hiring</span>
</div>

<div
  className={`nav-item ${activePage === "directory" ? "selected" : ""}`}
  onClick={() => setActivePage("directory")}
>
  ☰ <span>Directory</span>
</div>

{canReviewLeaves && (
  <div
    className={`nav-item ${activePage === "team-lead-reviews" ? "selected" : ""}`}
    onClick={() => setActivePage("team-lead-reviews")}
  >
    ✓ <span>Team Lead Reviews</span>
  </div>
)}

        <div className="sidebar-bottom">
          <div className="avatar">
            {currentUser.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <strong>{currentUser.name}</strong>
            <small>Employee</small>
          </div>
          <button className="logout-button" onClick={logout}>↪</button>
        </div>
      </aside>

      <main className="main-content">
  {activePage === "attendance" ? (
    <Attendance token={token!} />
  ) : activePage === "engage" ? (
    <Engage token={token!} />
  ) : activePage === "hiring" ? (
    <Jobs token={token!} />
  ) : activePage === "directory" ? (
    <Directory token={token!} />
  ) : activePage === "payslips" ? (
    <MyPayslips token={token!} />
  ) : activePage === "apply-leave" ? (
    <LeaveApply token={token!} />
  ) : activePage === "my-leaves" ? (
    <MyLeaves token={token!} />
  ) : activePage === "team-lead-reviews" && canReviewLeaves ? (
    <LeaveReview token={token!} />
  ) : loading ? (
    
          <p>Loading profile...</p>
        ) : myProfile ? (
          <>
            <section className="welcome">
              <div>
                <h2>Welcome, {myProfile.first_name}!</h2>
                <p>View your employment information and update personal details.</p>
              </div>
            </section>

            <section className="employee-panel">
              <h2>Employment Details</h2>
              <p>Employee ID: {myProfile.employee_id}</p>
              <p>Name: {myProfile.first_name} {myProfile.last_name}</p>
              <p>Email: {myProfile.email}</p>
              <p>
                Department: {
                  departments.find(d => d.id === myProfile.department_id)?.name || "Not assigned"
                }
              </p>
              <p>Designation: {myProfile.designation || "Not assigned"}</p>
              <p>Joining Date: {myProfile.joining_date || "Not available"}</p>
              <p>Employment Type: {myProfile.employment_type || "Not available"}</p>
              <p>Status: {myProfile.status}</p>
            </section>

            <section className="employee-panel">
              <h2>Update Personal Information</h2>
              <form className="employee-form" onSubmit={saveMyProfile}>
                <label>
                  Phone Number
                  <input
                    value={profileForm.phone}
                    onChange={e => setProfileForm({
                      ...profileForm, phone: e.target.value
                    })}
                  />
                </label>

                <label>
                  Date of Birth
                  <input
                    type="date"
                    value={profileForm.date_of_birth}
                    onChange={e => setProfileForm({
                      ...profileForm, date_of_birth: e.target.value
                    })}
                  />
                </label>

                <label>
                  Gender
                  <select
                    value={profileForm.gender}
                    onChange={e => setProfileForm({
                      ...profileForm, gender: e.target.value
                    })}
                  >
                    <option value="">Select</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                {error && <p>{error}</p>}
                <button className="primary-button" type="submit">
                  Save Changes
                </button>
              </form>
            </section>
          </>
        ) : (
          <p>{error || "Employee profile not found. Contact HR."}</p>
        )}
      </main>
    </div>
  );
}
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">H</div>
          <span>
            HRMS<span className="brand-light">APP</span>
          </span>
        </div>

        <div className="nav-label">WORKSPACE</div>
        {currentUser.role.toLowerCase() === "admin" && (
  <>
        <div
          className={`nav-item ${activePage === "dashboard" ? "selected" : ""}`}
          onClick={() => setActivePage("dashboard")}
        >
          ▦ <span>Dashboard</span>
        </div>

        <div
          className={`nav-item ${activePage === "employees" ? "selected" : ""}`}
          onClick={() => setActivePage("employees")}
        >
          ♙ <span>Employees</span>
        </div>

        <div
          className={`nav-item ${activePage === "departments" ? "selected" : ""}`}
          onClick={() => {
            setActivePage("departments");
            loadDepartments();
          }}
        >
          ▤ <span>Departments</span>
        </div>
        <div
          className={`nav-item ${activePage === "attendance" ? "selected" : ""}`}
          onClick={() => setActivePage("attendance")}
        >
          ◷ <span>Attendance</span>
        </div>
        <div
  className={`nav-item ${activePage === "leave-approvals" ? "selected" : ""}`}
  onClick={() => setActivePage("leave-approvals")}
>
  ▧ <span>Leave Approvals</span>
</div>
        <div
          className={`nav-item ${activePage === "leave-types" ? "selected" : ""}`}
          onClick={() => setActivePage("leave-types")}
        >
          ☷ <span>Leave Types</span>
        </div>
        <div
          className={`nav-item ${activePage === "reporting-lines" ? "selected" : ""}`}
          onClick={() => setActivePage("reporting-lines")}
        >
          ⇅ <span>Reporting Lines</span>
        </div>
        <div
          className={`nav-item ${activePage === "import-employees" ? "selected" : ""}`}
          onClick={() => setActivePage("import-employees")}
        >
          ⇪ <span>Import Employees</span>
        </div>
        <div
          className={`nav-item ${activePage === "payroll" ? "selected" : ""}`}
          onClick={() => setActivePage("payroll")}
        >
          ₹ <span>Payroll</span>
        </div>
        <div
          className={`nav-item ${activePage === "engage" ? "selected" : ""}`}
          onClick={() => setActivePage("engage")}
        >
          ♥ <span>Engage</span>
        </div>
        <div
          className={`nav-item ${activePage === "hiring" ? "selected" : ""}`}
          onClick={() => setActivePage("hiring")}
        >
          ✦ <span>Hiring</span>
        </div>
          </>
)}

        <div className="sidebar-bottom">
          <div className="avatar">
            {currentUser.name
              .split(" ")
              .map((part) => part[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </div>
          <div>
            <strong>{currentUser.name}</strong>
            <small>{currentUser.role === "admin" ? "HR Admin" : "Employee"}</small>
          </div>
          <button
            className="logout-button"
            type="button"
            onClick={logout}
            title="Sign out"
          >
            ↪
          </button>
        </div>
      </aside>

      <main className="main-content">
        {activePage === "attendance" ? (
  <AttendanceOverview token={token!} />
) : activePage === "payroll" ? (
  <Payroll token={token!} />
) : activePage === "engage" ? (
  <Engage token={token!} />
) : activePage === "hiring" ? (
  <Hiring token={token!} />
) : activePage === "leave-types" ? (
  <LeaveTypes token={token!} />
) : activePage === "reporting-lines" ? (
  <ReportingLines token={token!} />
) : activePage === "import-employees" ? (
  <ImportEmployees token={token!} />
) : activePage === "leave-approvals" ? (
  <LeaveApprovals token={token!} />
) : activePage === "departments" ? (
          <section className="content-section">
            <div className="page-header">
              <div>
                <span className="breadcrumb">Workspace / Departments</span>
                <h1>Departments</h1>
                <p>Manage your organization's departments.</p>
              </div>
              <button
                className="primary-button"
                onClick={() => {
                  setDepartmentForm("");
                  setEditingDepartmentId(null);
                  setShowDepartmentForm(true);
                }}
              >
                + Add Department
              </button>
            </div>

            {error && <p className="error-message">{error}</p>}

            <div className="employee-table">
              <table>
                <thead>
                  <tr>
                    <th>Department ID</th>
                    <th>Department Name</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {departments.map((department) => (
                    <tr key={department.id}>
                      <td>{department.id}</td>
                      <td>{department.name}</td>
                      <td>
                        <div className="actions">
                          <button
                            onClick={() => {
                              setDepartmentForm(department.name);
                              setEditingDepartmentId(department.id);
                              setShowDepartmentForm(true);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="delete-action"
                            onClick={() => deleteDepartment(department.id)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {departments.length === 0 && (
                    <tr>
                      <td colSpan={3}>No departments added yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {showDepartmentForm && (
              <div className="modal-backdrop">
                <div className="modal">
                  <h2>
                    {editingDepartmentId ? "Edit Department" : "Add Department"}
                  </h2>
                  <input
                    value={departmentForm}
                    onChange={(e) => setDepartmentForm(e.target.value)}
                    placeholder="Department name"
                  />
                  <button className="primary-button" onClick={saveDepartment}>
                    Save Department
                  </button>
                  <button
                    className="secondary-button"
                    onClick={() => {
                      setDepartmentForm("");
                      setEditingDepartmentId(null);
                      setShowDepartmentForm(false);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <>
            <header className="topbar">
              <div>
                <span className="breadcrumb">Workspace / Dashboard</span>
                <h1>Dashboard</h1>
              </div>
              <div className="top-right">
                <span className="today">HR Management System</span>
                <div className="avatar">
                  {currentUser.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
              </div>
            </header>

            <section className="welcome">
              <div>
                <h2>Welcome to HRMS 👋</h2>
                <p>Manage your workforce from one place.</p>
              </div>
              <button className="primary-button" onClick={openAddForm}>
                + Add employee
              </button>
            </section>

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-icon purple">♙</div>
                <p>Total employees</p>
                <h2>{employees.length}</h2>
                <small>Registered employees</small>
              </div>
              <div className="stat-card">
                <div className="stat-icon green">✓</div>
                <p>Active employees</p>
                <h2>{activeCount}</h2>
                <small>Currently active</small>
              </div>
              <div className="stat-card">
                <div className="stat-icon orange">▤</div>
                <p>Departments</p>
                <h2>
                  {
                    new Set(
                      employees.map((e) => e.department_id).filter(Boolean),
                    ).size
                  }
                </h2>
                <small>Departments represented</small>
              </div>
              <div className="stat-card">
                <div className="stat-icon blue">＋</div>
                <p>New employees</p>
                <h2>
                  {
                    employees.filter((e) => e.joining_date?.startsWith("2026"))
                      .length
                  }
                </h2>
                <small>Joined in 2026</small>
              </div>
            </section>

            <section className="employee-panel">
              <div className="panel-heading">
                <div>
                  <h2>Employee directory</h2>
                  <p>View and manage your employees.</p>
                </div>
                <button className="secondary-button" onClick={loadEmployees}>
                  ↻ Refresh
                </button>
              </div>

              <div className="toolbar">
                <input
                  className="search-input"
                  placeholder="⌕  Search by name, ID or email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <span className="result-count">
                  {filteredEmployees.length} employees
                </span>
              </div>

              {error && <div className="error-message">{error}</div>}

              {loading ? (
                <div className="empty-state">Loading employees...</div>
              ) : filteredEmployees.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-icon">♙</div>
                  <h3>No employees found</h3>
                  <p>Add your first employee to get started.</p>
                  <button className="primary-button" onClick={openAddForm}>
                    + Add employee
                  </button>
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>EMPLOYEE</th>
                        <th>EMPLOYEE ID</th>
                        <th>DESIGNATION</th>
                        <th>DEPARTMENT</th>
                        <th>JOINING DATE</th>
                        <th>STATUS</th>
                        <th>ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEmployees.map((employee) => (
                        <tr key={employee.id}>
                          <td>
                            <div className="employee-cell">
                              <div className="employee-avatar">
                                {employee.first_name[0]}
                                {employee.last_name[0]}
                              </div>
                              <div>
                                <strong>
                                  {employee.first_name} {employee.last_name}
                                </strong>
                                <small>{employee.email}</small>
                              </div>
                            </div>
                          </td>
                          <td>{employee.employee_id}</td>
                          <td>{employee.designation || "—"}</td>
                          <td>
                            {departments.find(
                              (department) =>
                                department.id === employee.department_id,
                            )?.name || "—"}
                          </td>
                          <td>{employee.joining_date || "—"}</td>
                          <td>
                            <span className="status">{employee.status}</span>
                          </td>
                          <td>
                            <div className="actions">
                              <button onClick={() => openEditForm(employee)}>
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => linkEmployeeAccount(employee.id)}
                              >
                                Link Account
                              </button>
                              <button
                                type="button"
                                className="delete-action"
                                onClick={() => deleteEmployee(employee.id)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>
      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <form
            className="employee-form"
            onSubmit={saveEmployee}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="form-heading">
              <div>
                <h2>{editingId ? "Edit employee" : "Add new employee"}</h2>
                <p>Enter the employee's basic information.</p>
              </div>
              <button
                type="button"
                className="close-button"
                onClick={() => setShowForm(false)}
              >
                ×
              </button>
            </div>

            <div className="form-grid">
              <label>
                First name *
                <input
                  required
                  value={form.first_name}
                  onChange={(e) =>
                    setForm({ ...form, first_name: e.target.value })
                  }
                />
              </label>
              <label>
                Last name *
                <input
                  required
                  value={form.last_name}
                  onChange={(e) =>
                    setForm({ ...form, last_name: e.target.value })
                  }
                />
              </label>
              <label>
                Email address *
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </label>
              <label>
                Phone number
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </label>
              <label>
                Department
                <select
                  value={form.department_id}
                  onChange={(e) =>
                    setForm({ ...form, department_id: e.target.value })
                  }
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Designation
                <input
                  value={form.designation}
                  onChange={(e) =>
                    setForm({ ...form, designation: e.target.value })
                  }
                />
              </label>
              <label>
                Joining date
                <input
                  type="date"
                  value={form.joining_date}
                  onChange={(e) =>
                    setForm({ ...form, joining_date: e.target.value })
                  }
                />
              </label>
              <label>
                Employment type
                <select
                  value={form.employment_type}
                  onChange={(e) =>
                    setForm({ ...form, employment_type: e.target.value })
                  }
                >
                  <option>Full-time</option>
                  <option>Part-time</option>
                  <option>Contract</option>
                  <option>Intern</option>
                </select>
              </label>
            </div>

            {error && <div className="error-message">{error}</div>}
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button">
                {editingId ? "Save changes" : "Create employee"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;
