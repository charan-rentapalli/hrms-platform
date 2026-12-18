export interface ParsedCsv {
  rows: Record<string, string>[];
  ignoredColumns: string[];
  missingColumns: string[];
}

export const EMPLOYEE_COLUMNS = [
  "employee_id",
  "first_name",
  "last_name",
  "email",
  "phone",
  "date_of_birth",
  "gender",
  "department",
  "designation",
  "joining_date",
  "employment_type",
] as const;

const REQUIRED = ["first_name", "last_name", "email"];

// Common header names from other HR systems and spreadsheets
const ALIASES: Record<string, string> = {
  employee_code: "employee_id",
  emp_id: "employee_id",
  emp_code: "employee_id",
  employee_no: "employee_id",
  employee_number: "employee_id",
  first: "first_name",
  firstname: "first_name",
  last: "last_name",
  lastname: "last_name",
  surname: "last_name",
  email_id: "email",
  e_mail: "email",
  mail: "email",
  work_email: "email",
  mobile: "phone",
  mobile_number: "phone",
  phone_number: "phone",
  contact: "phone",
  contact_number: "phone",
  dob: "date_of_birth",
  birth_date: "date_of_birth",
  birthday: "date_of_birth",
  doj: "joining_date",
  date_of_joining: "joining_date",
  join_date: "joining_date",
  joining: "joining_date",
  dept: "department",
  role: "designation",
  title: "designation",
  job_title: "designation",
  position: "designation",
  type: "employment_type",
  employee_type: "employment_type",
};

function normalizeHeader(header: string) {
  const key = header
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/[^a-z0-9_]/g, "");
  return ALIASES[key] ?? key;
}

/** Minimal CSV reader: quoted fields, "" escapes, commas and line breaks inside quotes. */
export function readCsvTable(text: string): string[][] {
  const table: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      table.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    table.push(row);
  }
  return table.filter((r) => r.some((cell) => cell.trim() !== ""));
}

export function parseEmployeeCsv(text: string): ParsedCsv {
  const table = readCsvTable(text);
  if (table.length === 0) return { rows: [], ignoredColumns: [], missingColumns: REQUIRED };

  const headers = table[0].map(normalizeHeader);
  const known = new Set<string>(EMPLOYEE_COLUMNS);
  const ignoredColumns = table[0].filter((_, i) => !known.has(headers[i]) && headers[i] !== "");
  const missingColumns = REQUIRED.filter((column) => !headers.includes(column));

  const rows = table.slice(1).map((cells) => {
    const record: Record<string, string> = {};
    headers.forEach((header, i) => {
      if (known.has(header) && !(header in record)) record[header] = (cells[i] ?? "").trim();
    });
    return record;
  });

  return { rows, ignoredColumns, missingColumns };
}

export const TEMPLATE_CSV =
  "employee_id,first_name,last_name,email,phone,date_of_birth,gender,department,designation,joining_date,employment_type\n" +
  ",Asha,Rao,asha.rao@yourcompany.com,9876543210,1995-03-12,Female,Engineering,Software Engineer,2024-06-01,Full-time\n" +
  "EMP-1002,Ravi,Kumar,ravi.kumar@yourcompany.com,9123456780,1990-11-25,Male,Finance,Accountant,2023-01-15,Full-time\n";
