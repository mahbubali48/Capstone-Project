-- Run after load_csv.py and load_lookups.py, e.g.:
--   python3 -c "import sqlite3; c=sqlite3.connect('ll97.db'); c.executescript(open('views.sql').read())"
--
-- Every filing is evaluated under each period's rules (period_start 2024 = 2024-2029,
-- 2030 = 2030-2034), using that filing's reported energy use. This answers "what would
-- this year's usage cost under the 2024 rules / the 2030 rules"; projecting usage
-- forward to 2030 is a separate step.
 
DROP VIEW IF EXISTS FilingPenalty;
DROP VIEW IF EXISTS FilingCap;
DROP VIEW IF EXISTS FilingEmissions;
 
-- 1) LL97 emissions per filing and period: sum of fuel use x coefficient 
CREATE VIEW FilingEmissions AS
SELECT e.energyuse_filing_id                              AS filing_id,
       f.factor_period_start                              AS period_start,
       SUM(e.energyuse_amount * f.factor_tco2e_per_unit)  AS ll97_tco2e
FROM EnergyUse e
JOIN EmissionFactor f
  ON f.factor_fuel = e.energyuse_fuel
 AND f.factor_unit = e.energyuse_unit
GROUP BY e.energyuse_filing_id, f.factor_period_start;
 
-- 2) Cap per filing and period: sum of floor area x limit, with the 10% rule 
--    Each use row gets a rule type: its own mapped type, or, if unmapped uses are
--    <= 10% of the filing's floor area, the main (rank 1) use's mapped type.
--    Filings with any use that still has no rule type, or a missing floor area,
--    get no cap row (and are flagged as excluded in FilingPenalty).
CREATE VIEW FilingCap AS
WITH uses AS (
    SELECT pu.propertyuse_filing_id AS fid,
           pu.propertyuse_rank      AS use_rank,
           pu.propertyuse_gfa       AS gfa,
           m.map_rule_type    AS rule_type          -- NULL if the type is unmapped
    FROM PropertyUse pu
    LEFT JOIN UseTypeMap m ON m.map_use_type = pu.propertyuse_type
),
totals AS (
    SELECT fid,
           SUM(COALESCE(gfa, 0))                                            AS total_gfa,
           SUM(CASE WHEN rule_type IS NULL AND gfa > 0 THEN gfa ELSE 0 END) AS unmapped_gfa
    FROM uses
    GROUP BY fid
),
main AS (
    SELECT fid, rule_type AS main_rule_type FROM uses WHERE use_rank = 1
),
resolved AS (
    SELECT u.fid, u.gfa,
           CASE
               WHEN u.rule_type IS NOT NULL THEN u.rule_type
               WHEN u.gfa = 0 THEN 'zero-area'                           -- pools, EV chargers: no effect
               WHEN t.unmapped_gfa <= 0.10 * t.total_gfa THEN m.main_rule_type
           END AS rule_type
    FROM uses u
    JOIN totals t    ON t.fid = u.fid
    LEFT JOIN main m ON m.fid = u.fid
),
incomplete AS (
    SELECT DISTINCT fid FROM resolved
    WHERE rule_type IS NULL OR gfa IS NULL
)
SELECT r.fid                                   AS filing_id,
       l.limit_period_start                    AS period_start,
       SUM(r.gfa * l.limit_tco2e_per_sqft)     AS cap_tco2e
FROM resolved r
JOIN EmissionLimit l ON l.limit_property_type = r.rule_type
WHERE r.fid NOT IN (SELECT fid FROM incomplete)
GROUP BY r.fid, l.limit_period_start;
 
-- 3) Penalty per filing and period, with a reason when a filing can't be evaluated 
CREATE VIEW FilingPenalty AS
WITH periods AS (
    SELECT DISTINCT limit_period_start AS period_start FROM EmissionLimit
),
bad_fuel AS (
    SELECT DISTINCT energyuse_filing_id AS fid FROM EnergyUse
    WHERE energyuse_fuel NOT IN (SELECT factor_fuel FROM EmissionFactor)
),
base AS (
    SELECT fi.filing_id, fi.filing_property_id, fi.filing_year, fi.filing_pathway,
           p.period_start, e.ll97_tco2e, c.cap_tco2e,
           CASE
               WHEN bf.fid IS NOT NULL THEN 'fuel without a coefficient'
               WHEN fi.filing_site_eui > 1000 THEN 'implausible energy use (site EUI > 1,000)'
               WHEN e.ll97_tco2e IS NULL THEN 'no energy data'
               WHEN c.cap_tco2e IS NULL THEN 'unmapped use type or missing floor area'
           END AS excluded_reason
    FROM Filing fi
    CROSS JOIN periods p
    LEFT JOIN FilingEmissions e ON e.filing_id = fi.filing_id AND e.period_start = p.period_start
    LEFT JOIN FilingCap c       ON c.filing_id = fi.filing_id AND c.period_start = p.period_start
    LEFT JOIN bad_fuel bf       ON bf.fid = fi.filing_id
)
SELECT filing_id, filing_property_id, filing_year, filing_pathway, period_start,
       CASE WHEN excluded_reason IS NULL THEN ll97_tco2e END                   AS ll97_tco2e,
       CASE WHEN excluded_reason IS NULL THEN cap_tco2e END                    AS cap_tco2e,
       CASE WHEN excluded_reason IS NULL THEN MAX(ll97_tco2e - cap_tco2e, 0) END       AS excess_tco2e,
       CASE WHEN excluded_reason IS NULL THEN MAX(ll97_tco2e - cap_tco2e, 0) * 268 END AS penalty_usd,
       excluded_reason
