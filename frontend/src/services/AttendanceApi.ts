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
