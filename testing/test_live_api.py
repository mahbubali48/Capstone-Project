import json
import sqlite3
import math
from urllib.request import urlopen
from collections import Counter
from pathlib import Path

BASE_URL = "http://localhost:3000/api/buildings"

db_path = Path(__file__).resolve().parent.parent / "ll97.db"
conn = sqlite3.connect(db_path.as_uri() + "?mode=ro", uri=True)

db_bbls = {
    str(row[0])
    for row in conn.execute("SELECT building_bbl FROM Building")
}
conn.close()

buildings = []
page = 1

print("=== FULL LIVE API VALIDATION ===")

while True:
    url = f"{BASE_URL}?page={page}&limit=200"

    with urlopen(url, timeout=120) as response:
        data = json.load(response)

    buildings.extend(data["buildings"])
    pagination = data["pagination"]

    print(f"Page {page}/{pagination['totalPages']} retrieved")

    if page >= pagination["totalPages"]:
        break

    page += 1

bbls = [str(b["bbl"]) for b in buildings]
duplicates = sum(n - 1 for n in Counter(bbls).values())

print("\n=== DATASET COVERAGE ===")
print("Database buildings:", len(db_bbls))
print("API reported total:", pagination["total"])
print("API records retrieved:", len(buildings))
print("Unique API BBLs:", len(set(bbls)))
print("Duplicate BBLs:", duplicates)
print("Missing buildings:", len(db_bbls - set(bbls)))
print("Unexpected buildings:", len(set(bbls) - db_bbls))

current_errors = 0
projection_errors = 0
penalty_errors = 0
negative_penalties = 0

for b in buildings:
    penalty = b["currentPenalty"]

    if b["excludedReason"]:
        expected = "Needs Review"
    elif penalty is None:
        expected = "Unknown"
    elif penalty > 0:
        expected = "At Risk"
    else:
        expected = "Compliant"

    if b["status"] != expected:
        current_errors += 1

    projected = b["projectedPenalty"]

    if not b["projected2030Active"] or projected is None:
        expected = "Unknown"
    elif projected > 0:
        expected = "At Risk"
    else:
        expected = "Compliant"

    if b["projected2030Status"] != expected:
        projection_errors += 1

    for emissions, limit, amount in [
        (b["emissions"], b["limit"], penalty),
        (b["projected2030Emissions"],
         b["projected2030Limit"], projected)
    ]:
        if amount is not None and amount < 0:
            negative_penalties += 1

        if None not in (emissions, limit, amount):
            calculated = max(0, emissions - limit) * 268

            if not math.isclose(
                calculated, amount,
                rel_tol=0, abs_tol=0.01
            ):
                penalty_errors += 1

print("\n=== COMPLIANCE VALIDATION ===")
print("Current status mismatches:", current_errors)
print("2030 status mismatches:", projection_errors)
print("Penalty calculation mismatches:", penalty_errors)
print("Negative penalties:", negative_penalties)

print("\nCurrent status distribution:")
print(dict(Counter(b["status"] for b in buildings)))

print("\n2030 status distribution:")
print(dict(Counter(b["projected2030Status"] for b in buildings)))

print("\n=== VALIDATION COMPLETE ===")
