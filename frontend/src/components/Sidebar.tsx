
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarDays,
  ClipboardList,
  Settings,
  LogOut,
  UserCircle,
} from "lucide-react";

interface SidebarProps {
  role: "admin" | "employee" | "team_lead";
}

export default function Sidebar({ role }: SidebarProps) {
  const commonLinks = [
    { label: "Dashboard", icon: LayoutDashboard, path: "/" },
  ];

  const adminLinks = [
    { label: "Employees", icon: Users, path: "/employees" },
    { label: "Departments", icon: Building2, path: "/departments" },
    { label: "Leave Management", icon: CalendarDays, path: "/admin/leaves" },
    { label: "Leave Types", icon: ClipboardList, path: "/admin/leave-types" },
  ];

  const employeeLinks = [
    { label: "My Profile", icon: UserCircle, path: "/profile" },
    { label: "Apply Leave", icon: CalendarDays, path: "/employee/apply-leave" },
    { label: "My Leaves", icon: ClipboardList, path: "/employee/my-leaves" },
  ];

  const teamLeadLinks = [
    { label: "Leave Requests", icon: ClipboardList, path: "/teamlead/requests" },
  ];

  const links = [
    ...commonLinks,
    ...(role === "admin"
      ? adminLinks
      : role === "team_lead"
      ? teamLeadLinks
      : employeeLinks),
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-icon">H</div>
        <span>HRMS Portal</span>
      </div>

      <div className="sidebar-section-title">WORKSPACE</div>

      <nav className="sidebar-nav">
        {links.map((link) => {
          const Icon = link.icon;

          return (
            <a href={link.path} className="sidebar-link" key={link.path}>
              <Icon size={19} />
              <span>{link.label}</span>
            </a>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <a href="/settings" className="sidebar-link">
          <Settings size={19} />
          <span>Settings</span>
        </a>

        <button className="sidebar-link logout-button">
          <LogOut size={19} />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
