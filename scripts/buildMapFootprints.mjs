import fs from 'node:fs/promises'
import path from 'node:path'

const API_BASE_URL =
  process.env.LL97_API_BASE_URL ||
  'http://localhost:3000/api'

const NYC_DATASET_URL =
  'https://data.cityofnewyork.us/resource/5zhs-2jue.geojson'

const OUTPUT_PATH = path.resolve(
  'public/data/ll97-building-footprints.geojson',
)

const PAGE_SIZE = 200
const NYC_BBL_BATCH_SIZE = 125
const NYC_BIN_BATCH_SIZE = 125

const sleep = (milliseconds) =>
  new Promise((resolve) =>
    setTimeout(resolve, milliseconds),
  )

function normalizeBbl(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return ''
  }

  return String(value)
    .trim()
    .replace(/\.0+$/, '')
}

function normalizeBin(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return ''
  }

  const normalized = String(value)
    .trim()
    .replace(/\.0+$/, '')

  return /^\d{7}$/.test(normalized)
    ? normalized
    : ''
}

function getBuildingBins(value) {
  if (!value) {
    return []
  }

  return String(value)
    .split(',')
    .map((item) =>
      normalizeBin(item),
    )
    .filter(Boolean)
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    const body =
      await response.text()

    throw new Error(
      `Request failed (${response.status}) for ${url}\n${body.slice(
        0,
        500,
      )}`,
    )
  }

  return response.json()
}

async function loadAllLl97Buildings() {
  const buildings = []

  let page = 1
  let totalPages = 1

  console.log(
    `Loading LL97 buildings from ${API_BASE_URL}...`,
  )

  while (page <= totalPages) {
    const url = new URL(
      `${API_BASE_URL}/buildings`,
    )

    url.searchParams.set(
      'page',
      String(page),
    )

    url.searchParams.set(
      'limit',
      String(PAGE_SIZE),
    )

    const payload =
      await fetchJson(
        url.toString(),
      )

    if (
      !payload ||
      !Array.isArray(
        payload.buildings,
      ) ||
      !payload.pagination
    ) {
      throw new Error(
        'Unexpected response from LL97 building API.',
      )
    }

    buildings.push(
      ...payload.buildings,
    )

    totalPages =
      Number(
        payload.pagination
          .totalPages,
      ) || 1

    console.log(
      `LL97 page ${page}/${totalPages} loaded`,
    )

    page += 1
  }

  return buildings
}

function createBatches(
  values,
  size,
) {
  const batches = []

  for (
    let index = 0;
    index < values.length;
    index += size
  ) {
    batches.push(
      values.slice(
        index,
        index + size,
      ),
    )
  }

  return batches
}

function buildQueryUrl(
  field,
  values,
) {
  const url = new URL(
    NYC_DATASET_URL,
  )

  url.searchParams.set(
    '$select',
    [
      'the_geom',
      'base_bbl',
      'bin',
      'height_roof',
      'ground_elevation',
      'doitt_id',
    ].join(','),
  )

  const quotedValues =
    values
      .map(
        (value) =>
          `'${String(
            value,
          ).replace(
            /'/g,
            "''",
          )}'`,
      )
      .join(',')

  url.searchParams.set(
    '$where',
    `${field} in (${quotedValues})`,
  )

  url.searchParams.set(
    '$limit',
    '50000',
  )

  return url.toString()
}

async function fetchNycBatches({
  field,
  values,
  batchSize,
  label,
}) {
  const batches =
    createBatches(
      values,
      batchSize,
    )

  const features = []

  console.log('')
  console.log(
    `${label}: ${batches.length} batches`,
  )

  for (
    let index = 0;
    index < batches.length;
    index += 1
  ) {
    const url =
      buildQueryUrl(
        field,
        batches[index],
      )

    let payload = null

    for (
      let attempt = 1;
      attempt <= 3;
      attempt += 1
    ) {
      try {
        payload =
          await fetchJson(url)

        break
      } catch (error) {
        if (attempt === 3) {
          throw error
        }

        console.warn(
          `Batch ${
            index + 1
          } failed. Retrying...`,
        )

        await sleep(
          attempt * 1000,
        )
      }
    }

    if (
      payload?.type !==
        'FeatureCollection' ||
      !Array.isArray(
        payload.features,
      )
    ) {
      throw new Error(
        `Unexpected NYC response for batch ${
          index + 1
        }.`,
      )
    }

    features.push(
      ...payload.features,
    )

    console.log(
      `${label} ${
        index + 1
      }/${batches.length}: +${
        payload.features.length
      } footprints`,
    )

    await sleep(100)
  }

  return features
}

