export interface AttendanceSession {
  id: number;
  check_in: string;
  check_out: string | null;
  work_mode: string;
  hours: number | null;
}

export interface DaySummary {
  work_date: string;
  first_check_in: string | null;
  last_check_out: string | null;
  worked_hours: number;
  break_minutes: number;
  session_count: number;
  work_mode?: string;
  working_now?: boolean;
  missed_checkout?: boolean;
  corrected?: boolean;
  sessions: AttendanceSession[];
}

export interface TodayResponse extends DaySummary {
  date: string;
  status: "not_started" | "working" | "checked_out";
}

export interface MyAttendanceResponse {
  month: string;
  summary: {
    days_present: number;
    wfh_days: number;
    total_hours: number;
    missed_checkouts: number;
  };
  days: DaySummary[];
}

export interface DailyRow {
  employee_id: number;
  employee_code: string;
  name: string;
  status: "Present" | "Absent" | "On Leave";
  first_check_in: string | null;
  last_check_out: string | null;
  worked_hours: number | null;
  break_minutes: number | null;
  session_count: number;
  work_mode: string | null;
  working_now: boolean;
}

export interface DailyResponse {
  date: string;
  totals: { present: number; on_leave: number; absent: number };
  rows: DailyRow[];
}

export interface SummaryRow {
  employee_id: number;
  employee_code: string;
  name: string;
  days_present: number;
  wfh_days: number;
  total_hours: number;
  missed_checkouts: number;
}

export interface SummaryResponse {
  month: string;
  rows: SummaryRow[];
}

export interface MissedRow {
  employee_id: number;
  employee_code: string | null;
  name: string;
  work_date: string;
  first_check_in: string | null;
  worked_hours: number;
  session_count: number;
}

export interface EmployeeMonthResponse {
  employee: { id: number; employee_code: string; name: string };
  month: string;
  payroll_finalized: boolean;
  days: DaySummary[];
}

export interface SessionSnapshot {
  check_in: string;
  check_out: string | null;
  work_mode: string;
}

export interface Correction {
  id: number;
  employee_id: number;
  employee_name: string;
  work_date: string;
  action: "added" | "edited" | "deleted";
  before: SessionSnapshot | null;
  after: SessionSnapshot | null;
  reason: string;
  corrected_by: string;
  created_at: string;
}
