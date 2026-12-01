import csv
import re
import openpyxl

source = r"C:\Users\Rahul Thodupunoori\Downloads\LSP_정보.xlsx"
out = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2\workbook_employee_seed.csv"
wb = openpyxl.load_workbook(source, data_only=True)
ws = wb.active

location_aliases = {
    "Executive": "CHICAGO", "임원": "CHICAGO", "PWSIL": "CHICAGO",
    "PWSAZ": "PWSAZ", "ESLS": "ESLS", "ESMI": "ESMI", "ESHD": "ESHD",
    "UC1": "UC1", "UC2": "UC2", "기술연구소": "RD", "R&D": "RD",
    "관리": "CHICAGO", "기술영업": "RD", "미배정": "CHICAGO",
}

def location_code(section, site):
    text = str(section or "")
    for key, code in location_aliases.items():
        if key in text:
            return code
    text = str(site or "")
    for key, code in location_aliases.items():
        if key.lower() == text.lower():
            return code
    return "CHICAGO"

section = "Executive"
rows = []
for row in range(1, ws.max_row + 1):
    first = ws.cell(row, 1).value
    if isinstance(first, str) and first.startswith("■"):
        section = first
        continue
    employee_no = ws.cell(row, 2).value
    english_name = ws.cell(row, 3).value
    if isinstance(employee_no, str) and employee_no in ("NO", "사번"):
        continue
    department = ws.cell(row, 13).value or ws.cell(row, 12).value or "Operations"
    position = ws.cell(row, 15).value or ws.cell(row, 12).value or "Employee"
    site = ws.cell(row, 17).value
    code = location_code(section, site)
    role = "employee"
    position_text = str(position)
    if "Team Leader" in position_text or "Section-Leader" in position_text or "Part Leader" in position_text:
        role = "team_leader"
    if "CEO" in position_text or "대표" in str(ws.cell(row, 12).value or ""):
        role = "super_admin"
    name = str(english_name).strip()
    slug_name = re.sub(r"[^a-z0-9]+", ".", name.lower()).strip(".")
    email = f"{slug_name}@lsp.llc"
    rows.append({
        "employee_no": str(employee_no), "name": name, "email": email,
        "role": role, "department": str(department).strip(),
        "location_id": code, "location": code if code != "RD" else "R&D",
        "position": str(position).strip(), "team": str(site or department).strip(),
    })

with open(out, "w", newline="", encoding="utf-8") as handle:
    writer = csv.DictWriter(handle, fieldnames=list(rows[0].keys()))
    writer.writeheader()
    writer.writerows(rows)

print(out)
print(f"Generated {len(rows)} employee records")
