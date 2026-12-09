const express = require('express')

const {
  db,
  baseline2030ByPropertyId,
  propertyStatusByPropertyId,
} = require('../db/database')

const router = express.Router()

const historicalEmissionsCache = new Map()

const residentialUseTypes = new Set([
  'Multifamily Housing',
  'Residence Hall/Dormitory',
  'Senior Care Community',
  'Senior Living Community',
  'Other - Lodging/Residential',
])

function getComplianceStatus(penalty, excludedReason) {
  if (excludedReason) {
    return 'Needs Review'
  }

  if (penalty === null || penalty === undefined) {
    return 'Unknown'
  }

  return penalty > 0 ? 'At Risk' : 'Compliant'
}

function getProjected2030Status(penalty, isActive) {
  if (!isActive) {
    return 'Unknown'
  }

  if (penalty === null || penalty === undefined) {
    return 'Unknown'
  }

  return penalty > 0 ? 'At Risk' : 'Compliant'
}

function getBuildingTypeFromUseType(useType) {
  if (!useType) {
    return null
  }

  return residentialUseTypes.has(useType)
    ? 'residential'
    : 'commercial'
}

function getBoroughFromBbl(bbl) {
  if (!bbl) {
    return null
  }

  const boroughCode = String(bbl).trim().charAt(0)

  const boroughs = {
    1: 'MANHATTAN',
    2: 'BRONX',
    3: 'BROOKLYN',
    4: 'QUEENS',
    5: 'STATEN ISLAND',
  }

  return boroughs[boroughCode] || null
}

function normalizeBorough(value, bbl) {
  const normalized =
    typeof value === 'string'
      ? value.trim().toLowerCase()
      : ''

  const boroughMap = {
    manhattan: 'MANHATTAN',
    bronx: 'BRONX',
    brooklyn: 'BROOKLYN',
    queens: 'QUEENS',
    'staten is': 'STATEN ISLAND',
    'staten island': 'STATEN ISLAND',
  }

  return (
    boroughMap[normalized] ||
    getBoroughFromBbl(bbl)
  )
}

function attachBoroughFallback(building) {
  return {
    ...building,

    borough: normalizeBorough(
      building.borough,
      building.bbl,
    ),
  }
}

function attach2030Projection(building) {
  const baseline = baseline2030ByPropertyId.get(
    String(building.propertyId),
  )

  if (!baseline) {
    return {
      ...building,

      buildingType:
        getBuildingTypeFromUseType(
          building.filingPropertyType,
        ),

      mainUseType: null,
      grossFloorArea: null,

      projected2030Emissions: null,
      projected2030Limit: null,
      projected2030ExcessEmissions: null,
      projectedPenalty: null,
      projectionYearsUsed: null,
      projectionFirstYear: null,
      projectionLatestYear: null,
      projected2030Active: 0,
      projected2030Status: 'Unknown',
    }
  }

  return {
    ...building,

    buildingType:
      baseline.building_class,

    mainUseType:
      baseline.main_use_type,

    grossFloorArea:
      baseline.gfa_sqft,

    projected2030Emissions:
      baseline.baseline_tco2e,

    projected2030Limit:
      baseline.cap_tco2e,

    projected2030ExcessEmissions:
      baseline.excess_tco2e,

    projectedPenalty:
      baseline.penalty_usd,

    projectionYearsUsed:
      baseline.n_years_used,

    projectionFirstYear:
      baseline.first_year_used,

    projectionLatestYear:
      baseline.latest_year,

    projected2030Active:
      baseline.is_active,

    projected2030Status:
      getProjected2030Status(
        baseline.penalty_usd,
        baseline.is_active,
      ),
  }
}

function attachRetrofitData(building) {
  const propertyStatus =
    propertyStatusByPropertyId.get(
      String(building.propertyId),
    )

  if (!propertyStatus) {
    return {
      ...building,

      property2030Status: null,

      retrofitAvailable: false,
      retrofitTier: null,
      retrofitEffort: null,
      retrofitCost: null,
      retrofitAvoidedPenalty5yr: null,
      retrofitRemainingPenaltyYr: null,
      retrofitComplies: null,
    }
  }

  const hasRetrofit =
    propertyStatus.retrofit_tier !== null &&
    propertyStatus.retrofit_tier !== undefined &&
    String(
      propertyStatus.retrofit_tier,
    ).trim() !== ''

  return {
    ...building,

    property2030Status:
      propertyStatus.status,

    retrofitAvailable:
      hasRetrofit,

    retrofitTier:
      propertyStatus.retrofit_tier,

    retrofitEffort:
      propertyStatus.retrofit_effort,

    retrofitCost:
      propertyStatus.retrofit_cost_usd,

    retrofitAvoidedPenalty5yr:
      propertyStatus.retrofit_avoided_penalty_5yr,

    retrofitRemainingPenaltyYr:
      propertyStatus.retrofit_remaining_penalty_yr,

    retrofitComplies:
      propertyStatus.retrofit_complies === null ||
      propertyStatus.retrofit_complies === undefined
        ? null
        : Number(
            propertyStatus.retrofit_complies,
          ) === 1,
  }
}

