from pathlib import Path
import difflib
import pandas as pd

CLEAN = Path("cleaned")

MINE = CLEAN / "ll84_2022_2024_cp0_cp1_FINAL_CLEAN.csv"
THEIRS = CLEAN / "ll84_2019_2020_combined.csv"

read = dict(dtype={"Property Id": str, "NYC Borough, Block and Lot (BBL)": str,
                   "NYC Building Identification Number (BIN)": str}, low_memory=False)
a = pd.read_csv(MINE, **read)
b = pd.read_csv(THEIRS, **read)
print(f"mine:   {a.shape}\ntheirs: {b.shape}")

# 1. column names
only_a = [c for c in a.columns if c not in b.columns]
only_b = [c for c in b.columns if c not in a.columns]
print("\nonly in mine:", only_a)
print("only in theirs:", only_b)
for c in only_b:   # likely renames / spelling differences
    print(f"  {c!r} looks like ->", difflib.get_close_matches(c, only_a, n=2, cutoff=0.6))
print("same order:", [c for c in a.columns if c in b.columns] == [c for c in b.columns if c in a.columns])

# 2. types of shared columns
shared = [c for c in a.columns if c in b.columns]
dt = pd.DataFrame({"mine": a[shared].dtypes.astype(str), "theirs": b[shared].dtypes.astype(str)})
print("\ndtype mismatches:\n", dt[dt["mine"] != dt["theirs"]])

# 3. formatting of key columns
def check(df, name):
    print(f"\n[{name}]")
    if "NYC Borough, Block and Lot (BBL)" in df:
        bbl = df["NYC Borough, Block and Lot (BBL)"].dropna().astype(str)
        print("  BBL not 10-digit:", (~bbl.str.fullmatch(r"[1-5]\d{9}")).sum(), "of", len(bbl))
    print("  years:", sorted(df["year"].dropna().unique().tolist()) if "year" in df else "no 'year' column")
    print("  duplicate property-years:",
          df.duplicated(["Property Id", "year"]).sum() if {"Property Id", "year"} <= set(df.columns) else "n/a")
    leftover = (df.select_dtypes(include="object") == "Not Available").sum().sum()
    print("  leftover 'Not Available' cells:", leftover)
    if "bbls_all" in df:
        seps = df["bbls_all"].dropna().astype(str).str.extract(r"(\D)")[0].value_counts().to_dict()
        print("  bbls_all separators:", seps)
    for f in ["is_covered", "has_ghg", "cp0_art320_2024", "cp1_art320_2026"]:
        if f in df:
            print(f"  {f} values:", df[f].dropna().unique().tolist())

check(a, "mine"); check(b, "theirs")

# 4. magnitude check on shared number columns (catches unit mix-ups)
num = [c for c in shared if pd.api.types.is_numeric_dtype(a[c]) and pd.api.types.is_numeric_dtype(b[c])]
med = pd.DataFrame({"mine": a[num].median(), "theirs": b[num].median()})
med["ratio"] = (med["theirs"] / med["mine"]).round(2)
print("\nmedians (ratio far from 1 = check units):\n", med[(med["ratio"] < 0.5) | (med["ratio"] > 2)])