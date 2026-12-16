export interface Job {
  id: number;
  title: string;
  department: string | null;
  location: string | null;
  employment_type: string;
  experience: string | null;
  openings: number;
  description: string;
  requirements: string | null;
  status: "Open" | "Closed";
  created_at: string;
  applied_by_me: boolean;
  my_referrals: number;
  application_count?: number;
}

export interface JobInput {
  title: string;
  department: string | null;
  location: string | null;
  employment_type: string;
  experience: string | null;
  openings: number;
  description: string;
  requirements: string | null;
  status: "Open" | "Closed";
}

export interface MyApplication {
  id: number;
  kind: "Applied" | "Referral";
  job_id: number;
  job_title: string;
  job_status: string;
  candidate_name: string;
  status: string;
  created_at: string;
}

export interface Application {
  id: number;
  kind: "Applied" | "Referral";
  job_id: number;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone: string | null;
  resume_url: string | null;
  note: string | null;
  status: string;
  hr_notes: string | null;
  submitted_by: string;
  submitted_by_code: string | null;
  created_at: string;
}

export interface HiringMeta {
  employment_types: string[];
  application_statuses: string[];
}