function getHistoricalEmissions(bbl) {
  const cacheKey = String(bbl)

  if (historicalEmissionsCache.has(cacheKey)) {
    return historicalEmissionsCache.get(cacheKey)
  }

  const historicalEmissions = db
    .prepare(`
      SELECT
        f.filing_year AS year,
        fp.ll97_tco2e AS emissions

      FROM FilingBBL fb

      JOIN Filing f
        ON f.filing_id = fb.fb_filing_id

      JOIN FilingPenalty fp
        ON fp.filing_id = f.filing_id
        AND fp.period_start = 2024

      WHERE fb.fb_building_bbl = ?
        AND fp.ll97_tco2e IS NOT NULL

      ORDER BY f.filing_year
    `)
    .all(cacheKey)

  historicalEmissionsCache.set(
    cacheKey,
    historicalEmissions,
  )

  return historicalEmissions
}

function getPositiveInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10)

  if (
    Number.isNaN(parsed) ||
    parsed < 1
  ) {
    return fallback
  }

  return parsed
}

const buildingListCte = `
  WITH ranked_filings AS (
    SELECT
      fb.fb_building_bbl,
      f.filing_id,
      f.filing_property_id,
      f.filing_year,
      f.filing_borough,
      f.filing_address,
      f.filing_bin,
      f.filing_type_self_selected,
      f.filing_gfa_self_reported,

      ROW_NUMBER() OVER (
        PARTITION BY fb.fb_building_bbl
        ORDER BY
          f.filing_year DESC,
          f.filing_id DESC
      ) AS row_num

    FROM FilingBBL fb

    JOIN Filing f
      ON f.filing_id = fb.fb_filing_id
  ),

  building_rows AS (
    SELECT
      b.building_bbl AS id,
      b.building_bbl AS bbl,

      COALESCE(
        b.building_bins,
        rf.filing_bin
      ) AS bin,

      COALESCE(
        b.building_address,
        rf.filing_address
      ) AS address,

      b.building_zip AS zip,

      rf.filing_id AS filingId,
      rf.filing_property_id AS propertyId,
      rf.filing_year AS year,

      CASE
        WHEN LOWER(TRIM(COALESCE(
          rf.filing_borough,
          ''
        ))) = 'manhattan'
          THEN 'MANHATTAN'

        WHEN LOWER(TRIM(COALESCE(
          rf.filing_borough,
          ''
        ))) = 'bronx'
          THEN 'BRONX'

        WHEN LOWER(TRIM(COALESCE(
          rf.filing_borough,
          ''
        ))) = 'brooklyn'
          THEN 'BROOKLYN'

        WHEN LOWER(TRIM(COALESCE(
          rf.filing_borough,
          ''
        ))) = 'queens'
          THEN 'QUEENS'

        WHEN LOWER(TRIM(COALESCE(
          rf.filing_borough,
          ''
        ))) IN (
          'staten is',
          'staten island'
        )
          THEN 'STATEN ISLAND'

        ELSE
          CASE SUBSTR(
            CAST(b.building_bbl AS TEXT),
            1,
            1
          )
            WHEN '1' THEN 'MANHATTAN'
            WHEN '2' THEN 'BRONX'
            WHEN '3' THEN 'BROOKLYN'
            WHEN '4' THEN 'QUEENS'
            WHEN '5' THEN 'STATEN ISLAND'
            ELSE NULL
          END
      END AS borough,

      rf.filing_type_self_selected
        AS filingPropertyType,

      rf.filing_gfa_self_reported
        AS squareFeet,

      current.ll97_tco2e
        AS emissions,

      current.cap_tco2e
        AS "limit",

      current.excess_tco2e
        AS excessEmissions,

      current.penalty_usd
        AS currentPenalty,

      current.excluded_reason
        AS excludedReason,

      CASE
        WHEN current.excluded_reason IS NOT NULL
          THEN 'Needs Review'

        WHEN current.penalty_usd IS NULL
          THEN 'Unknown'

        WHEN current.penalty_usd > 0
          THEN 'At Risk'

        ELSE 'Compliant'
      END AS status

    FROM Building b

    JOIN ranked_filings rf
      ON rf.fb_building_bbl =
        b.building_bbl
      AND rf.row_num = 1

    LEFT JOIN FilingPenalty current
      ON current.filing_id =
        rf.filing_id
      AND current.period_start = 2024
  )
`

