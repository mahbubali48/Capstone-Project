import fs from 'node:fs/promises'
import path from 'node:path'

const API_BASE_URL =
  process.env.LL97_API_BASE_URL ||
  'http://localhost:3000/api'

const OUTPUT_PATH = path.resolve(
  'public/data/ll97-map-buildings.json',
)

const PAGE_SIZE = 200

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

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  })

  if (!response.ok) {
    throw new Error(
      `Request failed with status ${response.status}: ${url}`,
    )
  }

  return response.json()
}

async function main() {
  const buildingMap = {}

  let page = 1
  let totalPages = 1

  console.log(
    `Loading map building data from ${API_BASE_URL}...`,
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
        'Unexpected building API response.',
      )
    }

    for (
      const building of
        payload.buildings
    ) {
      const bbl =
        normalizeBbl(
          building.bbl ||
            building.id,
        )

      if (!bbl) {
        continue
      }

      buildingMap[bbl] = {
        id:
          building.id ||
          bbl,

        bbl,

        bin:
          building.bin ??
          null,

        address:
          building.address ??
          'Address unavailable',

        borough:
          building.borough ??
          null,

        status:
          building.status ??
          'Unknown',

        buildingType:
          building.buildingType ??
          null,

        emissions:
          building.emissions ??
          null,

        limit:
          building.limit ??
          null,

        currentPenalty:
          building.currentPenalty ??
          null,

        projected2030Emissions:
          building.projected2030Emissions ??
          null,

        projected2030Limit:
          building.projected2030Limit ??
          null,

        projected2030Status:
          building.projected2030Status ??
          'Unknown',

        projectedPenalty:
          building.projectedPenalty ??
          null,
      }
    }

    totalPages =
      Number(
        payload.pagination
          .totalPages,
      ) || 1

    console.log(
      `Page ${page}/${totalPages} loaded`,
    )

    page += 1
  }

  const output = {
    generatedAt:
      new Date().toISOString(),

    buildingCount:
      Object.keys(
        buildingMap,
      ).length,

    buildings:
      buildingMap,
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
    JSON.stringify(output),
    'utf8',
  )

  const stats =
    await fs.stat(
      OUTPUT_PATH,
    )

  console.log('')
  console.log(
    '=== MAP BUILDING DATA COMPLETE ===',
  )

  console.log(
    `Buildings: ${
      output.buildingCount
    }`,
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
}

main().catch(
  (error) => {
    console.error(
      'Failed to build map building data.',
      error,
    )

    process.exitCode = 1
  },
)
