export interface DirectoryPerson {
  id: number;
  employee_code: string;
  name: string;
  designation: string | null;
  department: string | null;
  email: string;
  phone: string | null;
  employment_type: string | null;
  joining_date: string | null;
  reports_to: string | null;
}

export interface DepartmentOption {
  id: number;
  name: string;
}
