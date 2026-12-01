import csv
import openpyxl

SOURCE = r"C:\Users\Rahul Thodupunoori\Downloads\LSP_정보.xlsx"
DESKTOP = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2"

requested = {
    "PWSAZ": ["Im, Kwon Bin", "Lee, Soonbaek", "Park, Siyeon", "Jeongtak Han", "Park, Junghoo"],
    "ESLS": ["Lim, Hyockjin", "PHAN, VIET LONG", "HOANG, THIEN VU", "Yoon, Hyungu", "Sim, Hyunseok", "Jin, Hyunsoo", "Yun, Seongil", "Koo, Sungmo", "Lee, Janghee", "Lee, Samyeol"],
    "ESMI": ["CHO YOUNGSUK", "Dandu, Kavya Kirthi"],
    "ESHD": ["Cheon, Jewan", "Song, Haneung"],
    "UC1": ["SUNG, YUNYONG", "Lee, Soohong", "Lee, Dongwan", "SONG, HAEUN", "Yang, Jihoon", "CHOI, DONGJU", "Tran, Anh Kha", "Nguyen, Duc Thang (Peter)", "Byeon, Minwoo", "Choi, Sumin", "Kim, Taehan"],
    "UC2": ["Cho, Chihyeon", "Lee, Sungwoo", "Nguyen, Ngockha", "Choi, Sungwon", "LEE, HYODONG", "Chae, Haram", "Choi, Eunji", "Alvarenga, Herminia", "Lee, Kwanhoon", "Cho, Joshua W"],
    "R&D": ["Park, Kang Soo", "Loganathan, Abhishek", "Wang, Weihang"],
}

normalized_lookup = {}
for location, names in requested.items():
    for name in names:
        normalized_lookup[" ".join(name.lower().replace(",", " ").split())] = (location, name)

wb = openpyxl.load_workbook(SOURCE, data_only=True)
ws = wb.active
matches = []
for row in range(1, ws.max_row + 1):
    employee_no = ws.cell(row, 2).value
    name = ws.cell(row, 3).value
    if not name:
        continue
    key = " ".join(str(name).lower().replace(",", " ").split())
    if key not in normalized_lookup:
        continue
    location, requested_name = normalized_lookup[key]
    name_parts = str(name).replace(",", " ").split()
    if "," in str(name):
        surname, given = [part.strip() for part in str(name).split(",", 1)]
        name_parts = given.split() + surname.split()
    email = ".".join(part.lower().strip("()") for part in name_parts)
    if "(peter)" in email:
        email = email.replace("(peter)", "peter")
    email = email.replace("..", ".") + "@lsp.llc"
    korean = ws.cell(row, 4).value
    hire = ws.cell(row, 8).value
    matches.append({
        "employee_no": str(employee_no) if employee_no else "",
        "name": requested_name,
        "korean_name": korean or "",
        "email": email,
        "location": location,
        "department": str(ws.cell(row, 13).value or ws.cell(row, 16).value or "").strip(),
        "job_title": str(ws.cell(row, 15).value or ws.cell(row, 12).value or "").strip(),
        "employment_type": str(ws.cell(row, 18).value or "").strip(),
        "hire_date": hire.strftime("%Y-%m-%d") if hasattr(hire, "strftime") else str(hire or ""),
        "status": "Active",
    })

print(f"MATCHED {len(matches)} OF {sum(map(len, requested.values()))}")
print("LOCATION COUNTS")
for location in requested:
    count = sum(r["location"] == location for r in matches)
    print(location, count)

fields = ["employee_no", "name", "korean_name", "email", "location", "department", "job_title", "employment_type", "hire_date", "status"]
out = DESKTOP + r"\employee_import_preview.csv"
with open(out, "w", newline="", encoding="utf-8") as handle:
    writer = csv.DictWriter(handle, fieldnames=fields)
    writer.writeheader()
    writer.writerows(matches)
print(out)

seen = set()
print("DUPLICATE EMAILS")
for row in matches:
    if row["email"] in seen:
        print(row["email"])
    seen.add(row["email"])
