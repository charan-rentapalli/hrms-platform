export interface SalaryStructure {
  basic: number;
  hra: number;
  special_allowance: number;
  other_allowance: number;
  gross: number;
  pf_enabled: boolean;
  pf_on_actual_wages: boolean;
  tds_monthly_override: number | null;
}

export interface StructureRow {
  employee_id: number;
  employee_code: string;
  name: string;
  designation: string | null;
  structure: SalaryStructure | null;
}

export interface Holiday {
  id: number;
  holiday_date: string;
  name: string;
}

export interface Payslip {
  id: number;
  employee_id: number;
  employee_code: string;
  employee_name: string;
  designation: string | null;
  month: string;
  status: "Draft" | "Finalized";
  month_days: number;
  working_days: number;
  pre_joining_days: number;
  days_present: number;
  paid_leave_days: number;
  lop_days: number;
  paid_days: number;
  missed_checkouts: number;
  basic: number;
  hra: number;
  special_allowance: number;
  other_allowance: number;
  other_earnings: number;
  gross_earnings: number;
  pf_wages: number;
  pf_employee: number;
  esi_employee: number;
  professional_tax: number;
  tds: number;
  other_deductions: number;
  total_deductions: number;
  net_pay: number;
  pf_employer: number;
  esi_employer: number;
  lop_override: number | null;
  remarks: string | null;
}

export interface PayrollTotals {
  gross: number;
  deductions: number;
  net: number;
  employer_cost: number;
}

export interface PayslipList {
  month: string;
  totals: PayrollTotals;
  all_finalized: boolean;
  payslips: Payslip[];
}

export interface RunResult {
  month: string;
  generated: number;
  skipped_finalized: string[];
  missing_structure: string[];
  review_flags: { employee: string; missed_checkouts: number }[];
  totals: PayrollTotals;
}

export interface StructureInput {
  basic: number;
  hra: number;
  special_allowance: number;
  other_allowance: number;
  pf_enabled: boolean;
  pf_on_actual_wages: boolean;
  tds_monthly_override: number | null;
}

export interface AdjustmentInput {
  lop_days_override: number | null;
  other_earnings: number;
  other_deductions: number;
  remarks: string | null;
}
