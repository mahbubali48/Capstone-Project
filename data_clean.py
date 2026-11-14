# %% Setup
from pathlib import Path
import pandas as pd
import numpy as np

try:
    BASE = Path(__file__).parent
except NameError:
    BASE = Path.cwd()
RAW = BASE / "raw"
CLEAN = BASE / "cleaned"
CLEAN.mkdir(exist_ok=True)

log = []

def log_step(step, df, note=""):
    log.append({"step": step, "rows": len(df), "cols": df.shape[1], "note": note})
    print(f"[{step}] rows={len(df):,} cols={df.shape[1]} {note}")

# %% Step 1: load LL84
ll84 = pd.read_csv(
    RAW / "ll84_2023_present.csv",
    dtype={
        "Property ID": str,
        "Parent Property ID": str,
        "NYC Borough, Block and Lot (BBL)": str,
        "NYC Building Identification Number (BIN)": str,
    },
    low_memory=False,
)

COLUMN_MAP = {
    "Property ID": "Property Id",
    "Parent Property ID": "Parent Property Id",
    "Postal Code": "Postcode",
    "Calendar Year": "year",
}
matched = [k for k in COLUMN_MAP if k in ll84.columns]
ll84 = ll84.rename(columns=COLUMN_MAP)
log_step("1 raw LL84 loaded", ll84, f"{len(matched)} of {len(COLUMN_MAP)} columns renamed")

# %% Step 2: inspect
ll84.info(verbose=True, show_counts=True)
print(ll84["Year Ending"].head(10))
print(ll84["Year Ending"].value_counts().head(10))
print(ll84["NYC Borough, Block and Lot (BBL)"].str.len().value_counts(dropna=False))

# %%
bbl = ll84["NYC Borough, Block and Lot (BBL)"]
lens = bbl.str.len()
for n in [12, 13, 21, 25]:
    print(n, bbl[lens == n].drop_duplicates().head(3).tolist())


# %% Step 4: parse BBLs
import re

bbl_col = "NYC Borough, Block and Lot (BBL)"

# columns this step creates; dropped first so the cell is safe to rerun
ll84 = ll84.drop(columns=["row_id", "bbl_clean", "bbls_all", "n_bbls"], errors="ignore")
ll84["row_id"] = ll84.index

SEP = re.compile(r"[;,:\s]+")      # semicolon, comma, colon, or whitespace between BBLs

BOROUGH_LETTERS = {"m": "1", "x": "2", "k": "3", "q": "4", "s": "5"}

def normalize_one_bbl(x):
    """One BBL string -> 10-digit string (borough + 5-digit block + 4-digit lot), or NA."""
    if pd.isna(x):
        return pd.NA
    x = str(x).strip()
    x = re.sub(r"[/\u2013\u2014]", "-", x)             # slashes, en/em dashes -> hyphen

    candidate = None
    if "-" in x:
        parts = x.split("-")
        if len(parts) == 2 and len(parts[0]) == 6 and parts[0].isdigit() and parts[1].isdigit():
            parts = [parts[0][0], parts[0][1:], parts[1]]   # 307776-0026 -> 3, 07776, 0026
        if len(parts) == 3 and parts[0].lower() in BOROUGH_LETTERS:
            parts[0] = BOROUGH_LETTERS[parts[0].lower()]    # q-00872-0036 -> 4-00872-0036
        if len(parts) == 3 and all(p.isdigit() for p in parts):
            borough, block, lot = (int(p) for p in parts)   # int() drops extra leading zeros
            candidate = f"{borough}{block:05d}{lot:04d}"
    else:
        candidate = x

    if candidate is not None and candidate.isdigit() and len(candidate) == 10 and candidate[0] in "12345":
        return candidate

    # fallback: dashes in the wrong place, but the digits alone form a valid BBL
    digits = re.sub(r"\D", "", x)
    if len(digits) == 10 and digits[0] in "12345":
        return digits
    return pd.NA

