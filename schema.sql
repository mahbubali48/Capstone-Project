-- foreign key enforcement
PRAGMA foreign_keys = ON;

-- clean tables
DROP TABLE IF EXISTS RetrofitResult;
DROP TABLE IF EXISTS EnergyUse;
DROP TABLE IF EXISTS PropertyUse;
DROP TABLE IF EXISTS Emission;
DROP TABLE IF EXISTS FilingBBL; 
DROP TABLE IF EXISTS Filing;
DROP TABLE IF EXISTS Property;
DROP TABLE IF EXISTS Building;
DROP TABLE IF EXISTS UseTypeMap;
DROP TABLE IF EXISTS EmissionLimit;
DROP TABLE IF EXISTS EmissionFactor;

-- organizing the cleaned and merged dataset into 10 Tables
-- UseTypeMap, EmissionLimit, and EmissionFactor are just lookup tables
-- that will be used for emission calculations
CREATE TABLE EmissionFactor(
    factor_fuel TEXT NOT NULL,
    factor_period_start INTEGER NOT NULL,
    factor_unit TEXT,
    factor_tco2e_per_unit FLOAT,
    PRIMARY KEY (factor_fuel, factor_period_start)
);

CREATE TABLE EmissionLimit(
    limit_property_type TEXT NOT NULL,
    limit_period_start INTEGER NOT NULL,
    limit_tco2e_per_sqft FLOAT,
    PRIMARY KEY (limit_property_type, limit_period_start)
);

CREATE TABLE UseTypeMap(
    map_use_type TEXT PRIMARY KEY NOT NULL,
    map_rule_type TEXT
);

CREATE TABLE Building(
    building_bbl TEXT PRIMARY KEY NOT NULL,
    building_bins TEXT,
    building_address TEXT,
    building_zip TEXT,
    building_cp0 INTEGER CHECK(building_cp0 IN (0, 1)),
    building_cp1 INTEGER CHECK(building_cp1 IN (0, 1))
);

CREATE TABLE Property(
    property_id TEXT PRIMARY KEY NOT NULL,
    property_parent_id TEXT,
    property_role TEXT NOT NULL CHECK(property_role IN ('parent', 'child', 'standalone'))
);

CREATE TABLE Filing(
    filing_id INTEGER PRIMARY KEY,
    filing_property_id TEXT NOT NULL,
    filing_year INTEGER NOT NULL CHECK(filing_year BETWEEN 2019 AND 2030),
    filing_year_ending TEXT,
    filing_submission_date TEXT,
    filing_n_submissions INTEGER, 
    filing_pathway TEXT NOT NULL CHECK(filing_pathway IN ('CP0', 'CP1')),

    filing_property_name TEXT,
    filing_address TEXT,
    filing_bin TEXT,
    filing_type_self_selected TEXT,
    filing_type_pm_calculated TEXT,
    filing_year_built INTEGER,
    filing_num_buildings INTEGER,
    filing_occupancy INTEGER,
-- these two below should match up otherwise there's a data entry issue
    filing_gfa_self_reported FLOAT,
    filing_gfa_calculated FLOAT,
    filing_site_energy_kbtu FLOAT,
    filing_site_eui FLOAT,

    filing_est_values_energy TEXT,
    filing_est_values_water TEXT,
    filing_alert_gaps TEXT,
    filing_alert_overlaps TEXT,

    filing_borough TEXT,
    filing_latitude FLOAT,
    filing_longitude FLOAT,
    filing_community_board INTEGER,
    filing_council_district INTEGER,
    filing_census_tract TEXT,
    filing_nta TEXT,

    filing_n_bbls INTEGER,
    filing_n_bbls_in_cbl INTEGER,
    FOREIGN KEY (filing_property_id) REFERENCES Property(property_id),
    UNIQUE(filing_property_id, filing_year)
);

CREATE TABLE FilingBBL(
    fb_filing_id INTEGER NOT NULL,
    fb_building_bbl TEXT NOT NULL,
    PRIMARY KEY(fb_filing_id, fb_building_bbl),
    FOREIGN KEY(fb_filing_id) REFERENCES Filing(filing_id),
    FOREIGN KEY(fb_building_bbl) REFERENCES Building(building_bbl)
);

CREATE TABLE Emission(
    emission_filing_id INTEGER PRIMARY KEY,
    emission_total_tco2e FLOAT,
    emission_total_intensity FLOAT,
    emission_direct_tco2e FLOAT,
    emission_indirect_tco2e FLOAT,
    emission_indirect_intensity FLOAT,
    emission_has_ghg INTEGER,
    FOREIGN KEY(emission_filing_id) REFERENCES Filing(filing_id)
);

CREATE TABLE EnergyUse(
    energyuse_filing_id INTEGER NOT NULL,
    energyuse_fuel TEXT NOT NULL,
    energyuse_amount FLOAT,
    --energy units should be either 'kBtu', or 'kWh'
    energyuse_unit TEXT CHECK(energyuse_unit IN ('kBtu', 'kWh')),
    PRIMARY KEY(energyuse_filing_id, energyuse_fuel),
    FOREIGN KEY(energyuse_filing_id) REFERENCES Filing(filing_id)
);

CREATE TABLE PropertyUse(
    propertyuse_filing_id INTEGER NOT NULL,
    propertyuse_rank INTEGER NOT NULL CHECK (propertyuse_rank BETWEEN 1 AND 3),
    propertyuse_type TEXT,
    propertyuse_gfa FLOAT,
    PRIMARY KEY(propertyuse_filing_id, propertyuse_rank),
    FOREIGN KEY(propertyuse_filing_id) REFERENCES Filing(filing_id)
);



