
const API = "/api";

function headers(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

async function request(path: string, token: string, options: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...headers(token),
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.detail || "Request failed");
  }

  return data;
}

// Leave types
export function getLeaveTypes(token: string) {
  return request("/leave-types", token);
}

export function createLeaveType(token: string, data: object) {
  return request("/leave-types", token, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateLeaveType(
  token: string,
  id: number,
  data: object
) {
  return request(`/leave-types/${id}`, token, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// Employee leave applications
export function applyForLeave(token: string, data: object) {
  return request("/leave-applications", token, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getMyLeaves(token: string) {
  return request("/leave-applications/me", token);
}

// Team Lead and HR review queue
export function getLeaveReviewQueue(token: string) {
  return request("/leave-applications/review-queue", token);
}

export function reviewAsTeamLead(
  token: string,
  id: number,
  data: object
) {
  return request(`/leave-applications/${id}/team-lead-review`, token, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function reviewAsHR(
  token: string,
  id: number,
  data: object
) {
  return request(`/leave-applications/${id}/hr-review`, token, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// HR assigns a Team Lead
export function assignTeamLead(
  token: string,
  employeeId: number,
  teamLeadUserId: number
) {
  return request(
    `/employees/${employeeId}/assign-team-lead?team_lead_user_id=${teamLeadUserId}`,
    token,
    { method: "PUT" }
  );
}

// Who reviews my leave first?
export function getLeaveFlow(token: string) {
  return request("/leave-applications/flow", token);
}

// HR: reporting lines ("reports to")
export function getReportingLines(token: string) {
  return request("/reporting-lines", token);
}

export function setReportingLine(
  token: string,
  employeeId: number,
  teamLeadUserId: number | null
) {
  return request(`/reporting-lines/${employeeId}`, token, {
    method: "PUT",
    body: JSON.stringify({ team_lead_user_id: teamLeadUserId }),
  });
}
