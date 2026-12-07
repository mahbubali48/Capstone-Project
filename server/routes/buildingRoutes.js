const express = require('express')

const {
  db,
  baseline2030ByPropertyId,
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

function attachBoroughFallback(building) {
  const existingBorough =
    typeof building.borough === 'string'
      ? building.borough.trim()
      : building.borough

  return {
    ...building,

    borough:
      existingBorough ||
      getBoroughFromBbl(building.bbl),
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

/*
 * GET /api/buildings
 */
router.get('/', (req, res) => {
  try {
    const buildings = db
      .prepare(`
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
              ORDER BY f.filing_year DESC, f.filing_id DESC
            ) AS row_num

          FROM FilingBBL fb

          JOIN Filing f
            ON f.filing_id = fb.fb_filing_id
        )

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
          rf.filing_borough AS borough,

          rf.filing_type_self_selected
            AS filingPropertyType,

          rf.filing_gfa_self_reported
            AS squareFeet,

          current.ll97_tco2e AS emissions,
          current.cap_tco2e AS "limit",
          current.excess_tco2e AS excessEmissions,
          current.penalty_usd AS currentPenalty,
          current.excluded_reason AS excludedReason

        FROM Building b

        JOIN ranked_filings rf
          ON rf.fb_building_bbl = b.building_bbl
          AND rf.row_num = 1

        LEFT JOIN FilingPenalty current
          ON current.filing_id = rf.filing_id
          AND current.period_start = 2024

        ORDER BY COALESCE(
          b.building_address,
          rf.filing_address
        )

        LIMIT 500
      `)
      .all()

    const result = buildings.map((building) => {
      const withBorough =
        attachBoroughFallback(building)

      const withStatus = {
        ...withBorough,

        status: getComplianceStatus(
          withBorough.currentPenalty,
          withBorough.excludedReason,
        ),
      }

      return attach2030Projection(withStatus)
    })

    res.json(result)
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
      getHistoricalEmissions(req.params.id)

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

    res.json(
      attach2030Projection(withStatus),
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