# split each cell into individual BBL strings (cells with no digits become an empty list)
bbl_long = ll84[["row_id", bbl_col]].copy()
bbl_long["bbl_raw"] = bbl_long[bbl_col].map(
    lambda s: [p for p in SEP.split(re.sub(r"\s*-\s*", "-", s.strip())) if p]
              if isinstance(s, str) and any(ch.isdigit() for ch in s) else []
)
bbl_long = bbl_long.explode("bbl_raw")
bbl_long["bbl_clean"] = bbl_long["bbl_raw"].map(normalize_one_bbl)

# save everything that still can't be parsed, for inspection and slides
bad = bbl_long[bbl_long["bbl_clean"].isna()]
bad.to_csv(CLEAN / "ll84_bad_bbl_values.csv", index=False)

# keep valid BBLs, one row per (property-year, BBL)
bbl_long = bbl_long.dropna(subset=["bbl_clean"]).drop_duplicates(["row_id", "bbl_clean"])

# summarize back to one row per LL84 row
per_row = bbl_long.groupby("row_id").agg(
    bbl_clean=("bbl_clean", "first"),       # first valid BBL, for joining to other datasets
    bbls_all=("bbl_clean", ";".join),       # all valid BBLs, standardized
    n_bbls=("bbl_clean", "size"),
)
ll84 = ll84.join(per_row, on="row_id")

n_no_bbl = ll84["bbl_clean"].isna().sum()
n_not_avail = (ll84[bbl_col].str.strip() == "Not Available").sum()
print(len(bad), "unusable BBL values")
print(n_no_bbl, "rows with no valid BBL at all, of which", n_not_avail, "are 'Not Available'")
print(ll84["n_bbls"].value_counts().sort_index())
log_step("4 BBLs parsed", ll84, f"{n_no_bbl} rows with no valid BBL")

# %% Checking outlier BBL properties, one has up to 48 in on cell it's probably a campus

big = ll84[ll84["n_bbls"] == ll84["n_bbls"].max()]
print(big[["Property Id", "Property Name", "year", "n_bbls",
           "Primary Property Type - Self Selected"]])
print(big["bbls_all"].iloc[0][:200])

multi = ll84[ll84["n_bbls"] > 1]
print(len(multi), "rows,", multi["Property Id"].nunique(), "distinct properties with 2+ BBLs")

# %%

multi = ll84[ll84["n_bbls"] > 1]

# does the BBL list change between years for the same property?
lists_per_prop = multi.groupby("Property Id")["bbls_all"].nunique()
print((lists_per_prop > 1).sum(), "of", len(lists_per_prop),
      "multi-BBL properties have a different BBL list in different years")

# what's behind the 7-BBL spike?
seven = ll84[ll84["n_bbls"] == 7]
print(seven["Property Id"].nunique(), "distinct properties with exactly 7 BBLs")
print(seven.groupby(["Property Id", "Property Name"]).size().sort_values(ascending=False).head(10))

# %% Step 5: load CBL and prepare flags
cbl = pd.read_excel(RAW / "cbl_cy25.xlsx", sheet_name="LL97 CBL", dtype=str)
cbl.columns = [
    "bbl", "cbl_bins", "cbl_address", "cbl_zip",
    "cp0_art320_2024", "cp1_art320_2026", "cp2_art320_2035",
    "cp3_art321_one_time", "cp4_city_portfolio",
]
log_step("5 CBL loaded", cbl)

cbl["bbl_clean"] = cbl["bbl"].map(normalize_one_bbl)
print(cbl["bbl_clean"].isna().sum(), "CBL rows with an unusable BBL")

cp_cols = ["cp0_art320_2024", "cp1_art320_2026", "cp2_art320_2035",
           "cp3_art321_one_time", "cp4_city_portfolio"]
for c in cp_cols:
    cbl[c] = cbl[c].notna()          # "X" -> True, blank -> False

# %% Step 6: dedupe CBL
n_dupes = cbl["bbl_clean"].duplicated().sum()
cbl = cbl.dropna(subset=["bbl_clean"]).drop_duplicates(subset="bbl_clean")
log_step("6 CBL deduplicated", cbl, f"{n_dupes} duplicate rows dropped")
# %%

