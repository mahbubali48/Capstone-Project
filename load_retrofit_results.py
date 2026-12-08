# Load the C++ optimizer's output (cleaned/retrofit_results.csv) into ll97.db
# as the RetrofitResult table, so it can be joined with Baseline2030 / PropertyStatus.
# Run after ./retrofit:   python3 load_results.py
 
import csv
import sqlite3
 
conn = sqlite3.connect("ll97.db")
cur = conn.cursor()
cur.execute("PRAGMA foreign_keys = ON")
 
cur.executescript("""
DROP TABLE IF EXISTS RetrofitResult;
CREATE TABLE RetrofitResult(
    retrofit_property_id TEXT PRIMARY KEY NOT NULL,
    retrofit_tier TEXT,
    retrofit_effort TEXT CHECK(retrofit_effort IN ('low', 'medium', 'high', 'not achievable')),
    retrofit_cost_usd FLOAT,
    retrofit_avoided_penalty_5yr FLOAT,
    retrofit_remaining_penalty_yr FLOAT,
    retrofit_complies INTEGER CHECK(retrofit_complies IN (0, 1)),
    retrofit_pays_off INTEGER CHECK(retrofit_pays_off IN (0, 1)),
    FOREIGN KEY(retrofit_property_id) REFERENCES Property(property_id)
);
""")
 
with open("cleaned/retrofit_results.csv", newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        cur.execute("INSERT INTO RetrofitResult VALUES (?, ?, ?, ?, ?, ?, ?, ?)", (
            row["property_id"],
            row["tier"],
            row["effort"],
            float(row["cost_usd"]),
            float(row["avoided_penalty_5yr"]),
            float(row["remaining_penalty_yr"]),
            int(row["complies"]),
            int(row["retrofit_pays_off"]),
        ))
 
conn.commit()
print("RetrofitResult rows:", cur.execute("SELECT COUNT(*) FROM RetrofitResult").fetchone()[0])
conn.close()
 