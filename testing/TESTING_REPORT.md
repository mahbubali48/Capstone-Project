# LL97 Compliance and Optimization Tool
## Final Data Validation and Edge-Case Testing Report

Date: December 9, 2026

## 1. Testing Objective

The purpose of this testing was to verify database consistency,
building data coverage, compliance calculations, historical
emissions, API functionality, and retrofit recommendations.

Testing was repeated after the latest backend update.

## 2. Database Validation

All seven database tests were completed.

### Test 1: Missing Building Information
- Total building records: 16,459
- Total filing records: 78,368
- Missing building addresses: 277
- Missing building BINs: 277
- Filings with missing borough: 2,308

### Test 2: Multiple and Invalid BINs
- Records with multiple BINs: 1,963
- Invalid BIN placeholders: 7
- Total records with missing BIN information: 284

### Test 3: Records Requiring Review
- Filing penalty records requiring review: 2,045
- Fuel without a coefficient: 207
- Implausible energy use: 55
- No energy data: 1,204
- Unmapped use type or missing floor area: 579

### Test 4: Unknown and Inactive 2030 Projections
- Total projection records: 24,746
- Inactive properties: 4,909
- Missing activity status: 0
- Missing projected emissions: 0
- Missing projected emissions cap: 0
- Missing projected penalty: 0

### Test 5: Historical Emissions Coverage
- No historical data: 88 buildings
- One year: 679 buildings
- Two years: 718 buildings
- Three or more years: 14,974 buildings

### Test 6: Current Compliance
- Compliant: 14,797
- At Risk: 1,342
- Needs Review: 320
- Unknown: 0
- Negative penalties: 0
- Penalty calculation mismatches: 0

### Test 7: 2030 Property Projections
- Compliant: 8,645
- At Risk: 11,192
- Unknown: 4,909
- Negative penalties: 0
- Excess emissions mismatches: 0
- Penalty calculation mismatches: 0
- Activity status mismatches: 0

## 3. Full Live API Validation

The updated backend supports pagination across the complete
building dataset. All 83 pages were retrieved using a limit
of 200 buildings per request.

- Database buildings: 16,459
- API reported total: 16,459
- API records retrieved: 16,459
- Unique API BBLs: 16,459
- Duplicate BBLs: 0
- Missing buildings: 0
- Unexpected buildings: 0
- Current status mismatches: 0
- 2030 status mismatches: 0
- Penalty calculation mismatches: 0
- Negative penalties: 0

Result: PASSED

### Building-Level Compliance Distribution

| Status | Current | Projected 2030 |
|---|---:|---:|
| Compliant | 14,797 | 6,771 |
| At Risk | 1,342 | 9,168 |
| Needs Review | 320 | 0 |
| Unknown | 0 | 520 |

Approximately 55.7% of building records are projected to
be at risk under the 2030 limits.

Building-level API counts and property-level database counts
represent different units and should not be directly compared.

## 4. Historical Emissions API Testing

| BBL | Expected Records | Retrieved | Result |
|---|---:|---:|---|
| 1000057501 | 0 | 0 | Pass |
| 1000190024 | 1 | 1 | Pass |
| 1000110029 | 2 | 2 | Pass |
| 1000010010 | 4 | 4 | Pass |

All four representative historical emissions tests passed.

## 5. Missing Information and BIN Edge Cases

- Missing address and BIN fallback: 3 examples verified
- Multiple BIN retrieval: 2 examples verified
- Invalid BIN placeholder: Successfully retrieved
- Needs Review status and explanation: Verified
- Unknown 2030 status: Verified

The API successfully returned all seven sampled buildings.

## 6. Retrofit Optimizer Validation

### Property-Level Results

- Total PropertyStatus records: 25,735
- No recent data: 4,909
- Not evaluated: 989
- On track for 2030: 8,645
- Over 2030 cap: 11,192
- Retrofit projected to achieve compliance: 8,112
- Retrofit not projected to fully achieve compliance: 3,080

Approximately 72.5% of properties exceeding the 2030 cap
are projected to achieve compliance with their recommended
retrofit under the optimizer's assumptions.

### Financial Validation

- Negative retrofit costs: 0
- Negative five-year avoided penalties: 0
- Negative remaining annual penalties: 0

### Retrofit API Scenarios

| Scenario | BBL | Result |
|---|---|---|
| Successful retrofit | 1021090007 | Pass |
| Incomplete retrofit | 1013920028 | Pass |
| Already compliant | 3013070001 | Pass |
| No recent data | 4070210100 | Pass |
| Not evaluated | 2033050036 | Pass |
| Multiple property IDs | 2057080088 | Investigated |

Retrofit database-to-API comparisons:
- Buildings tested: 6
- Field mismatches: 0

### Multiple Property ID Investigation

BBL 2057080088 is associated with multiple property IDs.
The initial test selected a property marked not evaluated,
while the API selected property 31549355, which was over
the 2030 cap.

The returned retrofit information matched the selected
property's database record. No API field mismatch was found.

## 7. Search and Filter Testing

| Test | Total Matching | Records Checked | Mismatches |
|---|---:|---:|---:|
| BBL search | 1 | 1 | 0 |
| Brooklyn filter | 3,725 | 200 | 0 |
| Compliant filter | 14,797 | 200 | 0 |
| At Risk filter | 1,342 | 200 | 0 |
| Needs Review filter | 320 | 200 | 0 |

All five sampled search and filter tests passed.

## 8. Additional Findings and Recommendations

- BIN lists use inconsistent comma and semicolon separators.
- A duplicate BIN was identified in BBL 2023430014.
- Some building records contain very long BIN lists.
- Invalid BIN placeholders remain in the source data.
- Multiple property IDs may be associated with one BBL.
- Earlier testing identified projected penalties associated
  with inactive properties. Their display should be reviewed.
- Frontend handling of missing information, long BIN lists,
  historical charts, and unknown projections should be verified.
- The previous 500-record API limitation has been resolved
  through pagination.

## 9. Testing Limitations

- Retrofit API validation used six representative buildings.
- Search and filter validation used sampled results.
- The underlying historical average used for 2030 projections
  was not independently recalculated.
- The optimizer's decision-making algorithm, cost assumptions,
  and real-world effectiveness were not independently verified.
- Full frontend, deployment, and end-to-end testing are
  outside the scope of this report.

## 10. Conclusion

All seven database checks were repeated successfully.
The complete dataset of 16,459 buildings was retrieved
through the updated API with no missing, duplicate, or
unexpected building records.

No status or penalty calculation inconsistencies were
detected by the full API validation script. Representative
historical emissions, retrofit, search, and filter tests
also returned the expected results.

Remaining data-quality limitations were documented for
team review.

## 11. Testing Files

- test_edge_cases.py: Database testing script
- testing_results.txt: Database testing results
- test_live_api.py: Full API validation script
- live_api_results.txt: Full API validation results
- TESTING_REPORT.md: Final testing report

Additional sampled API checks were performed through the
terminal and summarized in this report.

All database testing was performed using read-only SQLite
connections. No original database records, backend source
code, or frontend source code were modified during testing.