# %% Step 7: match against the CBL
matches = bbl_long.merge(
    cbl[["bbl_clean"] + cp_cols],
    on="bbl_clean",
    how="inner",
    validate="m:1",
)

flags = matches.groupby("row_id")[cp_cols].max()       # True if ANY of the row's BBLs has the flag
flags["n_flags"] = flags[cp_cols].sum(axis=1)
flags["cp0_only"] = flags["cp0_art320_2024"] & (flags["n_flags"] == 1)
flags["no_flags"] = flags["n_flags"] == 0
flags["n_bbls_in_cbl"] = matches.groupby("row_id").size()

covered = ll84.join(flags, on="row_id", how="inner")
log_step("7 filtered to CBL-covered", covered,
         f"{len(ll84) - len(covered)} rows not in CBL")

# %% Step 8: sanity checks
print(len(covered), "of", len(ll84), "rows covered")
print("row_id unique:", covered["row_id"].is_unique)
print(covered.duplicated(["Property Id", "year"]).sum(), "duplicate property-years")

print("\nRows per year (covered vs total):")
print(pd.DataFrame({
    "total": ll84["year"].value_counts().sort_index(),
    "covered": covered["year"].value_counts().sort_index(),
}).assign(pct=lambda d: (100 * d["covered"] / d["total"]).round(1)))

print("\nDistinct properties covered:", covered["Property Id"].nunique(),
      "of", ll84["Property Id"].nunique())
print("CBL BBLs matched:", matches["bbl_clean"].nunique(), "of", cbl["bbl_clean"].nunique())

print("\ncp0_only:")
print(covered["cp0_only"].value_counts())
print(covered[cp_cols].sum())

print("\nProperties only partly in the CBL (multi-BBL):",
      (covered["n_bbls_in_cbl"] < covered["n_bbls"]).sum(), "rows")

uncovered = ll84[~ll84["row_id"].isin(covered["row_id"])]
print("\nUncovered rows with no valid BBL:", uncovered["bbl_clean"].isna().sum(),
      "| with a valid BBL not in the CBL:", uncovered["bbl_clean"].notna().sum())

# %% Step 8b: investigate duplicate property-years
dup_mask = covered.duplicated(["Property Id", "year"], keep=False)
dups = covered[dup_mask].sort_values(["Property Id", "year", "row_id"])
print(dups["Property Id"].nunique(), "properties involved;", len(dups), "rows")
print(dups.groupby(["Property Id", "year"]).size().value_counts())    # copies per property-year

# exact copies across every original column?
derived = ["row_id", "bbl_clean", "bbls_all", "n_bbls"]
orig_cols = [c for c in ll84.columns if c not in derived]
print(covered[orig_cols].duplicated().sum(), "rows are exact copies of another row")

# for a non-identical pair, which columns differ?
pair = dups[dups["Property Id"] == dups["Property Id"].iloc[0]].head(2)
diff_cols = [c for c in orig_cols if pair[c].nunique(dropna=False) > 1]
print(pair[diff_cols].T)
# %%

# %% Step 8c: characterize the duplicates
dup_mask = covered.duplicated(["Property Id", "year"], keep=False)
dups = covered[dup_mask].copy()
g = dups.groupby(["Property Id", "year"])

derived = ["row_id", "bbl_clean", "bbls_all", "n_bbls"]
orig_cols = [c for c in ll84.columns if c not in derived]

# how many duplicate groups differ in each column?
differs = (g[orig_cols].nunique(dropna=False) > 1).sum()
print("Columns that differ within duplicate groups (of", g.ngroups, "groups):")
print(differs[differs > 0].sort_values(ascending=False).head(15))
print("BBL set differs in", (g["bbls_all"].nunique() > 1).sum(), "groups")

# does the submission date parse?
fmt = "%m/%d/%Y %I:%M:%S %p"
sub = pd.to_datetime(dups["Report Submission Date"], format=fmt, errors="coerce")
print(sub.isna().sum(), "unparseable submission dates among duplicates")
# %%

print([c for c in ll84.columns if "GHG" in c or "Emissions" in c])

