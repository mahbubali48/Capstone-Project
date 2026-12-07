# load_lookups.py
# Fill the three LL97 lookup tables (EmissionFactor, EmissionLimit, UseTypeMap).
# Run AFTER load_csv.py:   python3 load_lookups.py
#
# Sources (verify every number against the PDFs before relying on results):
#   - 1 RCNY §103-14 (c)(3): emissions factors per property type (tCO2e per sq ft)
#       https://www.nyc.gov/assets/buildings/rules/1_RCNY_103-14.pdf
#   - 1 RCNY §103-14 (d)(3): GHG coefficients per fuel
#   - Admin Code §28-320.3.1.1: 2024-2029 coefficients for electricity, natural gas, steam
#
# Periods are stored by start year: 2024 = 2024-2029, 2030 = 2030-2034.
 
import sqlite3
 
conn = sqlite3.connect("ll97.db")
cur = conn.cursor()
cur.execute("PRAGMA foreign_keys = ON")
 
#clear first, so this script can be rerun on its own
for t in ("UseTypeMap", "EmissionLimit", "EmissionFactor"):
    cur.execute(f"DELETE FROM {t}")
 
#EmissionLimit: rule property type -> (2024-2029 factor, 2030-2034 factor)
LIMITS = {
    "Adult Education": (0.00758, 0.003565528),
    "Ambulatory Surgical Center": (0.01181, 0.008980612),
    "Automobile Dealership": (0.00675, 0.002824097),
    "Bank Branch": (0.00987, 0.004036172),
    "Bowling Alley": (0.00574, 0.003103815),
    "College/University": (0.00987, 0.002099748),
    "Convenience Store without Gas Station": (0.00675, 0.003540032),
    "Courthouse": (0.00426, 0.001480533),
    "Data Center": (0.02381, 0.014791131),
    "Distribution Center": (0.00574, 0.000991600),
    "Enclosed Mall": (0.01074, 0.003983803),
    "Financial Office": (0.00846, 0.003697004),
    "Fitness Center/Health Club/Gym": (0.00987, 0.003946728),
    "Food Sales": (0.01181, 0.005208880),
    "Food Service": (0.01181, 0.007749414),
    "Hospital (General Medical & Surgical)": (0.02381, 0.007335204),
    "Hotel": (0.00987, 0.003850668),
    "K-12 School": (0.00675, 0.002230588),
    "Laboratory": (0.02381, 0.026029868),
    "Library": (0.00675, 0.002218412),
    "Lifestyle Center": (0.00846, 0.004705850),
    "Mailing Center/Post Office": (0.00426, 0.001980440),
    "Manufacturing/Industrial Plant": (0.00758, 0.001417030),
    "Medical Office": (0.01074, 0.002912778),
    "Movie Theater": (0.01181, 0.005395268),
    "Multifamily Housing": (0.00675, 0.003346640),
    "Museum": (0.01181, 0.005395800),
    "Non-Refrigerated Warehouse": (0.00426, 0.000883187),
    "Office": (0.00758, 0.002690852),
    "Other - Education": (0.00846, 0.002934006),
    "Other - Entertainment/Public Assembly": (0.00987, 0.002956738),
    "Other - Lodging/Residential": (0.00758, 0.001901982),
    "Other - Mall": (0.01074, 0.001928226),
    "Other - Public Services": (0.00758, 0.003808033),
    "Other - Recreation": (0.00987, 0.004479570),
    "Other - Restaurant/Bar": (0.02381, 0.008505075),
    "Other - Services": (0.01074, 0.001823381),
    "Other - Specialty Hospital": (0.02381, 0.006321819),
    "Other - Technology/Science": (0.02381, 0.010446456),
    "Outpatient Rehabilitation/Physical Therapy": (0.01181, 0.006018323),
    "Parking": (0.00426, 0.000214421),
    "Performing Arts": (0.00846, 0.002472539),
    "Personal Services (Health/Beauty, Dry Cleaning, etc.)": (0.00574, 0.004843037),
    "Pre-school/Daycare": (0.00675, 0.002362874),
    "Refrigerated Warehouse": (0.00987, 0.002852131),
    "Repair Services (Vehicle, Shoe, Locksmith, etc.)": (0.00426, 0.002210699),
    "Residence Hall/Dormitory": (0.00758, 0.002464089),
    "Residential Care Facility": (0.01138, 0.004893124),
    "Restaurant": (0.01181, 0.004038374),
    "Retail Store": (0.00758, 0.002104490),
    "Self-Storage Facility": (0.00426, 0.000611830),
    "Senior Care Community": (0.01138, 0.004410123),
    "Social/Meeting Hall": (0.00987, 0.003833108),
    "Strip Mall": (0.01181, 0.001361842),
    "Supermarket/Grocery Store": (0.02381, 0.006755190),
    "Transportation Terminal/Station": (0.00426, 0.000571669),
    "Urgent Care/Clinic/Other Outpatient": (0.01181, 0.005772375),
    "Vocational School": (0.00574, 0.004613122),
    "Wholesale Club/Supercenter": (0.01138, 0.004264962),
    "Worship Facility": (0.00574, 0.001230602),
}
limit_rows = []
for rule_type, (f2024, f2030) in LIMITS.items():
    limit_rows.append((rule_type, 2024, f2024))
    limit_rows.append((rule_type, 2030, f2030))
