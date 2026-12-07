#a short script that writes the active buildings that are 
#over the cap to a CSV for the optimization algorithm's use

import csv
import sqlite3

conn = sqlite3.connect("ll97.db")
cur = conn.cursor()
cur.execute("""
    SELECT property_id, building_class, gfa_sqft,
           baseline_tco2e, cap_tco2e, excess_tco2e, penalty_usd
    FROM Baseline2030
    WHERE is_active AND excess_tco2e > 0 AND gfa_sqft > 0
    ORDER BY penalty_usd DESC
""")
rows = cur.fetchall()

with open("cleaned/optimizer_input.csv", "w", newline="", encoding="utf-8") as f:
    writer = csv.writer(f)
    writer.writerow([d[0] for d in cur.description])   # header from the query's column names
    writer.writerows(rows)

print(f"wrote {len(rows):,} buildings")                # expect about 11,192
conn.close()