function getFeatureKey(
  feature,
) {
  const properties =
    feature.properties || {}

  if (
    properties.doitt_id !==
      null &&
    properties.doitt_id !==
      undefined
  ) {
    return `doitt:${String(
      properties.doitt_id,
    )}`
  }

  const baseBbl =
    normalizeBbl(
      properties.base_bbl,
    )

  const bin =
    normalizeBin(
      properties.bin,
    )

  return `fallback:${baseBbl}:${bin}:${JSON.stringify(
    feature.geometry,
  )}`
}

function getCleanGeometry(
  feature,
) {
  if (!feature?.geometry) {
    return null
  }

  if (
    feature.geometry.type !==
      'Polygon' &&
    feature.geometry.type !==
      'MultiPolygon'
  ) {
    return null
  }

  return feature.geometry
}

function addFeatureMatch({
  featureStore,
  feature,
  ll97Bbls,
  matchMethod,
}) {
  const geometry =
    getCleanGeometry(feature)

  if (!geometry) {
    return
  }

  const properties =
    feature.properties || {}

  const key =
    getFeatureKey(feature)

  const existing =
    featureStore.get(key)

  if (existing) {
    for (const bbl of ll97Bbls) {
      existing.ll97Bbls.add(
        bbl,
      )
    }

    existing.matchMethods.add(
      matchMethod,
    )

    return
  }

  const heightRoof =
    Number(
      properties.height_roof,
    )

  const groundElevation =
    Number(
      properties
        .ground_elevation,
    )

  featureStore.set(key, {
    geometry,

    baseBbl:
      normalizeBbl(
        properties.base_bbl,
      ) || null,

    bin:
      normalizeBin(
        properties.bin,
      ) || null,

    heightRoof:
      Number.isFinite(
        heightRoof,
      ) &&
      heightRoof > 0
        ? heightRoof
        : null,

    groundElevation:
      Number.isFinite(
        groundElevation,
      )
        ? groundElevation
        : null,

    doittId:
      properties.doitt_id ===
        null ||
      properties.doitt_id ===
        undefined
        ? null
        : String(
            properties.doitt_id,
          ),

    ll97Bbls:
      new Set(ll97Bbls),

    matchMethods:
      new Set([
        matchMethod,
      ]),
  })
}

function serializeFeature(
  storedFeature,
) {
  return {
    type: 'Feature',

    properties: {
      baseBbl:
        storedFeature.baseBbl,

      bin:
        storedFeature.bin,

      heightRoof:
        storedFeature.heightRoof,

      groundElevation:
        storedFeature
          .groundElevation,

      doittId:
        storedFeature.doittId,

      ll97Bbls:
        Array.from(
          storedFeature.ll97Bbls,
        ),

      matchMethods:
        Array.from(
          storedFeature
            .matchMethods,
        ),
    },

    geometry:
      storedFeature.geometry,
  }
}

