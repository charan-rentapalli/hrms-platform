import { request } from "./http";

export const getDirectory = (token: string, search = "", departmentId?: number) => {
  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  if (departmentId) params.set("department_id", String(departmentId));
  const query = params.toString();
  return request(`/directory${query ? `?${query}` : ""}`, token);
};

export const getDepartments = (token: string) => request("/departments", token);
