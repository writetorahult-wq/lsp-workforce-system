import csv
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

preview = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2\employee_import_preview.csv"
rows = list(csv.DictReader(open(preview, encoding="utf-8-sig")))

lines = []
for index, row in enumerate(rows, start=1001):
    location = row["location"]
    role = "team_leader" if any(marker in row["job_title"] for marker in ("팀장", "파트장", "Part Leader")) else "employee"
    name = row["name"]
    # Strip comma formatting for display
    if "," in name:
        surname, given = [part.strip() for part in name.split(",", 1)]
        name = f"{given} {surname}"
    department = row["department"] or "Operations"
    position = row["job_title"] or department
    lines.append(f'    "{row["email"]}": {{ id: {index}, name: "{name}", email: "{row["email"]}", role: "{role}", department: "{department}", location: "{location}", position: "{position}", team: "{location}" }},')

print("\n".join(lines))
print("TOTAL", len(rows))