async function main() {
  const buildings =
    await loadAllLl97Buildings()

  const buildingByBbl =
    new Map()

  const buildingsByBin =
    new Map()

  for (const building of buildings) {
    const bbl =
      normalizeBbl(
        building.bbl ||
          building.id,
      )

    if (!bbl) {
      continue
    }

    buildingByBbl.set(
      bbl,
      building,
    )

    const bins =
      getBuildingBins(
        building.bin,
      )

    for (const bin of bins) {
      if (
        !buildingsByBin.has(
          bin,
        )
      ) {
        buildingsByBin.set(
          bin,
          new Set(),
        )
      }

      buildingsByBin
        .get(bin)
        .add(bbl)
    }
  }

  const bbls =
    Array.from(
      buildingByBbl.keys(),
    )

  console.log('')
  console.log(
    `LL97 buildings loaded: ${buildings.length}`,
  )

  console.log(
    `Unique LL97 BBLs: ${bbls.length}`,
  )

  const featureStore =
    new Map()

  const bblFeatures =
    await fetchNycBatches({
      field: 'base_bbl',
      values: bbls,
      batchSize:
        NYC_BBL_BATCH_SIZE,
      label:
        'BASE_BBL matching',
    })

  for (
    const feature of bblFeatures
  ) {
    const baseBbl =
      normalizeBbl(
        feature.properties
          ?.base_bbl,
      )

    if (
      !baseBbl ||
      !buildingByBbl.has(
        baseBbl,
      )
    ) {
      continue
    }

    addFeatureMatch({
      featureStore,
      feature,
      ll97Bbls: [
        baseBbl,
      ],
      matchMethod:
        'BASE_BBL',
    })
  }

  const directlyMatchedBbls =
    new Set()

  for (
    const storedFeature of
      featureStore.values()
  ) {
    for (
      const bbl of
        storedFeature.ll97Bbls
    ) {
      directlyMatchedBbls.add(
        bbl,
      )
    }
  }

  const missingAfterBbl =
    bbls.filter(
      (bbl) =>
        !directlyMatchedBbls.has(
          bbl,
        ),
    )

  console.log('')
  console.log(
    `Matched by BASE_BBL: ${directlyMatchedBbls.size}`,
  )

  console.log(
    `Still missing after BASE_BBL: ${missingAfterBbl.length}`,
  )

  const missingBblSet =
    new Set(
      missingAfterBbl,
    )

  const fallbackBins =
    new Set()

  for (
    const bbl of
      missingAfterBbl
  ) {
    const building =
      buildingByBbl.get(bbl)

    for (
      const bin of
        getBuildingBins(
          building?.bin,
        )
    ) {
      fallbackBins.add(bin)
    }
  }

  console.log(
    `Valid BINs available for fallback: ${fallbackBins.size}`,
  )

  if (
    fallbackBins.size > 0
  ) {
    const binFeatures =
      await fetchNycBatches({
        field: 'bin',
        values:
          Array.from(
            fallbackBins,
          ),
        batchSize:
          NYC_BIN_BATCH_SIZE,
        label:
          'BIN fallback matching',
      })

    for (
      const feature of
        binFeatures
    ) {
      const bin =
        normalizeBin(
          feature.properties?.bin,
        )

      if (!bin) {
        continue
      }

      const candidateBbls =
        buildingsByBin.get(bin)

      if (!candidateBbls) {
        continue
      }

      const matchingMissingBbls =
        Array.from(
          candidateBbls,
        ).filter(
          (bbl) =>
            missingBblSet.has(
              bbl,
            ),
        )

      if (
        matchingMissingBbls.length ===
        0
      ) {
        continue
      }

      addFeatureMatch({
        featureStore,
        feature,
        ll97Bbls:
          matchingMissingBbls,
        matchMethod: 'BIN',
      })
    }
  }

  const finalMatchedBbls =
    new Set()

  for (
    const storedFeature of
      featureStore.values()
  ) {
    for (
      const bbl of
        storedFeature.ll97Bbls
    ) {
      finalMatchedBbls.add(
        bbl,
      )
    }
  }

  const missingBbls =
    bbls.filter(
      (bbl) =>
        !finalMatchedBbls.has(
          bbl,
        ),
    )

  const recoveredByBin =
    finalMatchedBbls.size -
    directlyMatchedBbls.size

  const cleanFeatures =
    Array.from(
      featureStore.values(),
    ).map(
      serializeFeature,
    )

  const output = {
    type:
      'FeatureCollection',

    metadata: {
      source:
        'NYC Open Data BUILDING dataset (5zhs-2jue)',

      generatedAt:
        new Date().toISOString(),

      ll97BuildingCount:
        buildings.length,

      ll97BblCount:
        bbls.length,

      footprintCount:
        cleanFeatures.length,

      matchedByBaseBbl:
        directlyMatchedBbls.size,

      recoveredByBin,

      matchedBblCount:
        finalMatchedBbls.size,

      missingBblCount:
        missingBbls.length,
    },

    features:
      cleanFeatures,
  }

  await fs.mkdir(
    path.dirname(
      OUTPUT_PATH,
    ),
    {
      recursive: true,
    },
  )

  await fs.writeFile(
    OUTPUT_PATH,
    JSON.stringify(
      output,
    ),
    'utf8',
  )

  const stats =
    await fs.stat(
      OUTPUT_PATH,
    )

  console.log('')
  console.log(
    '=== NYC FOOTPRINT BUILD COMPLETE ===',
  )

  console.log(
    `LL97 buildings: ${buildings.length}`,
  )

  console.log(
    `Unique LL97 BBLs: ${bbls.length}`,
  )

  console.log(
    `Footprint features: ${cleanFeatures.length}`,
  )

  console.log(
    `Matched by BASE_BBL: ${directlyMatchedBbls.size}`,
  )

  console.log(
    `Recovered by BIN fallback: ${recoveredByBin}`,
  )

  console.log(
    `Total matched BBLs: ${finalMatchedBbls.size}`,
  )

  console.log(
    `Remaining missing BBLs: ${missingBbls.length}`,
  )

  console.log(
    `Coverage: ${(
      (finalMatchedBbls.size /
        bbls.length) *
      100
    ).toFixed(2)}%`,
  )

  console.log(
    `Output size: ${(
      stats.size /
      1024 /
      1024
    ).toFixed(2)} MB`,
  )

  console.log(
    `Saved to: ${OUTPUT_PATH}`,
  )

  if (
    missingBbls.length > 0
  ) {
    console.log('')
    console.log(
      'First remaining missing BBLs:',
    )

    console.log(
      missingBbls
        .slice(0, 25)
        .join(', '),
    )
  }
}

main().catch(
  (error) => {
    console.error('')
    console.error(
      'Failed to build NYC footprint file.',
    )

    console.error(error)

    process.exitCode = 1
  },
)