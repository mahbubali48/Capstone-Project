import {
  useEffect,
  useRef,
  useState,
} from 'react'

import { Link } from 'react-router-dom'

import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const STATUS = {
  Compliant: {
    color: '#006B3C',
  },
  'At Risk': {
    color: '#B3261E',
  },
}

const BOROUGHS = [
  'All',
  'Manhattan',
  'Brooklyn',
  'Queens',
  'Bronx',
  'Staten Island',
]

const TYPES = [
  'All',
  'Office',
  'Multifamily',
  'Hotel',
  'Retail',
]

const detailPath = (id) =>
  `/buildings/${id}`

const mockBuildings = [
  {
    id: 1,
    address: '350 5th Ave',
    borough: 'Manhattan',
    buildingType: 'Office',
    emissions: 8420,
    limit: 7500,
    projected2030Limit: 6100,
    status: 'At Risk',
    projectedPenalty: '$241,000',
    x: 46,
    y: 42,
  },
  {
    id: 2,
    address: '30 Rockefeller Plaza',
    borough: 'Manhattan',
    buildingType: 'Office',
    emissions: 5780,
    limit: 6200,
    projected2030Limit: 5200,
    status: 'Compliant',
    projectedPenalty: '$0',
    x: 58,
    y: 34,
  },
]

