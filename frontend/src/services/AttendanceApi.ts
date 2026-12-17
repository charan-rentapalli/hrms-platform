import { request } from "./http";

// Employee
export function getTodayAttendance(token: string) {
  return request("/attendance/today", token);
}

export function checkIn(token: string, workMode: string) {
  return request("/attendance/check-in", token, {
    method: "POST",
    body: JSON.stringify({ work_mode: workMode }),
  });
}

export function checkOut(token: string) {
  return request("/attendance/check-out", token, { method: "POST" });
}

export function getMyAttendance(token: string, month: string) {
  return request(`/attendance/me?month=${month}`, token);
}

// HR Admin
export function getDailyAttendance(token: string, day: string) {
  return request(`/attendance/daily?day=${day}`, token);
}

export function getMonthlySummary(token: string, month: string) {
  return request(`/attendance/summary?month=${month}`, token);
}

// HR corrections
export function getMissedCheckouts(token: string, month: string) {
  return request(`/attendance/admin/missed?month=${month}`, token);
}

export function getEmployeeMonth(token: string, employeeId: number, month: string) {
  return request(`/attendance/admin/employee/${employeeId}?month=${month}`, token);
}

export function getCorrections(token: string, employeeId: number, month: string) {
  return request(`/attendance/admin/corrections?employee_id=${employeeId}&month=${month}`, token);
}

export function addSession(
  token: string,
  body: {
    employee_id: number;
    work_date: string;
    check_in: string;
    check_out: string;
    work_mode: string;
    reason: string;
  },
) {
  return request("/attendance/admin/sessions", token, { method: "POST", body: JSON.stringify(body) });
}

export function editSession(
  token: string,
  sessionId: number,
  body: { check_in: string; check_out: string | null; work_mode: string; reason: string },
) {
  return request(`/attendance/admin/sessions/${sessionId}`, token, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export function deleteSession(token: string, sessionId: number, reason: string) {
  return request(
    `/attendance/admin/sessions/${sessionId}?reason=${encodeURIComponent(reason)}`,
    token,
    { method: "DELETE" },
  );
}
