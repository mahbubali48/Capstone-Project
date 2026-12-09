const Database = require('better-sqlite3')
const path = require('path')

const databasePath = path.join(__dirname, '../../ll97.db')

const db = new Database(databasePath, {
  readonly: true,
})

db.pragma('foreign_keys = ON')

const baseline2030Rows = db
  .prepare(`
    SELECT
      property_id,
      property_name,
      pathway,
      borough,
      latitude,
      longitude,
      main_use_type,
      building_class,
      gfa_sqft,
      n_years_used,
      first_year_used,
      latest_year,
      is_active,
      baseline_tco2e,
      cap_tco2e,
      excess_tco2e,
      penalty_usd
    FROM Baseline2030
  `)
  .all()

const baseline2030ByPropertyId = new Map(
  baseline2030Rows.map((row) => [
    String(row.property_id),
    row,
  ]),
)

const propertyStatusRows = db
  .prepare(`
    SELECT
      property_id,
      property_name,
      pathway,
      borough,
      latitude,
      longitude,
      main_use_type,
      building_class,
      status,
      baseline_tco2e,
      cap_tco2e,
      excess_tco2e,
      penalty_usd,
      retrofit_tier,
      retrofit_effort,
      retrofit_cost_usd,
      retrofit_avoided_penalty_5yr,
      retrofit_remaining_penalty_yr,
      retrofit_complies
    FROM PropertyStatus
  `)
  .all()

const propertyStatusByPropertyId = new Map(
  propertyStatusRows.map((row) => [
    String(row.property_id),
    row,
  ]),
)

console.log(
  `Cached ${baseline2030Rows.length} Baseline2030 records`,
)

console.log(
  `Cached ${propertyStatusRows.length} PropertyStatus records`,
)

module.exports = {
  db,
  baseline2030ByPropertyId,
  propertyStatusByPropertyId,
}