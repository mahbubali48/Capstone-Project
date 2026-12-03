# harmonize_2019_2020.py
# Bring Sumaiya's 2019-2020 cleaned file into the same format as mine before merging,
# so both can be loaded into SQLite.
# Run from the project root. Restart the kernel and run cells top to bottom.
 
# %% 0. Setup: imports, paths, constants, helpers
from pathlib import Path
import re
import numpy as np
import pandas as pd
 
RAW = Path("raw")
CLEAN = Path("cleaned")
THEIRS = CLEAN / "ll84_2019_2020_combined.csv"
MINE = CLEAN / "ll84_2022_2024_cp0_cp1_FINAL_CLEAN.csv"
RAW_2019 = RAW / "Energy_and_Water_Data_Disclosure_for_Local_Law_84_2020_(Data_for_Calendar_Year_2019)_20261002.csv"
CBL_FILE = RAW / "cbl_cy25.xlsx"
OUT = CLEAN / "ll84_2019_2020_cp0_cp1_FINAL_CLEAN.csv"
OUT_SUPERSEDED = CLEAN / "ll84_2019_2020_superseded_filings.csv"
 
KEY = ["Property Id", "year"]
FLAG5 = ["cp0_art320_2024", "cp1_art320_2026", "cp2_art320_2035",
         "cp3_art321_one_time", "cp4_city_portfolio"]
FUELS = ["Natural Gas Use (kBtu)", "Fuel Oil #1 Use (kBtu)", "Fuel Oil #2 Use (kBtu)",
         "Fuel Oil #4 Use (kBtu)", "Fuel Oil #5 & 6 Use (kBtu)", "Diesel #2 Use (kBtu)",
         "Propane Use (kBtu)", "District Steam Use (kBtu)",
         "District Hot Water Use (kBtu)", "District Chilled Water Use (kBtu)"]
RENAME = {
    "Total GHG Emissions (Metric Tons CO2e)": "Total (Location-Based) GHG Emissions (Metric Tons CO2e)",
    "Total GHG Emissions Intensity (kgCO2e/ft²)": "Total (Location-Based) GHG Emissions Intensity (kgCO2e/ft²)",
    "Indirect GHG Emissions (Metric Tons CO2e)": "Indirect (Location-Based) GHG Emissions (Metric Tons CO2e)",
    "Indirect GHG Emissions Intensity (kgCO2e/ft²)": "Indirect (Location-Based) GHG Emissions Intensity (kgCO2e/ft²)",
    "Alert - Energy Meter has Gaps": "Alert - Energy Meter has gaps",
    "Alert - Energy Meter has Overlaps": "Alert - Energy Meter has overlaps",
    # NOTE: probably 2010 boundaries stored under the 2020 names
    "Census Tract": "Census Tract (2020)",
    "NTA": "Neighborhood Tabulation Area (NTA) (2020)",
}
BOROUGH_LETTERS = {"m": "1", "x": "2", "k": "3", "q": "4", "s": "5"}
 
 
def log_step(name, df, note=""):
    """Print-only logger (does not touch data_clean.py's cleaning_log.csv)."""
    print(f"[{name}] rows={len(df):,} cols={df.shape[1]} {note}")
 
 
def normalize_one_bbl(x):
    """Same BBL normalizer as data_clean.py step 4: returns a 10-digit string or NA."""
    if pd.isna(x):
        return pd.NA
    x = str(x).strip()
    x = re.sub(r"[/–—]", "-", x)
    candidate = None
    if "-" in x:
        parts = x.split("-")
        if len(parts) == 2 and len(parts[0]) == 6 and parts[0].isdigit() and parts[1].isdigit():
            parts = [parts[0][0], parts[0][1:], parts[1]]
        if len(parts) == 3 and parts[0].lower() in BOROUGH_LETTERS:
            parts[0] = BOROUGH_LETTERS[parts[0].lower()]
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            borough, block, lot = (int(p) for p in parts)
            candidate = f"{borough}{block:05d}{lot:04d}"
    else:
        candidate = x
    if candidate is not None and candidate.isdigit() and len(candidate) == 10 and candidate[0] in "12345":
        return candidate
    digits = re.sub(r"\D", "", x)
    if len(digits) == 10 and digits[0] in "12345":
        return digits
    return pd.NA
 
 
# %% 1. Load partner file and my schema
target_cols = pd.read_csv(MINE, nrows=0).columns.tolist()   # header only
b = pd.read_csv(THEIRS, dtype={"Property Id": str, "NYC Borough, Block and Lot (BBL)": str,
                               "NYC Building Identification Number (BIN)": str,
                               "bbls_all": str, "bbl_clean": str}, low_memory=False)
log_step("1 partner file loaded", b)
 
# %% 2. Rename older-release headers, drop what I dropped
b = b.rename(columns=RENAME)
b = b.drop(columns=[c for c in ["Kerosene Use (kBtu)", "bbl_clean"] if c in b.columns])
log_step("2 renamed", b)
 
# %% 3. Placeholders: text "Not Available" -> missing; unused fuels 0 -> missing
text_cols = b.select_dtypes(include=["object", "str"]).columns
b[text_cols] = b[text_cols].replace("Not Available", pd.NA)
for c in FUELS:
    if c in b.columns:
        b[c] = pd.to_numeric(b[c], errors="coerce").replace(0, np.nan)
print("leftover 'Not Available':", (b[text_cols] == "Not Available").sum().sum())
 
# %% 4. IDs and has_ghg
b["row_id"] = 1_000_000 + np.arange(len(b))   # never collides with my 0..103,258 range
b["has_ghg"] = b["Total (Location-Based) GHG Emissions (Metric Tons CO2e)"].notna()
print("all Report Submission Date blank:", b["Report Submission Date"].isna().all())
 
