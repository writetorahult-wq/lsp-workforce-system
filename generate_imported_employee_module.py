import csv
import os
import re

preview = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2\employee_import_preview.csv"
out = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2\src\app\data\importedEmployees.ts"
os.makedirs(os.path.dirname(out), exist_ok=True)

rows = list(csv.DictReader(open(preview, encoding="utf-8-sig")))

def escape(value):
    return str(value).replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ")

lines = [
    'import type { Employee } from "../contexts/EmployeeContext";',
    '',
    'export const importedEmployees: Employee[] = [',
]

for index, row in enumerate(rows, start=1001):
    title = row["job_title"]
    role = "team_leader" if any(marker in title for marker in ("팀장", "파트장", "Part Leader", "Section-Leader")) else "employee"
    hire = row["hire_date"]
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", hire):
        hire = "2026-01-01"
    location = row["location"]
    position = row["job_title"] or row["department"] or "Employee"
    lines.append(
        "  { "
        + f'id: {index}, employeeNo: "{escape(row["employee_no"])}", koreanName: "{escape(row["korean_name"])}", '
        + f'name: "{escape(row["name"])}", email: "{escape(row["email"])}", role: "{role}", '
        + f'department: "{escape(row["department"])}", location: "{escape(location)}", '
        + f'position: "{escape(position)}", employmentType: "{escape(row["employment_type"])}", '
        + f'hireDate: "{hire}", status: "{row["status"] .lower()}", ptoBalance: 15, sickLeaveBalance: 7, team: "{escape(location)}" '
        + "},"
    )

lines.append("];")
with open(out, "w", encoding="utf-8") as handle:
    handle.write("\n".join(lines))

print(out)
print("Generated", len(rows), "employee records")