# %% 9. Dedupe: keep the latest submission per property-year
key = ["Property Id", "year"]
need = key + ["Report Submission Date", "row_id"]
missing = [c for c in need if c not in ll84.columns]
print("missing columns:", missing)   # should be []
assert not missing

ll84["Report Submission Date"] = pd.to_datetime(ll84["Report Submission Date"], errors="coerce")

ll84 = ll84.sort_values(key + ["Report Submission Date", "row_id"])
ll84["n_submissions"] = ll84.groupby(key)["row_id"].transform("size")

is_latest = ~ll84.duplicated(subset=key, keep="last")
superseded = ll84[~is_latest]
ll84 = ll84[is_latest].copy()

superseded.to_csv(CLEAN / "ll84_superseded_filings.csv", index=False)
log_step("9 dedupe: keep latest submission", ll84, f"{len(superseded):,} older filings archived")
print(f"kept {len(ll84):,} rows, archived {len(superseded):,}")
print(ll84.duplicated(subset=key).sum(), "duplicates remaining (should be 0)")

# %% 9b. Magnitude check: how much do resubmissions change the numbers?
key = ["Property Id", "year"]

cand = [c for c in ll84.columns
        if any(w in c.lower() for w in ["ghg", "site eui", "energy star score"])
        and "unit" not in c.lower()]
print("candidate columns:", cand)

kept = ll84[key + cand].set_index(key)
old = superseded[key + cand].set_index(key)

rows = []
for c in cand:
    o = pd.to_numeric(old[c], errors="coerce")
    k = pd.to_numeric(kept[c], errors="coerce").reindex(old.index)
    both = o.notna() & k.notna() & (o != 0)
    if both.sum() == 0:
        continue
    pct = ((k[both] - o[both]) / o[both] * 100).abs()
    rows.append({
        "column": c,
        "pairs compared": int(both.sum()),
        "changed (any)": int((k[both] != o[both]).sum()),
        "changed >1%": int((pct > 1).sum()),
        "changed >10%": int((pct > 10).sum()),
        "median % change": round(pct.median(), 2),
        "max % change": round(pct.max(), 1),
    })

mag = pd.DataFrame(rows)
print(mag.to_string(index=False))
# %% To find the fuel use columns to include in our column list

[c for c in ll84.columns if any(w in c.lower() for w in
 ["use - ", "kwh", "therms", "kbtu", "fuel", "steam", "gas", "largest property", "2nd largest", "3rd largest"])
 and "intensity" not in c.lower()]


# %% 9d. Merge LL97 flags back onto the deduped table
if "is_covered" not in ll84.columns:          # guard against double-merge on rerun
    flag_cols = flags.columns.tolist()
    ll84 = ll84.merge(flags, left_on="row_id", right_index=True, how="left", validate="1:1")

    ll84["is_covered"] = ll84["row_id"].isin(flags.index)
    for c in flag_cols:
        if c in ("n_flags", "n_bbls_in_cbl"):
            ll84[c] = ll84[c].fillna(0).astype(int)
        else:
            ll84[c] = ll84[c].fillna(False).astype(bool)

print(f"{len(ll84):,} rows | covered: {ll84['is_covered'].sum():,} | "
      f"CP0-only: {ll84['cp0_only'].sum():,}")
log_step("9d merge LL97 flags", ll84, "left merge on row_id")

# %% 10. Trim to the agreed columns (makes a copy; ll84 stays intact)
import difflib

