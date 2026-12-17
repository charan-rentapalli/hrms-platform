export interface LeaveType {
  id: number;
  name: string;
  code: string;
  annual_allowance: number;
  carry_forward: boolean;
  max_carry_forward: number;
  is_paid: boolean;
  requires_document: boolean;
  is_active: boolean;
}

export interface LeaveApplication {
  id: number;
  employee_id: number;
  leave_type_id: number;
  start_date: string;
  end_date: string;
  reason: string;
  team_lead_status: string;
  team_lead_remarks?: string | null;
  hr_status: string;
  hr_remarks?: string | null;
  status: string;
  applied_at: string;
  employee_name?: string | null;
  employee_code?: string | null;
  leave_type_name?: string | null;
  leave_type_code?: string | null;
  is_paid?: boolean | null;
  days?: number | null;
  reviewer_name?: string | null;
}
