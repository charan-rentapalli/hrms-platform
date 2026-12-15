export interface AttendanceRecord {
  id: number;
  employee_id: number;
  work_date: string;
  check_in: string;
  check_out: string | null;
  work_mode: string;
  hours_worked: number | null;
}

export interface MyAttendanceResponse {
  month: string;
  summary: {
    days_present: number;
    wfh_days: number;
    total_hours: number;
    missed_checkouts: number;
  };
  records: AttendanceRecord[];
}

export interface DailyRow {
  employee_id: number;
  employee_code: string;
  name: string;
  status: "Present" | "Absent" | "On Leave";
  check_in: string | null;
  check_out: string | null;
  work_mode: string | null;
  hours_worked: number | null;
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
}

export interface SummaryResponse {
  month: string;
  rows: SummaryRow[];
}
