
import type { ReactNode } from "react";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";

interface MainLayoutProps {
  children: ReactNode;
  role: "admin" | "employee" | "team_lead";
  userName?: string;
}

export default function MainLayout({
  children,
  role,
  userName,
}: MainLayoutProps) {
  return (
    <div className="app-layout">
      <Sidebar role={role} />

      <div className="main-section">
        <Header userName={userName} role={role} />

        <main className="page-content">
          {children}
        </main>
      </div>
    </div>
  );
}
