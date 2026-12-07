const express = require('express')
const db = require('../db/database')

const router = express.Router()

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
          b.building_bins AS bin,
          b.building_address AS address,
          b.building_zip AS zip,
          rf.filing_borough AS borough,
          rf.filing_type_self_selected AS buildingType,
          rf.filing_gfa_self_reported AS squareFeet,
          e.emission_total_tco2e AS emissions,
          rf.filing_year AS year
        FROM Building b
        JOIN ranked_filings rf
          ON rf.fb_building_bbl = b.building_bbl
          AND rf.row_num = 1
        LEFT JOIN Emission e
          ON e.emission_filing_id = rf.filing_id
        ORDER BY b.building_address
        LIMIT 500
      `)
      .all()

    res.json(buildings)
  } catch (error) {
    console.error('Failed to load buildings:', error)

    res.status(500).json({
      message: 'Failed to load buildings.',
    })
  }
})

router.get('/:bbl', (req, res) => {
  try {
    const { bbl } = req.params

    const building = db
      .prepare(`
        SELECT
          b.building_bbl AS id,
          b.building_bbl AS bbl,
          b.building_bins AS bin,
          b.building_address AS address,
          b.building_zip AS zip,
          f.filing_borough AS borough,
          f.filing_type_self_selected AS buildingType,
          f.filing_gfa_self_reported AS squareFeet,
          e.emission_total_tco2e AS emissions,
          e.emission_total_intensity AS emissionsIntensity,
          f.filing_year AS year
        FROM Building b
        JOIN FilingBBL fb
          ON fb.fb_building_bbl = b.building_bbl
        JOIN Filing f
          ON f.filing_id = fb.fb_filing_id
        LEFT JOIN Emission e
          ON e.emission_filing_id = f.filing_id
        WHERE b.building_bbl = ?
        ORDER BY f.filing_year DESC
        LIMIT 1
      `)
      .get(bbl)

    if (!building) {
      return res.status(404).json({
        message: 'Building not found.',
      })
    }

    const historicalEmissions = db
      .prepare(`
        SELECT
          f.filing_year AS year,
          e.emission_total_tco2e AS emissions
        FROM FilingBBL fb
        JOIN Filing f
          ON f.filing_id = fb.fb_filing_id
        JOIN Emission e
          ON e.emission_filing_id = f.filing_id
        WHERE fb.fb_building_bbl = ?
          AND e.emission_total_tco2e IS NOT NULL
        ORDER BY f.filing_year
      `)
      .all(bbl)

    res.json({
      ...building,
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