# Backend Work: Cleaning and Merging Datasets, Loading into an SQLite Database, Designing the Optimization Algorithm

## Requirements

Python 3 with `pandas` and `openpyxl` (for reading the covered buildings list):

```bash
pip install pandas openpyxl
```

## Building the database

From the project root, run these in order:

```bash
python3 load_csv.py        # creates ll97.db from schema.sql, the cleaned CSV and the covered buildings list
python3 load_lookups.py    # fills the LL97 lookup tables (emission factors, limits, use-type map)
python3 -c "import sqlite3; c=sqlite3.connect('ll97.db'); c.executescript(open('emissions_views.sql').read())"
```

The last step creates the views `FilingEmissions`, `FilingCap` and `FilingPenalty`, which calculate each filing's LL97 emissions, emissions cap and penalty. `ll97.db` isn't in the repo, so rebuild it with these commands.

To sanity-check the results, open `checks.sql` in DBeaver and run each query. It covers coverage, the compliance rate, the largest penalties and the median penalty.
