import sqlite3
from pathlib import Path

db_path = Path(__file__).resolve().parent.parent / "ll97.db"
conn = sqlite3.connect(db_path.as_uri() + "?mode=ro", uri=True)

print("=== TEST 1: MISSING BUILDING INFORMATION ===")

queries = {
    "Total building records":
        "SELECT COUNT(*) FROM Building",

    "Missing building addresses":
        """SELECT COUNT(*) FROM Building
        WHERE building_address IS NULL
        OR TRIM(building_address) = ''""",

    "Missing building BINs":
        """SELECT COUNT(*) FROM Building
        WHERE building_bins IS NULL
        OR TRIM(building_bins) = ''""",

    "Total filing records":
        "SELECT COUNT(*) FROM Filing",

    "Filings with missing borough":
        """SELECT COUNT(*) FROM Filing
        WHERE filing_borough IS NULL
        OR TRIM(filing_borough) = ''"""
}

for label, query in queries.items():
    result = conn.execute(query).fetchone()[0]
    print(f"{label}: {result}")

print("\n=== TEST 2: MULTIPLE BINs ===")

rows = conn.execute("""
    SELECT building_bbl, building_bins
    FROM Building
    WHERE building_bins IS NOT NULL
    AND TRIM(building_bins) != ''
""").fetchall()

multiple_bins = []
invalid_bins = []

for bbl, bins in rows:
    bin_list = [b.strip() for b in bins.split(",")]

    if len(set(bin_list)) > 1:
        multiple_bins.append((bbl, bin_list))

    for b in bin_list:
        if len(b) != 7 or not b.isdigit():
            invalid_bins.append((bbl, b))

print("Records with multiple BINs:", len(multiple_bins))
print("Invalid BIN formats:", len(invalid_bins))

print("\nExamples of multiple BINs:")

for bbl, bins in multiple_bins[:5]:
    print(f"BBL: {bbl} | BINs: {', '.join(bins)}")

print("\nInvalid BIN details:")

for bbl, invalid_bin in invalid_bins:
    print(f"BBL: {bbl} | Invalid BIN: {invalid_bin!r}")


placeholder_count = conn.execute("""
    SELECT COUNT(*)
    FROM Building
    WHERE LOWER(TRIM(building_bins)) = 'no bin found'
""").fetchone()[0]

print("\nMissing BIN placeholders:", placeholder_count)

missing_count = conn.execute("""
    SELECT COUNT(*)
    FROM Building
    WHERE building_bins IS NULL
    OR TRIM(building_bins) = ''
    OR LOWER(TRIM(building_bins)) = 'no bin found'
""").fetchone()[0]

print("Total records with missing BIN information:", missing_count)


print("\n=== TEST 3: NEEDS REVIEW BUILDINGS ===")

rows = conn.execute("""
    SELECT excluded_reason, COUNT(*)
    FROM FilingPenalty
    WHERE period_start = 2024
    AND excluded_reason IS NOT NULL
    AND TRIM(excluded_reason) != ''
    GROUP BY excluded_reason
""").fetchall()

total_review = sum(count for reason, count in rows)

print("Filing penalty records requiring review:", total_review)

print("\nReasons for review:")

for reason, count in rows:
    print(f"{reason}: {count}")


print("\n=== TEST 4: UNKNOWN/INACTIVE 2030 PROJECTIONS ===")

queries = {
    "Total projection records":
        "SELECT COUNT(*) FROM Baseline2030",

    "Inactive properties":
        "SELECT COUNT(*) FROM Baseline2030 WHERE is_active = 0",

    "Missing activity status":
        "SELECT COUNT(*) FROM Baseline2030 WHERE is_active IS NULL",

    "Missing projected emissions":
        "SELECT COUNT(*) FROM Baseline2030 WHERE baseline_tco2e IS NULL",

    "Missing projected emissions cap":
        "SELECT COUNT(*) FROM Baseline2030 WHERE cap_tco2e IS NULL",

    "Missing projected penalty":
        "SELECT COUNT(*) FROM Baseline2030 WHERE penalty_usd IS NULL",

    "Expected Unknown status":
        """SELECT COUNT(*) FROM Baseline2030
        WHERE is_active = 0
        OR is_active IS NULL
        OR penalty_usd IS NULL"""
}

for label, query in queries.items():
    result = conn.execute(query).fetchone()[0]
    print(f"{label}: {result}")


print("\n=== TEST 5: HISTORICAL EMISSIONS ===")

