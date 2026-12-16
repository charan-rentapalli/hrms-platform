import { request } from "./http";
import type { JobInput } from "../types/Hiring";

const json = (body: unknown) => JSON.stringify(body);

export const getHiringMeta = (token: string) => request("/hiring/meta", token);

export const getJobs = (token: string) => request("/hiring/jobs", token);

export const createJob = (token: string, body: JobInput) =>
  request("/hiring/jobs", token, { method: "POST", body: json(body) });

export const updateJob = (token: string, id: number, body: JobInput) =>
  request(`/hiring/jobs/${id}`, token, { method: "PUT", body: json(body) });

export const applyToJob = (
  token: string,
  id: number,
  body: { phone: string | null; resume_url: string | null; note: string | null },
) => request(`/hiring/jobs/${id}/apply`, token, { method: "POST", body: json(body) });

export const referCandidate = (
  token: string,
  id: number,
  body: {
    candidate_name: string;
    candidate_email: string;
    candidate_phone: string | null;
    resume_url: string | null;
    note: string | null;
  },
) => request(`/hiring/jobs/${id}/refer`, token, { method: "POST", body: json(body) });

export const getMyApplications = (token: string) => request("/hiring/my", token);

export const getApplications = (token: string, jobId?: number, status?: string, kind?: string) => {
  const params = new URLSearchParams();
  if (jobId) params.set("job_id", String(jobId));
  if (status) params.set("status", status);
  if (kind) params.set("kind", kind);
  const query = params.toString();
  return request(`/hiring/applications${query ? `?${query}` : ""}`, token);
};

export const updateApplication = (
  token: string,
  id: number,
  status: string,
  hrNotes: string | null,
) =>
  request(`/hiring/applications/${id}`, token, {
    method: "PATCH",
    body: json({ status, hr_notes: hrNotes }),
  });
