const API_URL =
  'http://localhost:3000/api/buildings'

function isMissing(value) {
  return (
    value === null ||
    value === undefined ||
    value === ''
  )
}

function isValidNumber(value) {
  return (
    !isMissing(value) &&
    Number.isFinite(Number(value))
  )
}

function addIssue(issues, building, message) {
  issues.push({
    bbl: building.bbl || building.id || 'Unknown',
    address: building.address || 'Unknown Address',
    message,
  })
}

async function validateBuildings() {
  console.log(`Loading buildings from ${API_URL}...\n`)

  const response = await fetch(API_URL)

  if (!response.ok) {
    throw new Error(
      `API request failed: ${response.status} ${response.statusText}`,
    )
  }

  const buildings = await response.json()

  if (!Array.isArray(buildings)) {
    throw new Error(
      'Expected the API to return an array of buildings.',
    )
  }

  const issues = []
  const seenBbls = new Set()

  const statusCounts = {
    Compliant: 0,
    'At Risk': 0,
    'Needs Review': 0,
    Unknown: 0,
    Other: 0,
  }

  const buildingTypeCounts = {
    residential: 0,
    commercial: 0,
    missing: 0,
    other: 0,
  }

  for (const building of buildings) {
    /*
     * Required identifiers / display fields
     */

    if (isMissing(building.bbl)) {
      addIssue(
        issues,
        building,
        'Missing BBL',
      )
    }

    if (isMissing(building.address)) {
      addIssue(
        issues,
        building,
        'Missing address',
      )
    }

    if (isMissing(building.bin)) {
      addIssue(
        issues,
        building,
        'Missing BIN',
      )
    }

    if (isMissing(building.borough)) {
      addIssue(
        issues,
        building,
        'Missing borough',
      )
    }

    /*
     * Duplicate BBL check
     */

    if (!isMissing(building.bbl)) {
      const bbl = String(building.bbl)

      if (seenBbls.has(bbl)) {
        addIssue(
          issues,
          building,
          'Duplicate BBL in API results',
        )
      }

      seenBbls.add(bbl)
    }

    /*
     * Numeric sanity checks
     */

    const numericFields = [
      ['emissions', building.emissions],
      ['limit', building.limit],
      ['currentPenalty', building.currentPenalty],
      [
        'projected2030Emissions',
        building.projected2030Emissions,
      ],
      [
        'projected2030Limit',
        building.projected2030Limit,
      ],
      [
        'projected2030ExcessEmissions',
        building.projected2030ExcessEmissions,
      ],
      [
        'projectedPenalty',
        building.projectedPenalty,
      ],
      [
        'grossFloorArea',
        building.grossFloorArea,
      ],
    ]

    for (const [name, value] of numericFields) {
      if (
        !isMissing(value) &&
        !isValidNumber(value)
      ) {
        addIssue(
          issues,
          building,
          `${name} is not numeric: ${value}`,
        )

        continue
      }

      if (
        isValidNumber(value) &&
        Number(value) < 0
      ) {
        addIssue(
          issues,
          building,
          `${name} is negative: ${value}`,
        )
      }
    }

    /*
     * Current compliance status
     */

    const currentPenalty =
      isValidNumber(building.currentPenalty)
        ? Number(building.currentPenalty)
        : null

    const hasExcludedReason =
      !isMissing(building.excludedReason)

    if (
      Object.prototype.hasOwnProperty.call(
        statusCounts,
        building.status,
      )
    ) {
      statusCounts[building.status] += 1
    } else {
      statusCounts.Other += 1

      addIssue(
        issues,
        building,
        `Unexpected current status: ${building.status}`,
      )
    }

    if (
      building.status === 'Needs Review' &&
      !hasExcludedReason
    ) {
      addIssue(
        issues,
        building,
        'Needs Review but excludedReason is missing',
      )
    }

    if (
      hasExcludedReason &&
      building.status !== 'Needs Review'
    ) {
      addIssue(
        issues,
        building,
        `Has excludedReason but status is ${building.status}`,
      )
    }

    if (
      building.status === 'At Risk' &&
      !(currentPenalty > 0)
    ) {
      addIssue(
        issues,
        building,
        `At Risk but currentPenalty is ${building.currentPenalty}`,
      )
    }

    if (
      building.status === 'Compliant' &&
      currentPenalty !== 0
    ) {
      addIssue(
        issues,
        building,
        `Compliant but currentPenalty is ${building.currentPenalty}`,
      )
    }

    if (
      building.status === 'Compliant' &&
      hasExcludedReason
    ) {
      addIssue(
        issues,
        building,
        'Compliant building has an excludedReason',
      )
    }

    /*
     * Building classification
     */

    if (building.buildingType === 'residential') {
      buildingTypeCounts.residential += 1
    } else if (
      building.buildingType === 'commercial'
    ) {
      buildingTypeCounts.commercial += 1
    } else if (isMissing(building.buildingType)) {
      buildingTypeCounts.missing += 1
    } else {
      buildingTypeCounts.other += 1

      addIssue(
        issues,
        building,
        `Unexpected buildingType: ${building.buildingType}`,
      )
    }

    /*
     * 2030 projection consistency
     */

    const projectedPenalty =
      isValidNumber(building.projectedPenalty)
        ? Number(building.projectedPenalty)
        : null

    const projectedActive =
      Number(building.projected2030Active) === 1

    if (
      !projectedActive &&
      building.projected2030Status !== 'Unknown'
    ) {
      addIssue(
        issues,
        building,
        `Inactive 2030 projection has status ${building.projected2030Status}`,
      )
    }

    if (projectedActive) {
      if (
        projectedPenalty === null &&
        building.projected2030Status !==
          'Unknown'
      ) {
        addIssue(
          issues,
          building,
          'Missing projected penalty but projected status is not Unknown',
        )
      }

      if (
        projectedPenalty !== null &&
        projectedPenalty > 0 &&
        building.projected2030Status !==
          'At Risk'
      ) {
        addIssue(
          issues,
          building,
          `Projected penalty is ${projectedPenalty} but projected status is ${building.projected2030Status}`,
        )
      }

      if (
        projectedPenalty === 0 &&
        building.projected2030Status !==
          'Compliant'
      ) {
        addIssue(
          issues,
          building,
          `Projected penalty is 0 but projected status is ${building.projected2030Status}`,
        )
      }
    }

    /*
     * 2030 emissions / limit consistency
     */

    if (
      isValidNumber(
        building.projected2030Emissions,
      ) &&
      isValidNumber(
        building.projected2030Limit,
      ) &&
      isValidNumber(
        building.projected2030ExcessEmissions,
      )
    ) {
      const emissions = Number(
        building.projected2030Emissions,
      )

      const limit = Number(
        building.projected2030Limit,
      )

      const expectedExcess = Math.max(
        emissions - limit,
        0,
      )

      const actualExcess = Number(
        building.projected2030ExcessEmissions,
      )

      const difference = Math.abs(
        expectedExcess - actualExcess,
      )

      if (difference > 0.001) {
        addIssue(
          issues,
          building,
          `Projected excess mismatch: expected ${expectedExcess.toFixed(
            3,
          )}, received ${actualExcess.toFixed(3)}`,
        )
      }
    }
  }

  console.log('================================')
  console.log('BUILDING VALIDATION SUMMARY')
  console.log('================================')
  console.log(`Buildings checked: ${buildings.length}`)
  console.log(`Unique BBLs: ${seenBbls.size}`)
  console.log(`Issues found: ${issues.length}`)

  console.log('\nCurrent statuses:')
  console.log(statusCounts)

  console.log('\nBuilding types:')
  console.log(buildingTypeCounts)

  if (issues.length === 0) {
    console.log(
      '\n✅ No validation issues were detected.',
    )
    return
  }

  console.log('\n================================')
  console.log('ITEMS TO REVIEW')
  console.log('================================\n')

  issues.forEach((issue, index) => {
    console.log(
      `${index + 1}. BBL ${issue.bbl}`,
    )

    console.log(
      `   Address: ${issue.address}`,
    )

    console.log(
      `   Issue: ${issue.message}\n`,
    )
  })

  console.log(
    `Review the ${issues.length} issue(s) above rather than manually checking every building.`,
  )
}

validateBuildings().catch((error) => {
  console.error('\n❌ Validation failed:')
  console.error(error.message)
  process.exit(1)
})