# %% 5a. Inspect duplicate property-years
dups = b[b.duplicated(KEY, keep=False)].sort_values(KEY)
print(f"{len(dups):,} rows in {dups.groupby(KEY).ngroups:,} duplicate groups")
print("by year:", dups.drop_duplicates(KEY)["year"].value_counts().to_dict())
for _, g in list(dups.groupby(KEY))[:3]:
    differs = [c for c in g.columns if c != "row_id" and g[c].astype(str).nunique() > 1]
    print("\n", g[KEY + differs[:8]].T)
 
# %% 5b. Is "later row in the file" = "more recently modified"? (checks the raw 2019 file)
r = pd.read_csv(RAW_2019,
                usecols=lambda c: c.lower() in {"property id", "last modified date - property"},
                dtype=str, low_memory=False)
r.columns = [c.lower() for c in r.columns]
r["mod"] = pd.to_datetime(r["last modified date - property"], errors="coerce")
r["pos"] = range(len(r))
d = r[r.duplicated("property id", keep=False)]
g = d.groupby("property id")
later_row = d.loc[g["pos"].idxmax()].set_index("property id")["mod"]
newest = g["mod"].max()
tie = g["mod"].nunique() <= 1
print(f"{g.ngroups} duplicate groups in raw 2019")
print("later row is newest:  ", int(((later_row == newest) & ~tie).sum()))
print("later row is OLDER:   ", int(((later_row != newest) & ~tie).sum()))
print("same date (can't tell):", int(tie.sum()))
# If "OLDER" is ~0, keeping the later row (5c) is justified.
 
# %% 5c. Dedupe: keep the row with the most filled-in values; ties -> later row in file
b["_filled"] = b.notna().sum(axis=1)
b = b.sort_values(KEY + ["_filled", "row_id"], kind="mergesort")
b["n_submissions"] = b.groupby(KEY)["row_id"].transform("size")
keep = ~b.duplicated(KEY, keep="last")
b.loc[~keep].drop(columns="_filled").to_csv(OUT_SUPERSEDED, index=False)
b = b[keep].drop(columns="_filled").copy()
log_step("5c deduped", b, f"archived {(~keep).sum():,}; dups left: {b.duplicated(KEY).sum()}")
 
# %% 6. Load the LL97 Covered Buildings List (same as data_clean.py steps 5-6)
cbl = pd.read_excel(CBL_FILE, sheet_name="LL97 CBL", dtype=str)
cbl.columns = ["bbl", "cbl_bins", "cbl_address", "cbl_zip"] + FLAG5
cbl["bbl_clean"] = cbl["bbl"].map(normalize_one_bbl)
print(cbl["bbl_clean"].isna().sum(), "CBL rows with an unusable BBL")
for c in FLAG5:
    cbl[c] = cbl[c].notna()                      # "X" -> True, blank -> False
n_dupes = cbl["bbl_clean"].duplicated().sum()
cbl = cbl.dropna(subset=["bbl_clean"]).drop_duplicates(subset="bbl_clean")
log_step("6 CBL loaded + deduped", cbl, f"{n_dupes} duplicate rows dropped")   # expect ~26,974
 
# %% 7. Match each filing's BBLs to the CBL and attach flags
if "is_covered" not in b.columns:                # guard: never merge twice
    long = b[["row_id", "bbls_all"]].dropna().copy()
    long["bbl"] = long["bbls_all"].str.split(";")
    long = long.explode("bbl")
    long["bbl"] = long["bbl"].str.strip()
    m = long.merge(cbl[["bbl_clean"] + FLAG5], left_on="bbl", right_on="bbl_clean", how="inner")
 
    flags = m.groupby("row_id")[FLAG5].max().astype(bool)
    flags["n_bbls_in_cbl"] = m.groupby("row_id").size()
    flags["n_flags"] = flags[FLAG5].sum(axis=1)
    flags["cp0_only"] = flags["cp0_art320_2024"] & (flags["n_flags"] == 1)
    flags["no_flags"] = flags["n_flags"] == 0
 
    b = b.merge(flags, left_on="row_id", right_index=True, how="left", validate="1:1")
    b["is_covered"] = b["row_id"].isin(flags.index)
    for c in flags.columns:
        if c in ("n_flags", "n_bbls_in_cbl"):
            b[c] = b[c].fillna(0).astype(int)
        else:
            b[c] = b[c].fillna(False).astype(bool)
 
print(f"covered: {b['is_covered'].sum():,} of {len(b):,} ({b['is_covered'].mean():.0%})")
 
# %% 8. Filter to CP0/CP1-only lots (same rule as data_clean.py 12b), match my columns
other = ["cp2_art320_2035", "cp3_art321_one_time", "cp4_city_portfolio"]
pop = b[(b["cp0_art320_2024"] | b["cp1_art320_2026"]) & ~b[other].any(axis=1)].copy()
pop["pathway"] = np.where(pop["cp0_art320_2024"], "CP0", "CP1")
 
missing = [c for c in target_cols if c not in pop.columns]
extra = [c for c in pop.columns if c not in target_cols]
print("missing vs my schema:", missing)
print("extra (will be dropped):", extra)
assert not missing, "fix the names above before saving"
pop = pop[target_cols].sort_values(KEY)
 
# %% 9. Save and check
pop.to_csv(OUT, index=False)
back = pd.read_csv(OUT, dtype={"Property Id": str}, low_memory=False)
print(back.shape, "| dups:", back.duplicated(KEY).sum())
print(back.groupby("year").agg(rows=("row_id", "size"), with_ghg=("has_ghg", "sum")))
print(back["pathway"].value_counts())
