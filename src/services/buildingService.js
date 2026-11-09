import {
  mockBuildings,
  getBuildingById as getMockBuildingById,
} from '../data/mockBuildings'

import {
  API_BASE_URL,
  USE_MOCK_DATA,
} from '../config/api'

async function request(endpoint) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`)

  if (!response.ok) {
    throw new Error(
      `Request failed with status ${response.status}`,
    )
  }

  return response.json()
}

export async function getBuildings() {
  if (USE_MOCK_DATA) {
    return mockBuildings
  }

  return request('/buildings')
}

export async function getBuilding(id) {
  if (USE_MOCK_DATA) {
    return getMockBuildingById(id)
  }

  return request(`/buildings/${id}`)
}