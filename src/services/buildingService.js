import {
  mockBuildings,
  getBuildingById as getMockBuildingById,
} from '../data/mockBuildings'

import {
  API_BASE_URL,
  USE_MOCK_DATA,
} from '../config/api'

async function request(endpoint) {
  const response = await fetch(
    `${API_BASE_URL}${endpoint}`,
  )

  if (!response.ok) {
    throw new Error(
      `Request failed with status ${response.status}`,
    )
  }

  return response.json()
}

function getMockBuildings({
  page,
  limit,
  search,
  borough,
  status,
}) {
  const normalizedSearch =
    search.trim().toLowerCase()

  const filteredBuildings =
    mockBuildings.filter((building) => {
      const address =
        building.address?.toLowerCase() || ''

      const bin =
        String(building.bin || '')

      const bbl =
        String(building.bbl || '')

      const buildingBorough =
        building.borough || ''

      const matchesSearch =
        !normalizedSearch ||
        address.includes(normalizedSearch) ||
        bin.includes(search.trim()) ||
        bbl.includes(search.trim())

      const matchesBorough =
        borough === 'All' ||
        buildingBorough === borough

      const matchesStatus =
        status === 'All' ||
        building.status === status

      return (
        matchesSearch &&
        matchesBorough &&
        matchesStatus
      )
    })

  const total = filteredBuildings.length

  const totalPages = Math.max(
    1,
    Math.ceil(total / limit),
  )

  const safePage = Math.min(
    page,
    totalPages,
  )

  const startIndex =
    (safePage - 1) * limit

  return {
    buildings: filteredBuildings.slice(
      startIndex,
      startIndex + limit,
    ),

    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
    },
  }
}

export async function getBuildings({
  page = 1,
  limit = 100,
  search = '',
  borough = 'All',
  status = 'All',
} = {}) {
  if (USE_MOCK_DATA) {
    return getMockBuildings({
      page,
      limit,
      search,
      borough,
      status,
    })
  }

  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })

  if (search.trim()) {
    params.set(
      'search',
      search.trim(),
    )
  }

  if (borough !== 'All') {
    params.set(
      'borough',
      borough,
    )
  }

  if (status !== 'All') {
    params.set(
      'status',
      status,
    )
  }

  return request(
    `/buildings?${params.toString()}`,
  )
}

export async function getBuilding(id) {
  if (USE_MOCK_DATA) {
    return getMockBuildingById(id)
  }

  return request(
    `/buildings/${id}`,
  )
}