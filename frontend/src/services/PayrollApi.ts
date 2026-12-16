import { request } from "./http";
import type { AdjustmentInput, StructureInput } from "../types/Payroll";

const json = (body: unknown) => JSON.stringify(body);

// Salary structures
export const getStructures = (token: string) => request("/payroll/structures", token);

export const saveStructure = (token: string, employeeId: number, body: StructureInput) =>
  request(`/payroll/structures/${employeeId}`, token, { method: "PUT", body: json(body) });

// Holidays
export const getHolidays = (token: string, year: number) =>
  request(`/payroll/holidays?year=${year}`, token);

export const addHoliday = (token: string, holidayDate: string, name: string) =>
  request("/payroll/holidays", token, {
    method: "POST",
    body: json({ holiday_date: holidayDate, name }),
  });

export const deleteHoliday = (token: string, id: number) =>
  request(`/payroll/holidays/${id}`, token, { method: "DELETE" });

// Payroll run
export const runPayroll = (token: string, month: string) =>
  request("/payroll/run", token, { method: "POST", body: json({ month }) });

export const getPayslips = (token: string, month: string) =>
  request(`/payroll/payslips?month=${month}`, token);

export const adjustPayslip = (token: string, id: number, body: AdjustmentInput) =>
  request(`/payroll/payslips/${id}`, token, { method: "PATCH", body: json(body) });

export const finalizeMonth = (token: string, month: string) =>
  request("/payroll/finalize", token, { method: "POST", body: json({ month }) });

export const reopenMonth = (token: string, month: string) =>
  request("/payroll/reopen", token, { method: "POST", body: json({ month }) });

// Employee
export const getMyPayslips = (token: string) => request("/payroll/me", token);
