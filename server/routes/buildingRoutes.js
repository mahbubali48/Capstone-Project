const express = require('express')
const db = require('../db/database')

const router = express.Router()

function getComplianceStatus(penalty, excludedReason) {
  if (excludedReason) {
    return 'Needs Review'
  }

  if (penalty === null || penalty === undefined) {
    return 'Unknown'
  }

  return penalty > 0 ? 'At Risk' : 'Compliant'
}

/*
 * GET /api/buildings
 *
 * Returns the latest filing for each building.
 * Compliance values come from FilingPenalty.
 */
router.get('/', (req, res) => {
  try {
    const buildings = db
      .prepare(`
        WITH ranked_filings AS (
          SELECT
            fb.fb_building_bbl,
            f.filing_id,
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

          COALESCE(b.building_bins, rf.filing_bin) AS bin,
          COALESCE(b.building_address, rf.filing_address) AS address,

          b.building_zip AS zip,

          rf.filing_id AS filingId,
          rf.filing_year AS year,
          rf.filing_borough AS borough,
          rf.filing_type_self_selected AS buildingType,
          rf.filing_gfa_self_reported AS squareFeet,

          current.ll97_tco2e AS emissions,
          current.cap_tco2e AS "limit",
          current.excess_tco2e AS excessEmissions,
          current.penalty_usd AS currentPenalty,
          current.excluded_reason AS excludedReason,

          future.ll97_tco2e AS projected2030Emissions,
          future.cap_tco2e AS projected2030Limit,
          future.excess_tco2e AS projected2030ExcessEmissions,
          future.penalty_usd AS projectedPenalty,
          future.excluded_reason AS projected2030ExcludedReason

        FROM Building b

        JOIN ranked_filings rf
          ON rf.fb_building_bbl = b.building_bbl
          AND rf.row_num = 1

        LEFT JOIN FilingPenalty current
          ON current.filing_id = rf.filing_id
          AND current.period_start = 2024

        LEFT JOIN FilingPenalty future
          ON future.filing_id = rf.filing_id
          AND future.period_start = 2030

        ORDER BY COALESCE(b.building_address, rf.filing_address)
        LIMIT 500
      `)
      .all()

    const result = buildings.map((building) => ({
      ...building,

      status: getComplianceStatus(
        building.currentPenalty,
        building.excludedReason,
      ),

      projected2030Status: getComplianceStatus(
        building.projectedPenalty,
        building.projected2030ExcludedReason,
      ),
    }))

    res.json(result)
  } catch (error) {
    console.error('Failed to load buildings:', error)

    res.status(500).json({
      message: 'Failed to load buildings.',
    })
  }
})

/*
 * GET /api/buildings/:id
 *
 * Returns one building using its BBL.
 * Uses the building's latest available filing.
 */
router.get('/:id', (req, res) => {
  try {
    const building = db
      .prepare(`
        WITH latest_filing AS (
          SELECT
            f.filing_id,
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
          ORDER BY f.filing_year DESC, f.filing_id DESC
          LIMIT 1
        )

        SELECT
          b.building_bbl AS id,
          b.building_bbl AS bbl,

          COALESCE(b.building_bins, lf.filing_bin) AS bin,
          COALESCE(b.building_address, lf.filing_address) AS address,

          b.building_zip AS zip,

          lf.filing_id AS filingId,
          lf.filing_year AS year,
          lf.filing_borough AS borough,
          lf.filing_type_self_selected AS buildingType,
          lf.filing_gfa_self_reported AS squareFeet,

          current.ll97_tco2e AS emissions,
          current.cap_tco2e AS "limit",
          current.excess_tco2e AS excessEmissions,
          current.penalty_usd AS currentPenalty,
          current.excluded_reason AS excludedReason,

          future.ll97_tco2e AS projected2030Emissions,
          future.cap_tco2e AS projected2030Limit,
          future.excess_tco2e AS projected2030ExcessEmissions,
          future.penalty_usd AS projectedPenalty,
          future.excluded_reason AS projected2030ExcludedReason

        FROM Building b

        JOIN latest_filing lf

        LEFT JOIN FilingPenalty current
          ON current.filing_id = lf.filing_id
          AND current.period_start = 2024

        LEFT JOIN FilingPenalty future
          ON future.filing_id = lf.filing_id
          AND future.period_start = 2030

        WHERE b.building_bbl = ?
      `)
      .get(req.params.id, req.params.id)

    if (!building) {
      return res.status(404).json({
        message: 'Building not found.',
      })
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
      .all(req.params.id)

    res.json({
      ...building,

      status: getComplianceStatus(
        building.currentPenalty,
        building.excludedReason,
      ),

      projected2030Status: getComplianceStatus(
        building.projectedPenalty,
        building.projected2030ExcludedReason,
      ),

      historicalEmissions,
    })
  } catch (error) {
    console.error('Failed to load building:', error)

    res.status(500).json({
      message: 'Failed to load building.',
    })
  }
})

module.exports = router