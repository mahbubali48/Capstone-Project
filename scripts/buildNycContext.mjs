import fs from 'node:fs/promises'
import path from 'node:path'

const NYC_DATASET_URL =
  'https://data.cityofnewyork.us/resource/5zhs-2jue.geojson'

const LL97_FOOTPRINT_PATH = path.resolve(
  'public/data/ll97-building-footprints.geojson',
)

const OUTPUT_DIRECTORY = path.resolve(
  'public/data/nyc-context',
)

const MANIFEST_PATH = path.join(
  OUTPUT_DIRECTORY,
  'manifest.json',
)

const PAGE_SIZE = 25000

// Roughly 1.5–2 km geographic cells in NYC.
const CELL_LONGITUDE_SIZE = 0.02
const CELL_LATITUDE_SIZE = 0.015

// ~1–2 meter simplification in NYC.
const SIMPLIFY_TOLERANCE = 0.000015

const NYC_BOUNDS = {
  minLongitude: -74.30,
  maxLongitude: -73.65,
  minLatitude: 40.47,
  maxLatitude: 40.94,
}

function sleep(milliseconds) {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}

function normalizeIdentifier(value) {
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

function squaredDistance(
  first,
  second,
) {
  const dx =
    first[0] - second[0]

  const dy =
    first[1] - second[1]

  return dx * dx + dy * dy
}

function squaredSegmentDistance(
  point,
  start,
  end,
) {
  let x = start[0]
  let y = start[1]

  let dx =
    end[0] - x

  let dy =
    end[1] - y

  if (
    dx !== 0 ||
    dy !== 0
  ) {
    const t =
      (
        (
          point[0] - x
        ) *
          dx +
        (
          point[1] - y
        ) *
          dy
      ) /
      (
        dx * dx +
        dy * dy
      )

    if (t > 1) {
      x = end[0]
      y = end[1]
    } else if (t > 0) {
      x += dx * t
      y += dy * t
    }
  }

  dx =
    point[0] - x

  dy =
    point[1] - y

  return dx * dx + dy * dy
}

function simplifyRadialDistance(
  points,
  squaredTolerance,
) {
  let previousPoint =
    points[0]

  const newPoints = [
    previousPoint,
  ]

  for (
    let index = 1;
    index < points.length;
    index += 1
  ) {
    const point =
      points[index]

    if (
      squaredDistance(
        point,
        previousPoint,
      ) >
      squaredTolerance
    ) {
      newPoints.push(point)
      previousPoint = point
    }
  }

  if (
    previousPoint !==
    points[
      points.length - 1
    ]
  ) {
    newPoints.push(
      points[
        points.length - 1
      ],
    )
  }

  return newPoints
}

function simplifyDouglasPeuckerStep(
  points,
  first,
  last,
  squaredTolerance,
  simplified,
) {
  let maxSquaredDistance =
    squaredTolerance

  let index = null

  for (
    let current =
      first + 1;
    current < last;
    current += 1
  ) {
    const squared =
      squaredSegmentDistance(
        points[current],
        points[first],
        points[last],
      )

    if (
      squared >
      maxSquaredDistance
    ) {
      index = current
      maxSquaredDistance =
        squared
    }
  }

  if (
    index !== null
  ) {
    if (
      index - first > 1
    ) {
      simplifyDouglasPeuckerStep(
        points,
        first,
        index,
        squaredTolerance,
        simplified,
      )
    }

    simplified.push(
      points[index],
    )

    if (
      last - index > 1
    ) {
      simplifyDouglasPeuckerStep(
        points,
        index,
        last,
        squaredTolerance,
        simplified,
      )
    }
  }
}

function simplifyDouglasPeucker(
  points,
  squaredTolerance,
) {
  const last =
    points.length - 1

  const simplified = [
    points[0],
  ]

  simplifyDouglasPeuckerStep(
    points,
    0,
    last,
    squaredTolerance,
    simplified,
  )

  simplified.push(
    points[last],
  )

  return simplified
}

function simplifyRing(ring) {
  if (
    !Array.isArray(ring) ||
    ring.length < 4
  ) {
    return ring
  }

  const originalFirst =
    ring[0]

  let points =
    ring.slice(
      0,
      -1,
    )

  if (
    points.length < 4
  ) {
    return ring
  }

  const squaredTolerance =
    SIMPLIFY_TOLERANCE *
    SIMPLIFY_TOLERANCE

  points =
    simplifyRadialDistance(
      points,
      squaredTolerance,
    )

  if (
    points.length > 3
  ) {
    points =
      simplifyDouglasPeucker(
        points,
        squaredTolerance,
      )
  }

  // Keep a valid polygon.
  if (
    points.length < 3
  ) {
    return ring
  }

  const simplified = [
    ...points,
    points[0],
  ]

  // Avoid producing an invalid ring
  // from an aggressive simplification.
  if (
    simplified.length < 4
  ) {
    return [
      ...ring.slice(
        0,
        -1,
      ),
      originalFirst,
    ]
  }

  return simplified
}

function simplifyPolygon(
  polygon,
) {
  if (
    !Array.isArray(polygon)
  ) {
    return polygon
  }

  return polygon
    .map(simplifyRing)
    .filter(
      (ring) =>
        Array.isArray(ring) &&
        ring.length >= 4,
    )
}

function simplifyGeometry(
  geometry,
) {
  if (!geometry) {
    return null
  }

  if (
    geometry.type ===
    'Polygon'
  ) {
    const coordinates =
      simplifyPolygon(
        geometry.coordinates,
      )

    if (
      coordinates.length ===
      0
    ) {
      return null
    }

    return {
      type: 'Polygon',
      coordinates,
    }
  }

  if (
    geometry.type ===
    'MultiPolygon'
  ) {
    const coordinates =
      geometry.coordinates
        .map(
          simplifyPolygon,
        )
        .filter(
          (polygon) =>
            polygon.length > 0,
        )

    if (
      coordinates.length ===
      0
    ) {
      return null
    }

    return {
      type:
        'MultiPolygon',

      coordinates,
    }
  }

  return null
}

function getFirstCoordinate(
  geometry,
) {
  if (!geometry) {
    return null
  }

  if (
    geometry.type ===
    'Polygon'
  ) {
    return (
      geometry.coordinates
        ?.[0]?.[0] ||
      null
    )
  }

  if (
    geometry.type ===
    'MultiPolygon'
  ) {
    return (
      geometry.coordinates
        ?.[0]?.[0]?.[0] ||
      null
    )
  }

  return null
}

function getGeometryCentroid(
  geometry,
) {
  const first =
    getFirstCoordinate(
      geometry,
    )

  if (!first) {
    return null
  }

  let longitudeTotal = 0
  let latitudeTotal = 0
  let count = 0

  const visitRing = (
    ring,
  ) => {
    if (
      !Array.isArray(ring)
    ) {
      return
    }

    for (
      const coordinate of
        ring
    ) {
      if (
        !Array.isArray(
          coordinate,
        ) ||
        coordinate.length <
          2
      ) {
        continue
      }

      const longitude =
        Number(
          coordinate[0],
        )

      const latitude =
        Number(
          coordinate[1],
        )

      if (
        !Number.isFinite(
          longitude,
        ) ||
        !Number.isFinite(
          latitude,
        )
      ) {
        continue
      }

      longitudeTotal +=
        longitude

      latitudeTotal +=
        latitude

      count += 1
    }
  }

  if (
    geometry.type ===
    'Polygon'
  ) {
    visitRing(
      geometry.coordinates[0],
    )
  } else if (
    geometry.type ===
    'MultiPolygon'
  ) {
    for (
      const polygon of
        geometry.coordinates
    ) {
      visitRing(
        polygon[0],
      )
    }
  }

  if (count === 0) {
    return null
  }

  return {
    longitude:
      longitudeTotal /
      count,

    latitude:
      latitudeTotal /
      count,
  }
}

function getChunkCoordinate(
  longitude,
  latitude,
) {
  const column =
    Math.floor(
      (
        longitude -
        NYC_BOUNDS.minLongitude
      ) /
        CELL_LONGITUDE_SIZE,
    )

  const row =
    Math.floor(
      (
        latitude -
        NYC_BOUNDS.minLatitude
      ) /
        CELL_LATITUDE_SIZE,
    )

  return {
    column,
    row,
  }
}

function getChunkId(
  column,
  row,
) {
  return `${column}_${row}`
}

function getChunkBounds(
  column,
  row,
) {
  const minLongitude =
    NYC_BOUNDS.minLongitude +
    column *
      CELL_LONGITUDE_SIZE

  const minLatitude =
    NYC_BOUNDS.minLatitude +
    row *
      CELL_LATITUDE_SIZE

  return {
    minLongitude,

    maxLongitude:
      minLongitude +
      CELL_LONGITUDE_SIZE,

    minLatitude,

    maxLatitude:
      minLatitude +
      CELL_LATITUDE_SIZE,
  }
}

async function fetchJson(
  url,
) {
  const response =
    await fetch(
      url,
      {
        headers: {
          Accept:
            'application/json',
        },
      },
    )

  if (!response.ok) {
    const body =
      await response.text()

    throw new Error(
      `Request failed (${response.status})\n${body.slice(
        0,
        500,
      )}`,
    )
  }

  return response.json()
}

async function fetchPage(
  offset,
) {
  const url =
    new URL(
      NYC_DATASET_URL,
    )

  url.searchParams.set(
    '$select',
    [
      'the_geom',
      'doitt_id',
      'height_roof',
    ].join(','),
  )

  url.searchParams.set(
    '$order',
    'objectid ASC',
  )

  url.searchParams.set(
    '$limit',
    String(PAGE_SIZE),
  )

  url.searchParams.set(
    '$offset',
    String(offset),
  )

  for (
    let attempt = 1;
    attempt <= 4;
    attempt += 1
  ) {
    try {
      return await fetchJson(
        url.toString(),
      )
    } catch (error) {
      if (attempt === 4) {
        throw error
      }

      console.warn(
        `Page at offset ${offset} failed. Retrying...`,
      )

      await sleep(
        attempt * 1500,
      )
    }
  }

  return null
}

async function loadLl97DoittIds() {
  const raw =
    await fs.readFile(
      LL97_FOOTPRINT_PATH,
      'utf8',
    )

  const data =
    JSON.parse(raw)

  const ids =
    new Set()

  for (
    const feature of
      data.features || []
  ) {
    const doittId =
      normalizeIdentifier(
        feature.properties
          ?.doittId,
      )

    if (doittId) {
      ids.add(doittId)
    }
  }

  return ids
}

async function main() {
  console.log(
    'Loading LL97 footprint identifiers...',
  )

  const ll97DoittIds =
    await loadLl97DoittIds()

  console.log(
    `LL97 footprint IDs excluded from gray context: ${ll97DoittIds.size.toLocaleString()}`,
  )

  await fs.rm(
    OUTPUT_DIRECTORY,
    {
      recursive: true,
      force: true,
    },
  )

  await fs.mkdir(
    OUTPUT_DIRECTORY,
    {
      recursive: true,
    },
  )

  const chunks =
    new Map()

  let offset = 0
  let totalRecords = 0
  let contextRecords = 0
  let skippedLl97 = 0
  let skippedInvalid = 0
  let pageNumber = 0

  while (true) {
    pageNumber += 1

    console.log('')
    console.log(
      `Fetching NYC page ${pageNumber} at offset ${offset.toLocaleString()}...`,
    )

    const payload =
      await fetchPage(
        offset,
      )

    const features =
      Array.isArray(
        payload?.features,
      )
        ? payload.features
        : []

    if (
      features.length ===
      0
    ) {
      break
    }

    totalRecords +=
      features.length

    for (
      const feature of
        features
    ) {
      const doittId =
        normalizeIdentifier(
          feature.properties
            ?.doitt_id,
        )

      if (
        doittId &&
        ll97DoittIds.has(
          doittId,
        )
      ) {
        skippedLl97 += 1
        continue
      }

      const geometry =
        simplifyGeometry(
          feature.geometry,
        )

      if (!geometry) {
        skippedInvalid += 1
        continue
      }

      const centroid =
        getGeometryCentroid(
          geometry,
        )

      if (!centroid) {
        skippedInvalid += 1
        continue
      }

      if (
        centroid.longitude <
          NYC_BOUNDS.minLongitude ||
        centroid.longitude >
          NYC_BOUNDS.maxLongitude ||
        centroid.latitude <
          NYC_BOUNDS.minLatitude ||
        centroid.latitude >
          NYC_BOUNDS.maxLatitude
      ) {
        skippedInvalid += 1
        continue
      }

      const {
        column,
        row,
      } =
        getChunkCoordinate(
          centroid.longitude,
          centroid.latitude,
        )

      const chunkId =
        getChunkId(
          column,
          row,
        )

      if (
        !chunks.has(
          chunkId,
        )
      ) {
        chunks.set(
          chunkId,
          {
            id: chunkId,

            column,

            row,

            bounds:
              getChunkBounds(
                column,
                row,
              ),

            buildings: [],
          },
        )
      }

      const heightRoof =
        Number(
          feature.properties
            ?.height_roof,
        )

      chunks
        .get(chunkId)
        .buildings.push({
          heightRoof:
            Number.isFinite(
              heightRoof,
            ) &&
            heightRoof > 0
              ? heightRoof
              : null,

          geometry,
        })

      contextRecords += 1
    }

    console.log(
      `Processed ${totalRecords.toLocaleString()} total NYC footprints`,
    )

    console.log(
      `Gray context buildings retained: ${contextRecords.toLocaleString()}`,
    )

    if (
      features.length <
      PAGE_SIZE
    ) {
      break
    }

    offset +=
      PAGE_SIZE
  }

  console.log('')
  console.log(
    `Writing ${chunks.size.toLocaleString()} context chunks...`,
  )

  const manifestChunks = []

  let writtenBuildings = 0
  let totalBytes = 0

  for (
    const chunk of
      chunks.values()
  ) {
    const fileName =
      `${chunk.id}.json`

    const filePath =
      path.join(
        OUTPUT_DIRECTORY,
        fileName,
      )

    const payload = {
      buildings:
        chunk.buildings,
    }

    const serialized =
      JSON.stringify(
        payload,
      )

    await fs.writeFile(
      filePath,
      serialized,
      'utf8',
    )

    const sizeBytes =
      Buffer.byteLength(
        serialized,
      )

    writtenBuildings +=
      chunk.buildings.length

    totalBytes +=
      sizeBytes

    manifestChunks.push({
      id:
        chunk.id,

      column:
        chunk.column,

      row:
        chunk.row,

      bounds:
        chunk.bounds,

      count:
        chunk.buildings.length,

      sizeBytes,

      file:
        fileName,
    })
  }

  manifestChunks.sort(
    (first, second) => {
      if (
        first.row !==
        second.row
      ) {
        return (
          first.row -
          second.row
        )
      }

      return (
        first.column -
        second.column
      )
    },
  )

  const manifest = {
    generatedAt:
      new Date().toISOString(),

    source:
      'NYC Open Data BUILDING dataset 5zhs-2jue',

    totalSourceRecords:
      totalRecords,

    ll97FootprintsExcluded:
      skippedLl97,

    invalidOrOutsideBounds:
      skippedInvalid,

    contextBuildingCount:
      writtenBuildings,

    chunkCount:
      manifestChunks.length,

    totalSizeBytes:
      totalBytes,

    cellLongitudeSize:
      CELL_LONGITUDE_SIZE,

    cellLatitudeSize:
      CELL_LATITUDE_SIZE,

    bounds:
      NYC_BOUNDS,

    chunks:
      manifestChunks,
  }

  await fs.writeFile(
    MANIFEST_PATH,
    JSON.stringify(
      manifest,
      null,
      2,
    ),
    'utf8',
  )

  console.log('')
  console.log(
    '=== NYC CONTEXT BUILD COMPLETE ===',
  )

  console.log(
    `Source footprints processed: ${totalRecords.toLocaleString()}`,
  )

  console.log(
    `LL97 footprints excluded: ${skippedLl97.toLocaleString()}`,
  )

  console.log(
    `Gray context buildings: ${writtenBuildings.toLocaleString()}`,
  )

  console.log(
    `Chunks created: ${manifestChunks.length.toLocaleString()}`,
  )

  console.log(
    `Invalid/outside NYC bounds skipped: ${skippedInvalid.toLocaleString()}`,
  )

  console.log(
    `Total context size: ${(
      totalBytes /
      1024 /
      1024
    ).toFixed(2)} MB`,
  )

  console.log(
    `Manifest: ${MANIFEST_PATH}`,
  )
}

main().catch(
  (error) => {
    console.error('')
    console.error(
      'Failed to build NYC context layer.',
    )

    console.error(error)

    process.exitCode = 1
  },
)
