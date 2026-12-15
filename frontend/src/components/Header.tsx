
import { Bell, Search, UserCircle } from "lucide-react";

interface HeaderProps {
  userName?: string;
  role?: string;
}

export default function Header({
  userName = "User",
  role = "Employee",
}: HeaderProps) {
  return (
    <header className="top-header">
      <div className="header-search">
        <Search size={18} />
        <input type="text" placeholder="Search anything..." />
      </div>

      <div className="header-actions">
        <button className="notification-button" aria-label="Notifications">
          <Bell size={20} />
          <span className="notification-dot" />
        </button>

        <div className="header-user">
          <UserCircle size={34} />
          <div>
            <strong>{userName}</strong>
            <small>{role}</small>
          </div>
        </div>
      </div>
    </header>
  );
}
