## Live API Testing

The npm dependency installation issue was resolved, and the backend successfully connected to the SQLite database.

### Compliance and Penalty Validation
- API records tested: 500
- Current status mismatches: 0
- Projected status mismatches: 0
- Penalty calculation mismatches: 0

### Historical Emissions Validation
- No historical data: Passed
- One year of data: Passed
- Two years of data: Passed
- Three or more years of data: Passed

### Missing Information and Multiple BINs
- Missing address fallback: 3/3 passed
- Missing BIN fallback: 3/3 passed
- Missing borough fallback: 3/3 passed
- Multiple BIN retrieval: Passed

### Compliance Edge Cases
- Needs Review status: Verified
- Unknown 2030 status for an inactive property: Verified

## Additional Findings

- Some BINs use commas, while others use semicolons.
- A duplicate BIN was identified in BBL 2023430014.
- Some building records contain extremely long BIN lists.
- Inactive properties may return projected penalties despite having an Unknown status.
- The Buildings API currently returns a maximum of 500 records.

## Limitations and Recommendations

- Frontend verification is recommended to ensure missing information, multiple BINs, and historical charts are displayed appropriately.
- BIN formatting and duplicate identifiers should be reviewed.
- The 500-record API limit should be reviewed to determine whether it is intentional.
- The display of projected penalties for inactive properties should be reviewed.
- The underlying historical average used for 2030 projections has not been independently validated.

## Conclusion

All seven initial database checks and representative live API edge-case tests were completed successfully. No inconsistencies were detected in the tested current and projected penalty calculations.

Several data formatting and display-related edge cases were identified and documented for further team review.

## Testing Files

- `test_edge_cases.py` — Python database testing script
- `testing_results.txt` — Recorded database testing results
- `TESTING_REPORT.md` — Database and live API testing summary

Database tests were performed using a read-only SQLite connection. No original database records, backend source code, or frontend source code were modified.