WANT = [
    "Property Id", "Parent Property Id", "Parent Property Name", "Property Name",
    "NYC Borough, Block and Lot (BBL)", "NYC Building Identification Number (BIN)",
    "year", "Year Ending", "Report Submission Date", "Address 1",
    "Primary Property Type - Self Selected",
    "Primary Property Type - Portfolio Manager-Calculated",
    "Largest Property Use Type", "Largest Property Use Type - Gross Floor Area (ft²)",
    "2nd Largest Property Use Type", "2nd Largest Property Use Type - Gross Floor Area (ft²)",
    "3rd Largest Property Use Type", "3rd Largest Property Use Type - Gross Floor Area (ft²)",
    "Year Built", "Number of Buildings", "Occupancy",
    "Site Energy Use (kBtu)", "Site EUI (kBtu/ft²)",
    "Total (Location-Based) GHG Emissions (Metric Tons CO2e)",
    "Total (Location-Based) GHG Emissions Intensity (kgCO2e/ft²)",
    "Direct GHG Emissions (Metric Tons CO2e)",
    "Indirect (Location-Based) GHG Emissions (Metric Tons CO2e)",
    "Indirect (Location-Based) GHG Emissions Intensity (kgCO2e/ft²)",
    "Electricity Use - Grid Purchase (kWh)",
    "Natural Gas Use (kBtu)", "Fuel Oil #1 Use (kBtu)", "Fuel Oil #2 Use (kBtu)",
    "Fuel Oil #4 Use (kBtu)", "Fuel Oil #5 & 6 Use (kBtu)", "Diesel #2 Use (kBtu)",
    "Kerosene Use (kBtu)", "Propane Use (kBtu)", "District Steam Use (kBtu)",
    "District Hot Water Use (kBtu)", "District Chilled Water Use (kBtu)",
    "Estimated Values - Energy", "Estimated Values - Water",
    "Alert - Energy Meter has Gaps", "Alert - Energy Meter has Overlaps",
    "Property GFA - Self-Reported (ft²)", "Property GFA - Calculated (Buildings) (ft²)",
    "Borough", "Latitude", "Longitude", "Community Board", "Council District",
    "Census Tract (2020)", "Neighborhood Tabulation Area (NTA) (2020)",
]
DERIVED = ["row_id", "bbls_all", "n_bbls", "n_bbls_in_cbl", "n_submissions", "is_covered"]
CP_COLS = ["cp0_art320_2024", "cp1_art320_2026", "cp2_art320_2035",
           "cp3_art321_one_time", "cp4_city_portfolio", "n_flags", "cp0_only", "no_flags"]

lower = {c.lower(): c for c in ll84.columns}
chosen, unresolved = [], []
for w in WANT:
    if w.lower() in lower:
        chosen.append(lower[w.lower()])
    else:
        unresolved.append(w)
        print("NOT FOUND:", w, "->", difflib.get_close_matches(w, ll84.columns, n=3, cutoff=0.5))

missing_extra = [c for c in DERIVED + CP_COLS if c not in ll84.columns]
print("missing derived/flag columns:", missing_extra)
assert not unresolved and not missing_extra, "fix names above before continuing"

slim = ll84[chosen + DERIVED + CP_COLS].copy()
print(f"{len(slim):,} rows x {slim.shape[1]} columns")   # expect 102,484 x 67
# %%

# %% 11a. Inspect non-numeric values in the columns that should be numbers
TEXT_COLS = {
    "Property Id", "Parent Property Id", "Parent Property Name", "Property Name",
    "NYC Borough, Block and Lot (BBL)", "NYC Building Identification Number (BIN)",
    "Year Ending", "Report Submission Date", "Address 1",
    "Primary Property Type - Self Selected",
    "Primary Property Type - Portfolio Manager-Calculated",
    "Largest Property Use Type", "2nd Largest Property Use Type", "3rd Largest Property Use Type",
    "Estimated Values - Energy", "Estimated Values - Water",
    "Alert - Energy Meter has Gaps", "Alert - Energy Meter has Overlaps",
    "Borough", "Census Tract (2020)", "Neighborhood Tabulation Area (NTA) (2020)",
    "bbls_all",
}
num_cols = [c for c in slim.columns
            if c not in TEXT_COLS and c not in DERIVED + CP_COLS and c != "year"]
print(len(num_cols), "columns to convert")

bad_tokens = {}
for c in num_cols:
    s = slim[c]
    if s.dtype == object or str(s.dtype).startswith("str"):
        conv = pd.to_numeric(s.str.replace(",", "", regex=False), errors="coerce")
        bad = s[conv.isna() & s.notna()]
        if len(bad):
            bad_tokens[c] = bad.value_counts().head(5).to_dict()

for c, toks in bad_tokens.items():
    print(f"{c}: {toks}")
# %%

