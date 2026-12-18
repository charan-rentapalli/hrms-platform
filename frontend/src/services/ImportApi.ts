import { request } from "./http";

export interface ImportResult {
  total: number;
  valid: number;
  errors: { row: number; message: string }[];
  new_departments: string[];
  dry_run: boolean;
  imported: number;
}

export function importEmployees(
  token: string,
  rows: Record<string, string>[],
  dryRun: boolean,
): Promise<ImportResult> {
  return request("/employees/import", token, {
    method: "POST",
    body: JSON.stringify({ rows, dry_run: dryRun }),
  });
}