function ComplianceMap() {
  const [query, setQuery] = useState('')
  const [borough, setBorough] =
    useState('All')
  const [type, setType] =
    useState('All')

  const [statuses, setStatuses] =
    useState({
      Compliant: true,
      'At Risk': true,
    })

  const [selectedId, setSelectedId] =
    useState(null)

  const panelRef = useRef(null)

  useEffect(() => {
    if (
      selectedId !== null &&
      window
        .matchMedia(
          '(max-width: 1023px)',
        )
        .matches
    ) {
      panelRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }
  }, [selectedId])

  const visible =
    mockBuildings.filter((building) => {
      const normalizedQuery =
        query.trim().toLowerCase()

      const matchesQuery =
        normalizedQuery === '' ||
        building.address
          .toLowerCase()
          .includes(normalizedQuery)

      return (
        matchesQuery &&
        (borough === 'All' ||
          building.borough ===
            borough) &&
        (type === 'All' ||
          building.buildingType ===
            type) &&
        statuses[building.status]
      )
    })

  const selected =
    visible.find(
      (building) =>
        building.id === selectedId,
    ) || null

  const toggleStatus = (key) => {
    setStatuses((previous) => ({
      ...previous,
      [key]: !previous[key],
    }))
  }

  const clearFilters = () => {
    setQuery('')
    setBorough('All')
    setType('All')

    setStatuses({
      Compliant: true,
      'At Risk': true,
    })
  }

  const percent = selected
    ? Math.round(
        (selected.emissions /
          selected.limit) *
          100,
      )
    : 0

  const difference = selected
    ? selected.emissions -
      selected.limit
    : 0

  const isOverLimit =
    difference > 0

  const barMax = selected
    ? Math.max(
        selected.emissions,
        selected.limit,
      )
    : 1

  const emissionsWidth = selected
    ? (selected.emissions /
        barMax) *
      100
    : 0

  const limitPosition = selected
    ? (selected.limit /
        barMax) *
      100
    : 0

  return (
    <div className="flex min-h-screen flex-col bg-white text-black">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <p className="text-sm font-bold uppercase tracking-wider text-[#0068A8]">
          Compliance Map
        </p>

        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
          NYC Building Compliance Map
        </h1>

        <p className="mt-3 max-w-3xl text-gray-700">
          Search for a building, filter by borough, type, or compliance status,
          and select a building on the map to see how its emissions compare to
          its Local Law 97 limit.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-[280px_1fr_320px]">
          <aside className="border-t-4 border-[#006B3C] bg-[#F7F8F6] p-5">
            <h2 className="text-lg font-bold">
              Search and filters
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="sm:col-span-2 lg:col-span-1">
                <label
                  htmlFor="map-search"
                  className="block text-sm font-semibold"
                >
                  Address
                </label>

                <input
                  id="map-search"
                  type="text"
                  value={query}
                  onChange={(e) =>
                    setQuery(
                      e.target.value,
                    )
                  }
                  placeholder="Enter an address"
                  className="mt-1 w-full border border-gray-400 bg-white px-3 py-2 text-base text-black outline-none focus:border-[#0068A8]"
                />
              </div>

              <div>
                <label
                  htmlFor="map-borough"
                  className="block text-sm font-semibold"
                >
                  Borough
                </label>

                <select
                  id="map-borough"
                  value={borough}
                  onChange={(e) =>
                    setBorough(
                      e.target.value,
                    )
                  }
                  className="mt-1 w-full border border-gray-400 bg-white px-3 py-2 text-base text-black outline-none focus:border-[#0068A8]"
                >
                  {BOROUGHS.map(
                    (item) => (
                      <option key={item}>
                        {item}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="map-type"
                  className="block text-sm font-semibold"
                >
                  Building type
                </label>

                <select
                  id="map-type"
                  value={type}
                  onChange={(e) =>
                    setType(
                      e.target.value,
                    )
                  }
                  className="mt-1 w-full border border-gray-400 bg-white px-3 py-2 text-base text-black outline-none focus:border-[#0068A8]"
                >
                  {TYPES.map((item) => (
                    <option key={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <fieldset className="sm:col-span-2 lg:col-span-1">
                <legend className="text-sm font-semibold">
                  Compliance status
                </legend>

                <div className="mt-1 flex flex-wrap gap-x-6">
                  {Object.entries(
                    STATUS,
                  ).map(
                    ([
                      label,
                      statusConfig,
                    ]) => (
                      <label
                        key={label}
                        className="flex items-center gap-2 py-1.5 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={
                            statuses[
                              label
                            ]
                          }
                          onChange={() =>
                            toggleStatus(
                              label,
                            )
                          }
                          className="h-5 w-5"
                        />

                        <span
                          className="inline-block h-3 w-3 rounded-full"
                          style={{
                            backgroundColor:
                              statusConfig.color,
                          }}
                        />

                        {label}
                      </label>
                    ),
                  )}
                </div>
              </fieldset>
            </div>

            <button
              type="button"
              onClick={clearFilters}
              className="mt-5 w-full border border-[#006B3C] px-4 py-3 font-bold text-[#006B3C] transition hover:bg-[#006B3C] hover:text-white sm:py-2"
            >
              Clear filters
            </button>
          </aside>

          <section aria-label="Map of buildings">
            <div
              className="relative h-[320px] border border-gray-300 bg-[#E8EEF0] sm:h-[420px] lg:h-[560px]"
              style={{
                backgroundImage:
                  'linear-gradient(#d3dde0 1px, transparent 1px), linear-gradient(90deg, #d3dde0 1px, transparent 1px)',
                backgroundSize:
                  '40px 40px',
              }}
            >
              <p className="absolute left-3 top-3 max-w-[calc(100%-1.5rem)] bg-white/90 px-3 py-1 text-xs font-semibold text-gray-700">
                Map placeholder. The live map will load here.
              </p>

              {visible.map(
                (building) => (
                  <button
                    key={building.id}
                    type="button"
                    onClick={() =>
                      setSelectedId(
                        building.id,
                      )
                    }
                    aria-label={`${building.address}, ${building.status}`}
                    className={`absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0068A8] sm:h-7 sm:w-7 ${
                      selectedId ===
                      building.id
                        ? 'ring-4 ring-[#0068A8]'
                        : ''
                    }`}
                    style={{
                      left: `${building.x}%`,
                      top: `${building.y}%`,
                      backgroundColor:
                        STATUS[
                          building.status
                        ].color,
                    }}
                  />
                ),
              )}

              {visible.length ===
                0 && (
                <p className="absolute inset-0 flex items-center justify-center px-6 text-center font-semibold text-gray-700">
                  No buildings match these filters. Try clearing them.
                </p>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 border border-gray-300 bg-white px-4 py-3 text-sm">
              <span className="font-bold">
                Legend
              </span>

              {Object.entries(
                STATUS,
              ).map(
                ([
                  label,
                  statusConfig,
                ]) => (
                  <span
                    key={label}
                    className="flex items-center gap-2"
                  >
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{
                        backgroundColor:
                          statusConfig.color,
                      }}
                    />

                    {label}
                  </span>
                ),
              )}
            </div>
          </section>

          <aside
            ref={panelRef}
            className="scroll-mt-4 border-t-4 border-[#0068A8] bg-[#F7F8F6] p-5"
          >
            <h2 className="text-lg font-bold">
              Selected building
            </h2>

            {!selected ? (
              <p className="mt-3 text-sm leading-6 text-gray-600">
                Select a building on the map to see its address, emissions, and
                compliance status here.
              </p>
            ) : (
              <div className="mt-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-xl font-bold">
                      {
                        selected.address
                      }
                    </p>

                    <p className="text-sm text-gray-600">
                      {
                        selected.borough
                      }
                    </p>
                  </div>

                  <span
                    className="shrink-0 px-3 py-1 text-sm font-bold text-white"
                    style={{
                      backgroundColor:
                        STATUS[
                          selected
                            .status
                        ].color,
                    }}
                  >
                    {selected.status}
                  </span>
                </div>

                <div className="mt-5 border border-gray-300 bg-white p-4">
                  <p
                    className={`text-xl font-bold sm:text-2xl ${
                      isOverLimit
                        ? 'text-[#B3261E]'
                        : 'text-[#006B3C]'
                    }`}
                  >
                    {Math.abs(
                      difference,
                    ).toLocaleString()}{' '}
                    tCO₂e{' '}
                    {isOverLimit
                      ? 'over'
                      : 'under'}{' '}
                    limit
                  </p>

                  <p className="mt-1 text-sm text-gray-600">
                    {percent}% of current limit
                  </p>

                  <div className="relative mt-3 h-3 w-full bg-gray-200">
                    <div
                      className="h-3"
                      style={{
                        width: `${emissionsWidth}%`,
                        backgroundColor:
                          STATUS[
                            selected
                              .status
                          ].color,
                      }}
                    />

                    <div
                      className="absolute -top-1 h-5 w-0.5 bg-black"
                      style={{
                        left: `${limitPosition}%`,
                      }}
                    />
                  </div>

                  <p className="mt-2 text-xs text-gray-500">
                    The black mark shows the current limit.
                  </p>
                </div>

                <dl className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-600">
                      Building type
                    </dt>

                    <dd className="font-semibold">
                      {
                        selected.buildingType
                      }
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-600">
                      Current emissions
                    </dt>

                    <dd className="font-semibold">
                      {selected.emissions.toLocaleString()}{' '}
                      tCO₂e
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-600">
                      Current limit
                    </dt>

                    <dd className="font-semibold">
                      {selected.limit.toLocaleString()}{' '}
                      tCO₂e
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-600">
                      2030 limit
                    </dt>

                    <dd className="font-semibold">
                      {selected.projected2030Limit.toLocaleString()}{' '}
                      tCO₂e
                    </dd>
                  </div>

                  <div className="flex justify-between gap-3">
                    <dt className="text-gray-600">
                      Projected penalty
                    </dt>

                    <dd className="font-semibold">
                      {
                        selected.projectedPenalty
                      }
                    </dd>
                  </div>
                </dl>

                <Link
                  to={detailPath(
                    selected.id,
                  )}
                  className="mt-6 block w-full bg-[#006B3C] px-6 py-3 text-center font-bold text-white transition hover:bg-[#004F2D]"
                >
                  View building details
                </Link>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedId(null)
                  }
                  className="mt-3 w-full border border-gray-400 bg-white px-6 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
                >
                  Clear selection
                </button>
              </div>
            )}
          </aside>
        </div>

        <p className="mt-6 text-xs text-gray-500">
          Prototype data shown for frontend development. Buildings will come
          from the backend during integration.
        </p>
      </main>

      <Footer />
    </div>
  )
}

export default ComplianceMap