FROM base;


-- 4) 2030 baseline emissions projection per property 
-- Average of the property's last up to 3 evaluated years, under the 2030-2034 rules:
-- "if usage stays as it has been recently, this is the 2030 picture".
-- The cap comes from the most recent filing (current floor area and uses).
DROP VIEW IF EXISTS Baseline2030;
CREATE VIEW Baseline2030 AS
WITH ranked AS (
    SELECT filing_id, filing_property_id AS property_id, filing_year, ll97_tco2e, cap_tco2e,
           ROW_NUMBER() OVER (PARTITION BY filing_property_id ORDER BY filing_year DESC) AS rn
    FROM FilingPenalty
    WHERE period_start = 2030 AND excluded_reason IS NULL
),
agg AS (
    SELECT property_id,
           COUNT(*)AS n_years_used,
           MIN(filing_year) AS first_year_used,
           MAX(filing_year) AS latest_year,
           MAX(CASE WHEN rn = 1 THEN filing_id END) AS latest_filing_id,
           AVG(ll97_tco2e) AS baseline_tco2e,
           MAX(CASE WHEN rn = 1 THEN cap_tco2e END) AS cap_tco2e
    FROM ranked
    WHERE rn <= 3
    GROUP BY property_id
),
uses AS (   -- floor area and main use type of each filing
    SELECT propertyuse_filing_id AS filing_id,
           SUM(propertyuse_gfa) AS gfa_sqft,
           MAX(CASE WHEN propertyuse_rank = 1 THEN propertyuse_type END) AS main_use_type
    FROM PropertyUse
    GROUP BY propertyuse_filing_id
)
SELECT a.property_id,
       f.filing_property_name AS property_name,
       f.filing_pathway AS pathway,
       f.filing_borough AS borough,
       f.filing_latitude AS latitude,
       f.filing_longitude AS longitude,
       u.main_use_type,
       CASE WHEN u.main_use_type IN ('Multifamily Housing', 'Residence Hall/Dormitory',
                                    'Senior Care Community', 'Senior Living Community',
                                    'Other - Lodging/Residential')
       THEN 'residential' ELSE 'commercial' END     AS building_class,
       u.gfa_sqft,
       --only filings with 2023-4 data are considered active and used in the optimizer
       a.n_years_used, a.first_year_used, a.latest_year, a.latest_year >= 2023 AS is_active,    
       a.baseline_tco2e, a.cap_tco2e,
       MAX(a.baseline_tco2e - a.cap_tco2e, 0) AS excess_tco2e,
       MAX(a.baseline_tco2e - a.cap_tco2e, 0) * 268 AS penalty_usd
FROM agg a
JOIN Filing f ON f.filing_id = a.latest_filing_id
LEFT JOIN uses u ON u.filing_id = a.latest_filing_id;

-- 5) One row per property for the frontend: status, 2030 numbers and the recommended retrofit
-- RetrofitResult is created later by load_retrofit_results.py, so query this view
-- only after the full pipeline has run to avoid non-existent table errors
DROP VIEW IF EXISTS PropertyStatus;
CREATE VIEW PropertyStatus AS
SELECT p.property_id,
       b.property_name, b.pathway, b.borough, b.latitude, b.longitude,
       b.main_use_type, b.building_class,
       CASE
           WHEN b.property_id IS NULL THEN 'not evaluated'
           WHEN NOT b.is_active       THEN 'no recent data'
           WHEN b.excess_tco2e > 0    THEN 'over 2030 cap'
           ELSE                            'on track for 2030'
       END AS status,
       b.baseline_tco2e, b.cap_tco2e, b.excess_tco2e, b.penalty_usd,
       r.retrofit_tier, r.retrofit_effort, r.retrofit_cost_usd,
       r.retrofit_avoided_penalty_5yr, r.retrofit_remaining_penalty_yr, r.retrofit_complies
FROM Property p
LEFT JOIN Baseline2030 b   ON b.property_id = p.property_id
LEFT JOIN RetrofitResult r ON r.retrofit_property_id = p.property_id;