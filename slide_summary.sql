-- Summary tables for the slides, from the retrofit optimizer results.
-- Needs the full pipeline to have run first (see README), ending with load_retrofit_results.py.
--
-- Run all of it from the terminal:
-- sqlite3 -header -column ll97.db < slide_summary.sql
-- or open it in DBeaver and run each query with Ctrl+Enter.
-- Dollar amounts are in millions (musd) unless noted.
 
.print "== 1. Headline =="
-- 1. Headline: active buildings over their 2030 cap, and what the optimizer found
SELECT COUNT(*)                                          AS over_cap_buildings,
       SUM(retrofit_complies)                            AS can_comply_with_a_tier,
       ROUND(100.0 * SUM(retrofit_complies) / COUNT(*), 1) AS pct_can_comply,
       SUM(retrofit_pays_off)                            AS pays_off_from_penalties_5yr,
       ROUND(SUM(retrofit_cost_usd) / 1e6, 1)            AS total_cost_musd,
       ROUND(SUM(retrofit_avoided_penalty_5yr) / 1e6, 1) AS avoided_penalty_5yr_musd
FROM RetrofitResult;
 
.print ""
.print "== 2. By effort level =="
-- 2. Buildings, cost and avoided penalty per effort level
--    low = Operational or Light, medium = Medium, high = Heavy or Deep,
--    not achievable = even Deep is not enough
SELECT retrofit_effort                                   AS effort,
       COUNT(*)                                          AS buildings,
       ROUND(SUM(retrofit_cost_usd) / 1e6, 1)            AS total_cost_musd,
       ROUND(SUM(retrofit_avoided_penalty_5yr) / 1e6, 1) AS avoided_penalty_5yr_musd
FROM RetrofitResult
GROUP BY retrofit_effort
ORDER BY CASE retrofit_effort WHEN 'low' THEN 1 WHEN 'medium' THEN 2
                              WHEN 'high' THEN 3 ELSE 4 END;
 
.print ""
.print "== 3. By tier =="
-- 3. Buildings per individual tier
SELECT retrofit_tier                                     AS tier,
       SUM(retrofit_complies = 1)                        AS complies,
       SUM(retrofit_complies = 0)                        AS not_enough,
       ROUND(AVG(retrofit_cost_usd))                     AS avg_cost_usd
FROM RetrofitResult
GROUP BY retrofit_tier
ORDER BY CASE retrofit_tier WHEN 'Operational' THEN 1 WHEN 'Light' THEN 2 WHEN 'Medium' THEN 3
                            WHEN 'Heavy' THEN 4 ELSE 5 END;
 
.print ""
.print "== 4. Residential vs. commercial =="
-- 4. Residential vs. commercial, by effort level (average cost in dollars)
SELECT b.building_class,
       r.retrofit_effort                                 AS effort,
       COUNT(*)                                          AS buildings,
       ROUND(AVG(r.retrofit_cost_usd))                   AS avg_cost_usd
FROM RetrofitResult r
JOIN Baseline2030 b ON b.property_id = r.retrofit_property_id
GROUP BY b.building_class, r.retrofit_effort
ORDER BY b.building_class,
         CASE r.retrofit_effort WHEN 'low' THEN 1 WHEN 'medium' THEN 2
                                WHEN 'high' THEN 3 ELSE 4 END;
 