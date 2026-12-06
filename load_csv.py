import csv
import sqlite3
import pandas as pd

#connecting to the creating database and creating empty tables at the beginning of each run of this script
#by executing the schema script 
conn = sqlite3.connect("ll97.db")
cur = conn.cursor()
with open("schema.sql", encoding="utf-8") as s:
    cur.executescript(s.read())

#encoding here to deal with things like "ft²" because linux uses utf-8 but windows doesn't,
#only god knows what it does
#creating an empty set to collect all of the BBLs from the rows so that I can match them up with the CBL to collect data
#for the Building table
bblset = set()
with open("cleaned/ll84_2019_2024_cp0_cp1_MERGED_FINAL.csv", newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        #the cleaned bbl(s) exist under the bbls_all column in the cleaned dataset and so used as a key here in the dictionary
        #to give a list of them if there are multiple, separated by ';'
        split_bbls = row["bbls_all"].split(';')

        for bbl in split_bbls:
            #to guard against empty strings
            if bbl:
                bblset.add(bbl)
#sanity checks
#print(len(bblset))
#print("" in bblset) #should be False since there aren't any blank string bbls

#reading the cbl file and normalizing the names to my cleaned, merged dataset
#as well as dropping duplicates and changing blank cells into None from their
#current "NaN" so that sqlite inserts a NULL for a blank cell attribute 
cbl = pd.read_excel("raw/cbl_cy25.xlsx", sheet_name="LL97 CBL", dtype=str)
cbl.columns = ["bbl", "bins", "address", "zip", "cp0", "cp1", "cp2", "cp3", "cp4"]
cbl["bbl"] = cbl["bbl"].str.strip()
cbl["cp0"] = cbl["cp0"].notna().astype(int)      # "X" -> 1, blank -> 0
cbl["cp1"] = cbl["cp1"].notna().astype(int)
cbl = cbl.drop_duplicates(subset="bbl")[["bbl", "bins", "address", "zip", "cp0", "cp1"]]
cbl = cbl.astype(object).where(cbl.notna(), None)   # NaN -> None, so SQLite gets NULL

#print(len(cbl), "CBL lots")                       # expect ~26,974

cbl_lookup = cbl.set_index("bbl")
cbl_lookup = cbl_lookup.to_dict("index")
#print(cbl_lookup["1000010010"]) #testing that cbl has been succesfully converted into a dictionary indexed by bbl

#Inserting the Building table's rows
found = 0
for bbl in bblset:
    info = cbl_lookup.get(bbl)  #the CBL dict for this lot or 'None' if it's not on the list
    if info is not None:
        found += 1
        values = (bbl, info["bins"],info["address"], info["zip"],
                  info["cp0"], info["cp1"] )
    else:
        values = (bbl, None, None, None, 0, 0)
    cur.execute("INSERT INTO Building VALUES (?, ?, ?, ?, ?, ?)", values)

#print(f"found {found:,} of {len(bblset):,} BBLs in the CBL") #so 98% of lots are on the CBL, the rest get NULLs

#another sanity check, we've got 16459 rows added which is exactly how many bbls are in bblset
""" cur.execute("SELECT COUNT(*) FROM Building")
count = cur.fetchall()
print(count) """

#Now inserting the the other 6 tables' data from the csv

#most properties have multiple years of data so trying to insert 
#something with the same property_id would violate the unique primary key
#so I opted to update the row entry with the newest entry's attribute vals

#some helper functions for Filing specifically, because the csv values are all strings
#and have to be converted to floats and ints and the text has to be stripped of whitespaces
def txt(v):
    v = v.strip()
    return None if v == "" else v

def num(v):
    v = v.strip()
    return None if v == "" else float(v)

def whole(v):
    v = v.strip()
    return None if v == "" else int(float(v))

def flag(v):
    v = v.strip()
    return 1 if v == "True" else 0

#A dictionary of fuel types, with their measurements for the EnergyUse table to loop over
FUELS = {
    "Electricity Use - Grid Purchase (kWh)": ("Electricity", "kWh"),
    "Natural Gas Use (kBtu)":                ("Natural Gas", "kBtu"),
    "Fuel Oil #1 Use (kBtu)":                ("Fuel Oil #1", "kBtu"),
    "Fuel Oil #2 Use (kBtu)":                ("Fuel Oil #2", "kBtu"),
    "Fuel Oil #4 Use (kBtu)":                ("Fuel Oil #4", "kBtu"),
    "Fuel Oil #5 & 6 Use (kBtu)":            ("Fuel Oil #5 & 6", "kBtu"),
    "Diesel #2 Use (kBtu)":                  ("Diesel #2", "kBtu"),
    "Propane Use (kBtu)":                    ("Propane", "kBtu"),
    "District Steam Use (kBtu)":             ("District Steam", "kBtu"),
    "District Hot Water Use (kBtu)":         ("District Hot Water", "kBtu"),
    "District Chilled Water Use (kBtu)":     ("District Chilled Water", "kBtu"),
}

#For the three property use types, for thePropertyUse table
USES = [
    (1, "Largest Property Use Type",     "Largest Property Use Type - Gross Floor Area (ft²)"),
    (2, "2nd Largest Property Use Type", "2nd Largest Property Use Type - Gross Floor Area (ft²)"),
    (3, "3rd Largest Property Use Type", "3rd Largest Property Use Type - Gross Floor Area (ft²)"),
]

with open("cleaned/ll84_2019_2024_cp0_cp1_MERGED_FINAL.csv", newline="", encoding="utf-8") as f:
    for row in csv.DictReader(f):
        #Property Table
        prop_values = (row["Property Id"], row["Parent Property Id"], row["role"])
        
        cur.execute("""
            INSERT INTO Property VALUES (?, ?, ?)
            ON CONFLICT(property_id) DO UPDATE SET
                property_parent_id = excluded.property_parent_id,
                property_role      = excluded.property_role
            """, prop_values)

        #Filing Table 
        filing_values = (whole(row["row_id"]), #1
                        txt(row["Property Id"]), #2
                        whole(row["year"]), #3
                        txt(row["Year Ending"]), #4
                        txt(row["Report Submission Date"]), #5
                        whole(row["n_submissions"]), #6
                        txt(row["pathway"]), #7
                        txt(row["Property Name"]), #8
                        txt(row["Address 1"]), #9
                        txt(row["NYC Building Identification Number (BIN)"]), #10
                        txt(row["Primary Property Type - Self Selected"]), #11
                        txt(row["Primary Property Type - Portfolio Manager-Calculated"]), #12
                        whole(row["Year Built"]), #13
                        whole(row["Number of Buildings"]), #14
                        whole(row["Occupancy"]), #15
                        num(row["Property GFA - Self-Reported (ft²)"]), #16
                        num(row["Property GFA - Calculated (Buildings) (ft²)"]), #17
                        num(row["Site Energy Use (kBtu)"]), #18
                        num(row["Site EUI (kBtu/ft²)"]), #19
                        txt(row["Estimated Values - Energy"]), #20
                        txt(row["Estimated Values - Water"]), #21
                        txt(row["Alert - Energy Meter has gaps"]), #22
                        txt(row["Alert - Energy Meter has overlaps"]), #23
                        txt(row["Borough"]), #24
                        num(row["Latitude"]), #25
                        num(row["Longitude"]), #26
                        whole(row["Community Board"]), #27
                        whole(row["Council District"]), #28
                        txt(row["Census Tract (2020)"]), #29
                        txt(row["Neighborhood Tabulation Area (NTA) (2020)"]), #30
                        whole(row["n_bbls"]), #31
                        whole(row["n_bbls_in_cbl"])  #32
                        )
        #I don't want to write out 32 question marks
        cur.execute("INSERT INTO Filing VALUES (" + ", ".join(["?"] * 32) + ")", filing_values)

        #Emission Table
        fid = whole(row["row_id"]) #gonna need this as a fk from Filing to Emission's pk
        emission_values = (fid,
                           num(row["Total (Location-Based) GHG Emissions (Metric Tons CO2e)"]),
                           num(row["Total (Location-Based) GHG Emissions Intensity (kgCO2e/ft²)"]),
                           num(row["Direct GHG Emissions (Metric Tons CO2e)"]),
                           num(row["Indirect (Location-Based) GHG Emissions (Metric Tons CO2e)"]),
                           num(row["Indirect (Location-Based) GHG Emissions Intensity (kgCO2e/ft²)"]),
                           flag(row["has_ghg"]))

        cur.execute("INSERT INTO Emission VALUES (?, ?, ?, ?, ?, ?, ?)", emission_values)

        #FilingBBL table, one row per lot that a filing covers
        for bbl in row["bbls_all"].split(";"):
            bbl = bbl.strip()
            if bbl:
                cur.execute("INSERT INTO FilingBBL VALUES (?, ?)", (fid, bbl))

        
        #EnergyUse Table
        for column, (fuel, unit) in FUELS.items():
            amount = num(row[column])
            if amount != None:
                cur.execute("INSERT INTO EnergyUse VALUES (?, ?, ?, ?)", (fid, fuel, amount, unit))
            
        #PropertyUse Table
        for rank, type_col, gfa_col in USES:
            use = txt(row[type_col])
            if use != None:
                cur.execute("INSERT INTO PropertyUse VALUES (?, ?, ?, ?)", 
                            (fid, rank, use, num(row[gfa_col])))
                
    

# #row counts for every table
# TABLES = ["Building", "Property", "Filing", "FilingBBL", "Emission", "EnergyUse",
#           "PropertyUse", "EmissionFactor", "EmissionLimit", "UseTypeMap"]
# for t in TABLES:
#     n = cur.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
#     print(f"{t:15} {n:>8,}")

# #sanity checks for foreign keys
# print("foreign key problems:", cur.execute("PRAGMA foreign_key_check").fetchall())   # expect []
# print("filings without an Emission row:",
#       cur.execute("SELECT COUNT(*) FROM Filing WHERE filing_id NOT IN "
#                   "(SELECT emission_filing_id FROM Emission)").fetchone()[0])      # expect 0

conn.commit()
conn.close()
        


        