# %% 11.Convert "Not Available" to real missing values and cast to numbers
text_lower = {c.lower() for c in TEXT_COLS}
num_cols = [c for c in slim.columns
            if c.lower() not in text_lower and c not in DERIVED + CP_COLS and c != "year"]

before_na = slim[num_cols].isna().sum().sum()
placeholders = (slim[num_cols] == "Not Available").sum().sum()

for c in num_cols:
    slim[c] = pd.to_numeric(
        slim[c].astype("string").str.replace(",", "", regex=False).replace("Not Available", pd.NA),
        errors="coerce")

after_na = slim[num_cols].isna().sum().sum()
print(f"{len(num_cols)} columns converted; placeholders {placeholders:,}, "
      f"new blanks {after_na - before_na:,} (should match)")

slim["Year Ending"] = pd.to_datetime(slim["Year Ending"], errors="coerce")
slim = slim.drop(columns=["Kerosene Use (kBtu)"])
slim["has_ghg"] = slim["Total (Location-Based) GHG Emissions (Metric Tons CO2e)"].notna()

print(slim["has_ghg"].value_counts())
log_step("11 numeric conversion", slim, "Not Available -> NA; dropped Kerosene; added has_ghg")
 
# %%
# %% 11b. Compliance pathway breakdown (deduped, covered rows only)
cov = slim[slim["is_covered"]]
flag5 = ["cp0_art320_2024", "cp1_art320_2026", "cp2_art320_2035",
         "cp3_art321_one_time", "cp4_city_portfolio"]

summary = pd.DataFrame({
    "rows": cov[flag5].sum(),
    "properties": [cov.loc[cov[f], "Property Id"].nunique() for f in flag5],
})
summary["% of covered rows"] = (summary["rows"] / len(cov) * 100).round(1)
print(summary)
print("\nflags per row:\n", cov["n_flags"].value_counts().sort_index())

combo = cov[flag5].apply(lambda r: "+".join(f.split("_")[0].upper() for f in flag5 if r[f]) or "none", axis=1)
print("\ntop combinations:\n", combo.value_counts().head(10))
# %%
# %% 12. Save the cleaned dataset
out = slim.copy()
if out["bbls_all"].map(lambda v: isinstance(v, (list, tuple))).any():
    out["bbls_all"] = out["bbls_all"].map(
        lambda v: ";".join(v) if isinstance(v, (list, tuple)) else v)

out = out.sort_values(["Property Id", "year"])
path = CLEAN / "ll84_2022_2024_all_cps_clean.csv"
out.to_csv(path, index=False)
log_step("on step 12 saved the cleaned CSV", out, str(path))

# round-trip check: reload and compare shape and a few key columns
back = pd.read_csv(path, dtype={"Property Id": str, "NYC Borough, Block and Lot (BBL)": str}, low_memory=False)
print(back.shape, "| duplicate property-years:", back.duplicated(["Property Id", "year"]).sum())
print(back["year"].value_counts().sort_index())
print(back[["is_covered", "cp0_only", "has_ghg"]].sum())
# %%
# %% 12b. Optimizer population: Keeping only CP0/CP1-only rows in the final final cleaned csv
other = ["cp2_art320_2035", "cp3_art321_one_time", "cp4_city_portfolio"]
pop = slim[(slim["cp0_art320_2024"] | slim["cp1_art320_2026"]) & ~slim[other].any(axis=1)].copy()
pop["pathway"] = np.where(pop["cp0_art320_2024"], "CP0", "CP1")

print(f"{len(pop):,} rows | {pop['Property Id'].nunique():,} properties")
print(pop["pathway"].value_counts())
print(pop.groupby("year")["has_ghg"].agg(["size", "sum"]))

if pop["bbls_all"].map(lambda v: isinstance(v, (list, tuple))).any():
    pop["bbls_all"] = pop["bbls_all"].map(lambda v: ";".join(v) if isinstance(v, (list, tuple)) else v)

pop.to_csv(CLEAN / "ll84_2022_2024_cp0_cp1_FINAL_CLEAN.csv", index=False)
log_step("12b CP0/CP1 population saved", pop, "excludes mixed-flag lots")
# %%
