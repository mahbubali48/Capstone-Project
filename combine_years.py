# combine_years.py
# Stack the harmonized 2019-2020 file and my 2022-2024 file into one CP0/CP1 dataset,
# resolve parent/child double counting, and save the final file for the SQLite load.
# Run from the project root (python3 combine_years.py, or cell by cell).
 
# %% 0. Setup
from pathlib import Path
import numpy as np
import pandas as pd
 
CLEAN = Path("cleaned")
OLD = CLEAN / "ll84_2019_2020_cp0_cp1_FINAL_CLEAN.csv"
NEW = CLEAN / "ll84_2022_2024_cp0_cp1_FINAL_CLEAN.csv"
OUT = CLEAN / "ll84_2019_2024_cp0_cp1_MERGED_FINAL.csv"
OUT_CHILDREN = CLEAN / "ll84_2019_2024_child_rows_dropped.csv"
KEY = ["Property Id", "year"]
 
read = dict(dtype={"Property Id": str, "Parent Property Id": str,
                   "NYC Borough, Block and Lot (BBL)": str,
                   "NYC Building Identification Number (BIN)": str, "bbls_all": str},
            low_memory=False)
 
# %% 1. Load and stack
old = pd.read_csv(OLD, **read)
new = pd.read_csv(NEW, **read)
assert old.columns.tolist() == new.columns.tolist(), "column mismatch"
 
combo = pd.concat([old, new], ignore_index=True)
 
# leftover text placeholders (covers my file if data_clean.py wasn't rerun with the fix)
txt = combo.select_dtypes(include=["object", "str"]).columns
combo[txt] = combo[txt].replace("Not Available", pd.NA)
 
assert combo.duplicated(KEY).sum() == 0, "overlapping property-years"
assert combo["row_id"].is_unique, "row_id collision"
print("stacked:", combo.shape)
 
# %% 2. Tag parent / child / standalone properties
pid = combo["Property Id"].astype(str)
par = combo["Parent Property Id"].astype(str)
is_child = combo["Parent Property Id"].notna() & ~par.str.startswith("Not Applicable") & (par != pid)
is_parent = pid.isin(par[is_child])
combo["role"] = np.select([is_parent, is_child], ["parent", "child"], default="standalone")
print("\nroles before:\n", pd.crosstab(combo["year"], combo["role"]))
 
# %% 3. Drop child rows whose parent filed the same year (avoid double counting)
#     Orphan children (no parent row that year) are kept.
parent_rows = set(zip(combo.loc[combo["role"] == "parent", "Property Id"].astype(str),
                      combo.loc[combo["role"] == "parent", "year"]))
parent_filed = pd.Series([(p, y) in parent_rows for p, y in
                          zip(combo["Parent Property Id"].astype(str), combo["year"])],
                         index=combo.index)
drop = (combo["role"] == "child") & parent_filed
 
combo.loc[drop].to_csv(OUT_CHILDREN, index=False)
combo = combo[~drop].copy()
print(f"\ndropped {drop.sum():,} child rows (archived); kept {len(combo):,}")
print("roles after:\n", pd.crosstab(combo["year"], combo["role"]))
 
# %% 4. Checks
print("\nrows per year:")
print(combo.groupby("year").agg(rows=("row_id", "size"), with_ghg=("has_ghg", "sum")))
 
print("\nBBL-years with more than one property:",
      int(combo.duplicated(["bbls_all", "year"]).sum()))
 
print("\nyears of data per property:")
print(combo.groupby("Property Id")["year"].nunique().value_counts().sort_index())
 
print("\nyears of data per BBL:")
print(combo.groupby("bbls_all")["year"].nunique().value_counts().sort_index())
 
# %% 5. Save
combo = combo.sort_values(KEY)
combo.to_csv(OUT, index=False)
print(f"\nsaved {OUT}  {combo.shape}")