cur.executemany("INSERT INTO EmissionLimit VALUES (?, ?, ?)", limit_rows)
 
#UseTypeMap: type name in our data -> type name in the rule
#60 exact matches map to themselves, plus 4 renames from newer
#Portfolio Manager versions. Types not listed here are left unmapped on
#purpose (about 0.6% of floor area); filings using them are excluded
#from the cap/penalty analysis.
RENAMES = {
    "Senior Living Community": "Senior Care Community",
    "Community Center and Social Meeting Hall": "Social/Meeting Hall",
    "Vehicle Repair Services": "Repair Services (Vehicle, Shoe, Locksmith, etc.)",
    "Vehicle Dealership": "Automobile Dealership",
    "Fast Food Restaurant": "Restaurant",
    "Bar/Nightclub": "Other - Restaurant/Bar",
}
map_rows = [(t, t) for t in LIMITS] + list(RENAMES.items())
cur.executemany("INSERT INTO UseTypeMap VALUES (?, ?)", map_rows)
 
#EmissionFactor: fuel name (must match FUELS in load_csv.py), period, unit, tCO2e per unit
#Fuel Oil #5 & 6, District Hot Water and District Chilled Water have no single
#coefficient in the rule and are left out; filings using them are excluded.

FACTORS = [
    # fuel              unit    2024-2029     2030-2034
    ("Electricity",     "kWh",  0.000288962,  0.000145),    # 2024: Admin Code 28-320.3.1.1
    ("Natural Gas",     "kBtu", 0.00005311,   0.00005311),
    ("District Steam",  "kBtu", 0.00004493,   0.0000432),   # 2024: Admin Code 28-320.3.1.1
    ("Fuel Oil #2",     "kBtu", 0.00007421,   0.00007421),
    ("Fuel Oil #4",     "kBtu", 0.00007529,   0.00007529),
    ("Fuel Oil #1",     "kBtu", 0.00007350,   0.00007350),  # rule table, 2024-2034
    ("Diesel #2",       "kBtu", 0.00007421,   0.00007421),  # rule table "Diesel", 2024-2034
    ("Propane",         "kBtu", 0.00006425,   0.00006425),  # rule table, 2024-2034
]
factor_rows = []
for fuel, unit, f2024, f2030 in FACTORS:
    factor_rows.append((fuel, 2024, unit, f2024))
    factor_rows.append((fuel, 2030, unit, f2030))
cur.executemany("INSERT INTO EmissionFactor VALUES (?, ?, ?, ?)", factor_rows)
 
conn.commit()

# Checks
for t in ("UseTypeMap", "EmissionLimit", "EmissionFactor"):
    print(f"{t:15} {cur.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0]:>5}")
 
unmapped_use = cur.execute("""
    SELECT COUNT(DISTINCT propertyuse_filing_id) FROM PropertyUse
    WHERE propertyuse_gfa > 0
      AND propertyuse_type NOT IN (SELECT map_use_type FROM UseTypeMap)
""").fetchone()[0]
unmapped_fuel = cur.execute("""
    SELECT COUNT(DISTINCT energyuse_filing_id) FROM EnergyUse
    WHERE energyuse_fuel NOT IN (SELECT DISTINCT factor_fuel FROM EmissionFactor)
""").fetchone()[0]
print("filings with an unmapped use type:", unmapped_use)
print("filings with a fuel that has no factor:", unmapped_fuel)
 
conn.close()
 