rows = conn.execute("""
    SELECT
        b.building_bbl,
        COUNT(DISTINCT CASE
            WHEN fp.ll97_tco2e IS NOT NULL
            THEN f.filing_year
        END) AS usable_years
    FROM Building b
    LEFT JOIN FilingBBL fb
        ON b.building_bbl = fb.fb_building_bbl
    LEFT JOIN Filing f
        ON f.filing_id = fb.fb_filing_id
    LEFT JOIN FilingPenalty fp
        ON fp.filing_id = f.filing_id
        AND fp.period_start = 2024
    GROUP BY b.building_bbl
""").fetchall()

groups = {
    "No historical data": [],
    "One year": [],
    "Two years": [],
    "Three or more years": []
}

for bbl, years in rows:
    if years == 0:
        groups["No historical data"].append(bbl)
    elif years == 1:
        groups["One year"].append(bbl)
    elif years == 2:
        groups["Two years"].append(bbl)
    else:
        groups["Three or more years"].append(bbl)

for label, buildings in groups.items():
    print(f"\n{label}: {len(buildings)}")
    print("Example BBLs:", buildings[:3])

print("\n=== TEST 6: CURRENT COMPLIANCE STATUS ===")

rows = conn.execute("""
    WITH ranked_filings AS (
        SELECT
            fb.fb_building_bbl,
            f.filing_id,
            ROW_NUMBER() OVER (
                PARTITION BY fb.fb_building_bbl
                ORDER BY f.filing_year DESC,
                         f.filing_id DESC
            ) AS row_num
        FROM FilingBBL fb
        JOIN Filing f
            ON f.filing_id = fb.fb_filing_id
    )
    SELECT
        b.building_bbl,
        fp.ll97_tco2e,
        fp.cap_tco2e,
        fp.penalty_usd,
        fp.excluded_reason
    FROM Building b
    JOIN ranked_filings rf
        ON rf.fb_building_bbl = b.building_bbl
        AND rf.row_num = 1
    LEFT JOIN FilingPenalty fp
        ON fp.filing_id = rf.filing_id
        AND fp.period_start = 2024
""").fetchall()

statuses = {
    "Compliant": 0,
    "At Risk": 0,
    "Needs Review": 0,
    "Unknown": 0
}

negative_penalties = 0
penalty_mismatches = 0

for bbl, emissions, cap, penalty, reason in rows:
    if reason:
        status = "Needs Review"
    elif penalty is None:
        status = "Unknown"
    elif penalty > 0:
        status = "At Risk"
    else:
        status = "Compliant"

    statuses[status] += 1

    if penalty is not None and penalty < 0:
        negative_penalties += 1

    if not reason and None not in (emissions, cap, penalty):
        expected = max(0, emissions - cap) * 268

        if abs(expected - penalty) > 0.01:
            penalty_mismatches += 1

print("Total building records checked:", len(rows))

for status, count in statuses.items():
    print(f"{status}: {count}")

print("Negative penalties:", negative_penalties)
print("Penalty calculation mismatches:", penalty_mismatches)

print("\n=== TEST 7: 2030 STATUS AND PENALTY CONSISTENCY ===")

rows = conn.execute("""
    SELECT
        property_id,
        latest_year,
        is_active,
        baseline_tco2e,
        cap_tco2e,
        excess_tco2e,
        penalty_usd
    FROM Baseline2030
""").fetchall()

statuses = {
    "Compliant": 0,
    "At Risk": 0,
    "Unknown": 0
}

negative_penalties = 0
penalty_mismatches = 0
excess_mismatches = 0
activity_mismatches = 0

for pid, year, active, emissions, cap, excess, penalty in rows:

    if not active or penalty is None:
        status = "Unknown"
    elif penalty > 0:
        status = "At Risk"
    else:
        status = "Compliant"

    statuses[status] += 1

    if year is not None and active != int(year >= 2023):
        activity_mismatches += 1

    if penalty is not None and penalty < 0:
        negative_penalties += 1

    if None not in (emissions, cap, excess, penalty):
        expected_excess = max(0, emissions - cap)
        expected_penalty = expected_excess * 268

        if abs(expected_excess - excess) > 0.000001:
            excess_mismatches += 1

        if abs(expected_penalty - penalty) > 0.01:
            penalty_mismatches += 1

print("Total projection records checked:", len(rows))

for status, count in statuses.items():
    print(f"{status}: {count}")

print("Negative penalties:", negative_penalties)
print("Excess emissions mismatches:", excess_mismatches)
print("Penalty calculation mismatches:", penalty_mismatches)
print("Activity status mismatches:", activity_mismatches)

conn.close()


