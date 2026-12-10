import { useEffect, useState } from 'react'
import './App.css'

type Employee = {
  id: number
  employee_id: string
  first_name: string
  last_name: string
  email: string
  phone?: string | null
  designation?: string | null
  department_id?: number | null
  joining_date?: string | null
  employment_type?: string | null
  status: string
}

const emptyForm = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  designation: '',
  joining_date: '',
  employment_type: 'Full-time',
}

function App() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadEmployees() {
    setLoading(true)
    try {
      const response = await fetch('/api/employees')
      if (!response.ok) throw new Error('Could not load employees')
      setEmployees(await response.json())
      setError('')
    } catch {
      setError('Unable to connect to the HRMS backend. Check that FastAPI is running.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEmployees()
  }, [])

  function openAddForm() {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
  }

  function openEditForm(employee: Employee) {
    setEditingId(employee.id)
    setForm({
      first_name: employee.first_name,
      last_name: employee.last_name,
      email: employee.email,
      phone: employee.phone || '',
      designation: employee.designation || '',
      joining_date: employee.joining_date || '',
      employment_type: employee.employment_type || 'Full-time',
    })
    setShowForm(true)
  }

  async function saveEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const url = editingId
      ? `/api/employees/${editingId}`
      : '/api/employees'

    try {
      const response = await fetch(url, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.detail || 'Unable to save employee')
      }

      setShowForm(false)
      setForm(emptyForm)
      setEditingId(null)
      await loadEmployees()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  async function deleteEmployee(id: number) {
    if (!window.confirm('Are you sure you want to delete this employee?')) return

    try {
      const response = await fetch(`/api/employees/${id}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error('Unable to delete employee')
      await loadEmployees()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed')
    }
  }

  const filteredEmployees = employees.filter((employee) =>
    `${employee.first_name} ${employee.last_name} ${employee.employee_id} ${employee.email}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  const activeCount = employees.filter(
    (employee) => employee.status === 'Active'
  ).length

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">H</div>
          <span>People<span className="brand-light">Flow</span></span>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <div className="nav-item selected">▦ <span>Dashboard</span></div>
        <div className="nav-item">♙ <span>Employees</span></div>
        <div className="nav-item">▤ <span>Departments</span></div>
        <div className="nav-item">◷ <span>Attendance</span></div>
        <div className="nav-item">▧ <span>Leave management</span></div>

        <div className="sidebar-bottom">
          <div className="avatar">HR</div>
          <div><strong>HR Administrator</strong><small>Administrator</small></div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <span className="breadcrumb">Workspace / Dashboard</span>
            <h1>Dashboard</h1>
          </div>
          <div className="top-right">
            <span className="today">HR Management System</span>
            <div className="avatar">HR</div>
          </div>
        </header>

        <section className="welcome">
          <div>
            <h2>Welcome to PeopleFlow 👋</h2>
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
            <h2>{new Set(employees.map(e => e.department_id).filter(Boolean)).size}</h2>
            <small>Departments represented</small>
          </div>
          <div className="stat-card">
            <div className="stat-icon blue">＋</div>
            <p>New employees</p>
            <h2>{employees.filter(e => e.joining_date?.startsWith('2026')).length}</h2>
            <small>Joined in 2026</small>
          </div>
        </section>

        <section className="employee-panel">
          <div className="panel-heading">
            <div>
              <h2>Employee directory</h2>
              <p>View and manage your employees.</p>
            </div>
            <button className="secondary-button" onClick={loadEmployees}>↻ Refresh</button>
          </div>

          <div className="toolbar">
            <input
              className="search-input"
              placeholder="⌕  Search by name, ID or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="result-count">{filteredEmployees.length} employees</span>
          </div>

          {error && <div className="error-message">{error}</div>}

          {loading ? (
            <div className="empty-state">Loading employees...</div>
          ) : filteredEmployees.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">♙</div>
              <h3>No employees found</h3>
              <p>Add your first employee to get started.</p>
              <button className="primary-button" onClick={openAddForm}>+ Add employee</button>
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>EMPLOYEE</th>
                    <th>EMPLOYEE ID</th>
                    <th>DESIGNATION</th>
                    <th>JOINING DATE</th>
                    <th>STATUS</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEmployees.map(employee => (
                    <tr key={employee.id}>
                      <td>
                        <div className="employee-cell">
                          <div className="employee-avatar">
                            {employee.first_name[0]}{employee.last_name[0]}
                          </div>
                          <div>
                            <strong>{employee.first_name} {employee.last_name}</strong>
                            <small>{employee.email}</small>
                          </div>
                        </div>
                      </td>
                      <td>{employee.employee_id}</td>
                      <td>{employee.designation || '—'}</td>
                      <td>{employee.joining_date || '—'}</td>
                      <td><span className="status">{employee.status}</span></td>
                      <td>
                        <div className="actions">
                          <button onClick={() => openEditForm(employee)}>Edit</button>
                          <button className="delete-action" onClick={() => deleteEmployee(employee.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {showForm && (
        <div className="modal-backdrop" onClick={() => setShowForm(false)}>
          <form className="employee-form" onSubmit={saveEmployee} onClick={e => e.stopPropagation()}>
            <div className="form-heading">
              <div>
                <h2>{editingId ? 'Edit employee' : 'Add new employee'}</h2>
                <p>Enter the employee's basic information.</p>
              </div>
              <button type="button" className="close-button" onClick={() => setShowForm(false)}>×</button>
            </div>

            <div className="form-grid">
              <label>First name *
                <input required value={form.first_name} onChange={e => setForm({...form, first_name: e.target.value})} />
              </label>
              <label>Last name *
                <input required value={form.last_name} onChange={e => setForm({...form, last_name: e.target.value})} />
              </label>
              <label>Email address *
                <input required type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} />
              </label>
              <label>Phone number
                <input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} />
              </label>
              <label>Designation
                <input value={form.designation} onChange={e => setForm({...form, designation: e.target.value})} />
              </label>
              <label>Joining date
                <input type="date" value={form.joining_date} onChange={e => setForm({...form, joining_date: e.target.value})} />
              </label>
              <label>Employment type
                <select value={form.employment_type} onChange={e => setForm({...form, employment_type: e.target.value})}>
                  <option>Full-time</option>
                  <option>Part-time</option>
                  <option>Contract</option>
                  <option>Intern</option>
                </select>
              </label>
            </div>

            {error && <div className="error-message">{error}</div>}
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cancel</button>
              <button type="submit" className="primary-button">{editingId ? 'Save changes' : 'Create employee'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default App