function getListFilters(req) {
  const search =
    typeof req.query.search === 'string'
      ? req.query.search.trim()
      : ''

  const borough =
    typeof req.query.borough === 'string'
      ? req.query.borough.trim()
      : ''

  const status =
    typeof req.query.status === 'string'
      ? req.query.status.trim()
      : ''

  const conditions = []
  const parameters = []

  if (search) {
    const pattern = `%${search}%`

    conditions.push(`
      (
        LOWER(address) LIKE LOWER(?)
        OR CAST(bin AS TEXT) LIKE ?
        OR CAST(bbl AS TEXT) LIKE ?
      )
    `)

    parameters.push(
      pattern,
      pattern,
      pattern,
    )
  }

  if (
    borough &&
    borough.toLowerCase() !== 'all'
  ) {
    conditions.push(
      'LOWER(borough) = LOWER(?)',
    )

    parameters.push(borough)
  }

  if (
    status &&
    status.toLowerCase() !== 'all'
  ) {
    conditions.push('status = ?')
    parameters.push(status)
  }

  return {
    whereClause:
      conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '',

    parameters,
  }
}

/*
 * GET /api/buildings
 *
 * Examples:
 *
 * /api/buildings?page=1&limit=100
 * /api/buildings?page=2&limit=150
 * /api/buildings?page=1&limit=200
 * /api/buildings?search=madison
 * /api/buildings?borough=Queens
 * /api/buildings?status=At%20Risk
 */
router.get('/', (req, res) => {
  try {
    const requestedPage =
      getPositiveInteger(
        req.query.page,
        1,
      )

    const requestedLimit =
      getPositiveInteger(
        req.query.limit,
        100,
      )

    const limit = Math.min(
      requestedLimit,
      200,
    )

    const {
      whereClause,
      parameters,
    } = getListFilters(req)

    const countResult = db
      .prepare(`
        ${buildingListCte}

        SELECT
          COUNT(*) AS total

        FROM building_rows

        ${whereClause}
      `)
      .get(...parameters)

    const total =
      Number(countResult?.total) || 0

    const totalPages =
      total === 0
        ? 1
        : Math.ceil(total / limit)

    const page = Math.min(
      requestedPage,
      totalPages,
    )

    const offset =
      (page - 1) * limit

    const buildings = db
      .prepare(`
        ${buildingListCte}

        SELECT
          *

        FROM building_rows

        ${whereClause}

        ORDER BY
          address,
          bbl

        LIMIT ?
        OFFSET ?
      `)
      .all(
        ...parameters,
        limit,
        offset,
      )

    const result = buildings.map(
      (building) =>
        attach2030Projection(building),
    )

    res.json({
      buildings: result,

      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    })
  } catch (error) {
    console.error(
      'Failed to load buildings:',
      error,
    )

    res.status(500).json({
      message: 'Failed to load buildings.',
    })
  }
})

/*
 * GET /api/buildings/:id
 */
router.get('/:id', (req, res) => {
  try {
    const building = db
      .prepare(`
        WITH latest_filing AS (
          SELECT
            f.filing_id,
            f.filing_property_id,
            f.filing_year,
            f.filing_borough,
            f.filing_address,
            f.filing_bin,
            f.filing_type_self_selected,
            f.filing_gfa_self_reported

          FROM FilingBBL fb

          JOIN Filing f
            ON f.filing_id = fb.fb_filing_id

          WHERE fb.fb_building_bbl = ?

          ORDER BY
            f.filing_year DESC,
            f.filing_id DESC

          LIMIT 1
        )

        SELECT
          b.building_bbl AS id,
          b.building_bbl AS bbl,

          COALESCE(
            b.building_bins,
            lf.filing_bin
          ) AS bin,

          COALESCE(
            b.building_address,
            lf.filing_address
          ) AS address,

          b.building_zip AS zip,

          lf.filing_id AS filingId,
          lf.filing_property_id AS propertyId,
          lf.filing_year AS year,
          lf.filing_borough AS borough,

          lf.filing_type_self_selected
            AS filingPropertyType,

          lf.filing_gfa_self_reported
            AS squareFeet,

          current.ll97_tco2e AS emissions,
          current.cap_tco2e AS "limit",
          current.excess_tco2e AS excessEmissions,
          current.penalty_usd AS currentPenalty,
          current.excluded_reason AS excludedReason

        FROM Building b

        JOIN latest_filing lf
          ON 1 = 1

        LEFT JOIN FilingPenalty current
          ON current.filing_id = lf.filing_id
          AND current.period_start = 2024

        WHERE b.building_bbl = ?
      `)
      .get(
        req.params.id,
        req.params.id,
      )

    if (!building) {
      return res.status(404).json({
        message: 'Building not found.',
      })
    }

    const historicalEmissions =
      getHistoricalEmissions(
        req.params.id,
      )

    const withBorough =
      attachBoroughFallback(building)

    const withStatus = {
      ...withBorough,

      status: getComplianceStatus(
        withBorough.currentPenalty,
        withBorough.excludedReason,
      ),

      historicalEmissions,
    }

    const withProjection =
      attach2030Projection(withStatus)

    res.json(
      attachRetrofitData(
        withProjection,
      ),
    )
  } catch (error) {
    console.error(
      'Failed to load building:',
      error,
    )

    res.status(500).json({
      message: 'Failed to load building.',
    })
  }
})

module.exports = router