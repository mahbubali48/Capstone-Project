# Cleaning and Merging Datasets, Loading into an SQLite Database, Designing the Optimization Algorithm

<br>

## Prereqs:

Python 3 with `pandas` and `openpyxl` (for reading the covered buildings list)
g++ compiler
sqlite3 command line tool

```bash
pip install pandas openpyxl
```
<br>

## Building the database

From the project root, run these in order:

```bash
python3 load_csv.py        # creates ll97.db from schema.sql, the cleaned CSV and the covered buildings list
python3 load_lookups.py    # fills the LL97 lookup tables (emission factors, limits, use-type map)
python3 -c "import sqlite3; c=sqlite3.connect('ll97.db'); c.executescript(open('emissions_views.sql').read())"
```

The last step here creates the views `FilingEmissions`, `FilingCap`, and `FilingPenalty`. These three views calculate each filing's LL97 emissions, emissions cap, and penalty, respectively. `ll97.db` isn't in the repo because it's kinda huge, so rebuild it with the commands above.

For sanity-checking the results, run the queries in `checks.sql`. They cover coverage, the compliance rate, the largest penalties, and the median penalty. Either open the file in DBeaver and run each query, or if you prefer, run them all from the terminal:

```bash
sqlite3 -header -column ll97.db < checks.sql
```

This needs the `sqlite3` command-line tool by the way.

<br>

## Retrofit optimizer

Then after building the database run these commands to create the list of buildings that qualify for the optimization, as well as an optional summary table for the slideset

```bash
python3 export_optimizer_input.py                         # active buildings over their 2030 cap outputs to -> cleaned/optimizer_input.csv
g++ -std=c++17 -O2 retrofit_optimizer.cpp -o retrofit && ./retrofit # cheapest compliant tier per building outputs to -> cleaned/retrofit_results.csv
python3 load_retrofit_results.py                          # loads the results into ll97.db as RetrofitResult table rows
sqlite3 -header -column ll97.db < slide_summary.sql       # summary tables for the slides
```

For each building, the optimizer picks the cheapest retrofit tier from (`reference/retrofit_tiers.csv`) that brings its 2030 baseline emissions under its personal cap. If even the Deep tier isn't enough, it reports the remaining penalty. The `PropertyStatus` view combines each property's status, their 2030 numbers and a recommended retrofit for frontend convenience.

- **2030 baseline:** average of each property's last 3 evaluated years under the 2030–2034 rules. Only properties with a 2023 or 2024 filing are included.
- **"Pays off"** compares the retrofit cost with 5 years of avoided penalties (2030–2034). Does not include energy bill savings though.

<br>

## Files

| File | What it does |
|---|---|
| `data_clean.py` | Cleans the 2022–2024 LL84 data and matches it to the LL97 covered buildings list |
| `harmonize_2019_2020.py` | Brings the 2019–2020 cleaned data into the same format |
| `compare_datasets.py` | Checks that two cleaned files have matching columns and formats |
| `combine_years.py` | Merges both into `cleaned/ll84_2019_2024_cp0_cp1_MERGED_FINAL.csv` and removes parent/child double counting |
| `schema.sql` | Table definitions (10 tables) |
| `load_csv.py` | Loads the merged CSV and `raw/cbl_cy25.xlsx` into `ll97.db` |
| `load_lookups.py` | LL97 emission factors and limits from 1 RCNY §103-14 |
| `emissions_views.sql` | Views for emissions, caps and penalties per filing (`FilingEmissions`, `FilingCap`, `FilingPenalty`), the 2030 baseline per property (`Baseline2030`) and one status per property for the frontend (`PropertyStatus`) |
| `checks.sql` | Sanity-check queries |
| `export_optimizer_input.py` | Exports active buildings over their 2030 cap to `cleaned/optimizer_input.csv` |
| `reference/retrofit_tiers.csv` | Retrofit tiers: savings and cost per sq ft (Urban Green Council, 2019) |
| `retrofit_optimizer.cpp` | C++ optimizer: cheapest retrofit tier that brings each building under its 2030 cap, written to `cleaned/retrofit_results.csv` |
| `load_retrofit_results.py` | Loads the optimizer results into `ll97.db` as the `RetrofitResult` table |
| `slide_summary.sql` | Summary tables for the presentation |

<br>

## Assumptions for this Optimizer

- **Building Population:** CP0 and CP1 buildings only, the ones subject to Article 320 caps by 2030.
- **Filing Periods:** each filing is evaluated under the 2024–2029 and 2030–2034 rules, using that year's reported energy use (not yet a projection to 2030).
- **What was excluded from penalty calculations:**
  - filings using a fuel with no single LL97 coefficient like Fuel Oil #5 & 6, or district hot or chilled water
  - filings with no energy data
  - filings with property types not in the rule's table, unless those types are 10% or less of the floor area, in which case that area counts under the building's main use type
  - filings with a site EUI above 1,000 kBtu/ft², which are probably data errors because that's far above what the most energy intensive buildings (hospitals, labs) even use
- **Check:** about 8% of 2024 filings exceeded the 2024–2029 caps, which is consistent with the city's roughly 90% compliance rate with the current caps.
- **Sources for factors and limits:** [1 RCNY §103-14](https://www.nyc.gov/assets/buildings/rules/1_RCNY_103-14.pdf), plus Admin Code §28-320.3.1.1 for the 2024–2029 electricity, gas and steam coefficients.
- **Retrofit tiers** (`reference/retrofit_tiers.csv`): savings ranges and costs per sq ft from the Urban Green Council's 2019 *Retrofit Market Analysis*, Table 1 ([PDF](https://www.urbangreencouncil.org/wp-content/uploads/2022/11/2019.06.18-Urban-Green-Retrofit-Market-Analysis.pdf)). Savings use the midpoint of each range (40% for Deep). Costs are in 2019 dollars which I multiplied by 1.35 for today's (2026) prices (Turner Building Cost Index: 1149 in Q2 2019, 1552 in Q2 2026).

