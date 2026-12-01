import csv

source = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2\employee_import_preview.csv"
auth_file = r"C:\Users\Rahul Thodupunoori\Desktop\Lsp @2\src\app\contexts\AuthContext.tsx"

rows = list(csv.DictReader(open(source, encoding="utf-8-sig")))
entries = []
for index, row in enumerate(rows, start=1001):
    name = row["name"]
    if "," in name:
        surname, given = [part.strip() for part in name.split(",", 1)]
        name = f"{given} {surname}" if given else surname
    title = row["job_title"]
    role = "team_leader" if any(marker in title for marker in ("팀장", "파트장", "Part Leader", "Section-Leader")) else "employee"
    department = row["department"] or "Operations"
    position = row["job_title"] or department
    entries.append(
        f'    "{row["email"]}": {{ id: {index}, name: "{name}", email: "{row["email"]}", role: "{role}", department: "{department}", location: "{row["location"]}", position: "{position}", team: "{row["location"]}" }},'
    )

text = open(auth_file, encoding="utf-8").read()
marker = '  const demoUsers: Record<string, User> = {\n'
start = text.find(marker)
if start < 0:
    raise RuntimeError("Auth registry marker not found")
insert_at = start + len(marker)
block = "\n".join(entries) + "\n"
if '    "kwon.bin.im@lsp.llc"' in text:
    print("Imported auth mappings already exist")
else:
    text = text[:insert_at] + block + text[insert_at:]
    open(auth_file, "w", encoding="utf-8").write(text)
    print("Inserted", len(entries), "employee auth mappings")
