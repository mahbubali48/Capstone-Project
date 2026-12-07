-- --checks.sql
-- --Sanity checks to rerun after any change to the pipeline
-- --load_csv.py -> load_lookups.py -> emissions_views.sql.
-- --Run each query on its own in DBeaver (Ctrl+Enter).
 
-- --Coverage: how many filings can be evaluated, and why the rest can't.
-- --Expect ~76k with no reason, and exclusions in the hundreds to ~1.2k each.
-- SELECT period_start, excluded_reason, COUNT(*) AS filings
-- FROM FilingPenalty
-- GROUP BY period_start, excluded_reason;
 
-- --Compliance, 2024 filings: share over the cap under each period's rules.
-- --Expect ~8% over under 2024 rules, that matches the city's ~90% compliance, ~56% under 2030 rules.
-- SELECT period_start,
--        COUNT(penalty_usd)                                          AS evaluated,
--        SUM(penalty_usd > 0)                                        AS over_cap,
--        ROUND(100.0 * SUM(penalty_usd > 0) / COUNT(penalty_usd), 1) AS pct_over,
--        ROUND(SUM(penalty_usd))                                     AS total_penalty_usd
-- FROM FilingPenalty
-- WHERE filing_year = 2024
-- GROUP BY period_start;
 
-- --Largest penalties, 2024 filings under 2024 rules.
-- --Look for implausible values like site EUI in the thousands, a tiny cap vs. emissions
-- SELECT p.filing_id, f.filing_property_name,
--        ROUND(p.ll97_tco2e)      AS tco2e,
--        ROUND(p.cap_tco2e)       AS cap,
--        ROUND(p.penalty_usd)     AS penalty,
--        ROUND(f.filing_site_eui) AS site_eui
-- FROM FilingPenalty p
-- JOIN Filing f ON f.filing_id = p.filing_id
-- WHERE p.filing_year = 2024 AND p.period_start = 2024
-- ORDER BY p.penalty_usd DESC
-- LIMIT 15;
 
-- --Median penalty among over-cap 2024 filings (not skewed by outliers).
-- --Expect ~$20k. A big gap from the average points to outliers.
-- SELECT penalty_usd AS median_penalty_usd
-- FROM FilingPenalty
-- WHERE filing_year = 2024 AND period_start = 2024 AND penalty_usd > 0
-- ORDER BY penalty_usd
-- LIMIT 1 OFFSET (SELECT COUNT(*) / 2 FROM FilingPenalty
--                 WHERE filing_year = 2024 AND period_start = 2024 AND penalty_usd > 0);
 
--2030 baseline: properties over their 2030 cap if usage stays at recent levels.
--The official headline numbers for the optimizer's input only using filings with
--data from 2023-4 as input for the optimizer because buildings whose mose recent
--filings are from 2019-2022 may be refiled under a different property_id, or just
--left the list completely, either way, a "2030 baseline" from old data isn't reliable.
-- SELECT COUNT(*)                                            AS properties,
--        SUM(excess_tco2e > 0)                               AS over_cap_2030,
--        ROUND(100.0 * SUM(excess_tco2e > 0) / COUNT(*), 1)  AS pct_over,
--        ROUND(SUM(penalty_usd))                             AS total_penalty_usd
-- FROM Baseline2030
-- WHERE is_active;

-- --Most recent evaluated year per property.
-- --Properties last seen in 2019-2020 may no longer file under that ID, the may be inactive or re-IDed
-- SELECT latest_year, COUNT(*) AS properties
-- FROM Baseline2030
-- GROUP BY latest_year
-- ORDER BY latest_year;

--Gives a commercial/residential split for buildings, how many buildings of each type
--are over the emissions cap, and the avg gross floor area of each type, 11,192 buildings are  over the cap
--Commercial buildings are somewhat more likely to be over, and larger on average, 
--so their retrofits will cost more per building, especially since commercial tier costs are higher.
SELECT building_class, COUNT(*) AS buildings, SUM(excess_tco2e > 0) AS over_cap,
       ROUND(AVG(gfa_sqft)) AS avg_gfa
FROM Baseline2030
WHERE is_active
GROUP BY building_class;