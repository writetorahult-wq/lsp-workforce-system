import openpyxl
import sys

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

path = r"C:\Users\Rahul Thodupunoori\Downloads\LSP_정보.xlsx"
workbook = openpyxl.load_workbook(path, data_only=True)
print(workbook.sheetnames)

for sheet_name in workbook.sheetnames:
    sheet = workbook[sheet_name]
    print(f"\n-- {sheet_name} --")
    print([sheet.cell(1, column).value for column in range(1, sheet.max_column + 1)])
    for row in range(2, min(sheet.max_row, 21) + 1):
        print([sheet.cell(row, column).value for column in range(1, sheet.max_column + 1)])

print("\n-- LOCATION / TEAM SECTIONS --")
for sheet_name in workbook.sheetnames:
    sheet = workbook[sheet_name]
    for row in range(1, sheet.max_row + 1):
        value = sheet.cell(row, 1).value
        if isinstance(value, str) and (value.startswith("■") or value.startswith("[")):
            print(sheet_name, row, value)
