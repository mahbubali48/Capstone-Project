import {
  useEffect,
  useMemo,
  useState,
} from 'react'

import {
  Link,
} from 'react-router-dom'

import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import ThreeComplianceMap from '../components/ThreeComplianceMap'

const STATUS = {
  Compliant: {
    color: '#006B3C',
  },

  'At Risk': {
    color: '#B3261E',
  },

  'Needs Review': {
    color: '#C77700',
  },

  Unknown: {
    color: '#777777',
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

function normalizeBorough(value) {
  if (!value) {
    return 'Unknown'
  }

  const normalized =
    String(value)
      .trim()
      .toLowerCase()

  const boroughMap = {
    manhattan: 'Manhattan',
    bronx: 'Bronx',
    brooklyn: 'Brooklyn',
    queens: 'Queens',
    'staten is':
      'Staten Island',
    'staten island':
      'Staten Island',
  }

  return (
    boroughMap[normalized] ||
    value
  )
}

function formatNumber(
  value,
  maximumFractionDigits = 2,
) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(
      Number(value),
    )
  ) {
    return 'N/A'
  }

  return Number(
    value,
  ).toLocaleString(
    undefined,
    {
      maximumFractionDigits,
    },
  )
}

function formatCurrency(value) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(
      Number(value),
    )
  ) {
    return 'N/A'
  }

  return Number(
    value,
  ).toLocaleString(
    undefined,
    {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    },
  )
}

function ComplianceMap() {
  const [
    buildingsByBbl,
    setBuildingsByBbl,
  ] = useState({})

  const [
    dataLoading,
    setDataLoading,
  ] = useState(true)

  const [
    dataError,
    setDataError,
  ] = useState('')

  const [query, setQuery] =
    useState('')

  const [borough, setBorough] =
    useState('All')

  const [
    statuses,
    setStatuses,
  ] = useState({
    Compliant: true,
    'At Risk': true,
    'Needs Review': true,
    Unknown: true,
  })

  const [
    selected,
    setSelected,
  ] = useState(null)

  const [
    focusBbl,
    setFocusBbl,
  ] = useState('')

  const [
    mapStats,
    setMapStats,
  ] = useState(null)

  const [
    searchMessage,
    setSearchMessage,
  ] = useState('')

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      try {
        setDataLoading(true)
        setDataError('')

        const response =
          await fetch(
            '/data/ll97-map-buildings.json',
          )

        if (!response.ok) {
          throw new Error(
            `Map building data request failed with status ${response.status}.`,
          )
        }

        const payload =
          await response.json()

        if (
          !payload ||
          !payload.buildings
        ) {
          throw new Error(
            'Map building data is not in the expected format.',
          )
        }

        if (!cancelled) {
          setBuildingsByBbl(
            payload.buildings,
          )
        }
      } catch (error) {
        console.error(
          'Failed to load map building data:',
          error,
        )

        if (!cancelled) {
          setDataError(
            'Unable to load building information for the compliance map.',
          )
        }
      } finally {
        if (!cancelled) {
          setDataLoading(false)
        }
      }
    }

    loadData()

    return () => {
      cancelled = true
    }
  }, [])

  const buildings =
    useMemo(
      () =>
        Object.values(
          buildingsByBbl,
        ),
      [buildingsByBbl],
    )

  const visibleBuildingCount =
    useMemo(
      () =>
        buildings.filter(
          (building) => {
            const buildingStatus =
              STATUS[
                building.status
              ]
                ? building.status
                : 'Unknown'

            const matchesStatus =
              statuses[
                buildingStatus
              ] !== false

            const matchesBorough =
              borough === 'All' ||
              normalizeBorough(
                building.borough,
              ) === borough

            return (
              matchesStatus &&
              matchesBorough
            )
          },
        ).length,
      [
        buildings,
        borough,
        statuses,
      ],
    )

  const toggleStatus = (
    key,
  ) => {
    setStatuses(
      (previous) => ({
        ...previous,
        [key]:
          !previous[key],
      }),
    )
  }

  const clearFilters = () => {
    setQuery('')
    setBorough('All')

    setStatuses({
      Compliant: true,
      'At Risk': true,
      'Needs Review': true,
      Unknown: true,
    })

    setSelected(null)
    setFocusBbl('')
    setSearchMessage('')
  }

  const submitSearch = () => {
    const normalizedQuery =
      query
        .trim()
        .toLowerCase()

    if (!normalizedQuery) {
      setSearchMessage(
        'Enter an address, BIN, or BBL.',
      )

      return
    }

    const match =
      buildings.find(
        (building) => {
          const address =
            String(
              building.address ||
                '',
            ).toLowerCase()

          const bin =
            String(
              building.bin ||
                '',
            ).toLowerCase()

          const bbl =
            String(
              building.bbl ||
                building.id ||
                '',
            ).toLowerCase()

          return (
            address.includes(
              normalizedQuery,
            ) ||
            bin.includes(
              normalizedQuery,
            ) ||
            bbl.includes(
              normalizedQuery,
            )
          )
        },
      )

    if (!match) {
      setSelected(null)

      setSearchMessage(
        'No covered building matched that search.',
      )

      return
    }

    const buildingStatus =
      STATUS[
        match.status
      ]
        ? match.status
        : 'Unknown'

    setStatuses(
      (previous) => ({
        ...previous,
        [buildingStatus]: true,
      }),
    )

    setBorough('All')
    setSelected(match)

    setFocusBbl(
      String(
        match.bbl ||
          match.id,
      ),
    )

    setSearchMessage(
      `Focused on ${match.address || match.bbl}.`,
    )
  }

  const handleSearchKeyDown = (
    event,
  ) => {
    if (
      event.key === 'Enter'
    ) {
      submitSearch()
    }
  }

  const selectedStatus =
    selected
      ? STATUS[
          selected.status
        ]
          ? selected.status
          : 'Unknown'
      : null

  const difference =
    selected &&
    selected.emissions !==
      null &&
    selected.limit !==
      null
      ? Number(
          selected.emissions,
        ) -
        Number(
          selected.limit,
        )
      : null

  return (
    <div className="flex min-h-screen flex-col bg-white text-black">
      <Navbar />

      <main className="flex-1">
        <section className="border-b border-gray-200 bg-[#F7F8F6]">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
            <p className="text-sm font-bold uppercase tracking-wider text-[#0068A8]">
              Compliance Map
            </p>

            <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
              NYC Building Compliance Map
            </h1>

            <p className="mt-4 max-w-4xl text-sm leading-7 text-gray-700 sm:text-base">
              Explore covered Local Law 97 buildings using real NYC building
              footprints and roof heights. Building color reflects current
              compliance status.
            </p>
          </div>
        </section>

        <section className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)_300px]">
            <aside className="border-t-4 border-[#006B3C] bg-[#F7F8F6] p-5">
              <h2 className="text-lg font-bold">
                Search and filters
              </h2>

              <div className="mt-5">
                <label
                  htmlFor="map-search"
                  className="block text-sm font-semibold"
                >
                  Building
                </label>

                <input
                  id="map-search"
                  type="text"
                  value={query}
                  onChange={(event) =>
                    setQuery(
                      event.target.value,
                    )
                  }
                  onKeyDown={
                    handleSearchKeyDown
                  }
                  placeholder="Address, BIN, or BBL"
                  className="mt-1 w-full border border-gray-400 bg-white px-3 py-2 text-base text-black outline-none focus:border-[#0068A8]"
                />

                <button
                  type="button"
                  onClick={
                    submitSearch
                  }
                  className="mt-2 w-full bg-[#006B3C] px-4 py-2 font-bold text-white transition hover:bg-[#004F2D]"
                >
                  Find Building
                </button>

                {searchMessage && (
                  <p className="mt-2 text-xs leading-5 text-gray-600">
                    {searchMessage}
                  </p>
                )}
              </div>

              <div className="mt-5">
                <label
                  htmlFor="map-borough"
                  className="block text-sm font-semibold"
                >
                  Borough
                </label>

                <select
                  id="map-borough"
                  value={borough}
                  onChange={(event) => {
                    setBorough(
                      event.target.value,
                    )

                    setSelected(
                      null,
                    )
                  }}
                  className="mt-1 w-full border border-gray-400 bg-white px-3 py-2 text-base outline-none focus:border-[#0068A8]"
                >
                  {BOROUGHS.map(
                    (item) => (
                      <option
                        key={item}
                        value={item}
                      >
                        {item}
                      </option>
                    ),
                  )}
                </select>
              </div>

              <fieldset className="mt-5">
                <legend className="text-sm font-semibold">
                  Compliance status
                </legend>

                <div className="mt-2 space-y-1">
                  {Object.entries(
                    STATUS,
                  ).map(
                    ([
                      label,
                      config,
                    ]) => (
                      <label
                        key={label}
                        className="flex items-center gap-2 py-1 text-sm"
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
                          className="h-4 w-4"
                        />

                        <span
                          className="inline-block h-3 w-3 rounded-full"
                          style={{
                            backgroundColor:
                              config.color,
                          }}
                        />

                        <span>
                          {label}
                        </span>
                      </label>
                    ),
                  )}
                </div>
              </fieldset>

              <button
                type="button"
                onClick={
                  clearFilters
                }
                className="mt-5 w-full border border-[#006B3C] px-4 py-2 font-bold text-[#006B3C] transition hover:bg-[#006B3C] hover:text-white"
              >
                Clear filters
              </button>

              {!dataLoading &&
                !dataError && (
                  <div className="mt-6 border-t border-gray-300 pt-4 text-xs leading-5 text-gray-600">
                    <p>
                      Showing{' '}
                      <strong>
                        {visibleBuildingCount.toLocaleString()}
                      </strong>{' '}
                      covered building records.
                    </p>

                    {mapStats && (
                      <p className="mt-2">
                        3D footprint coverage:{' '}
                        <strong>
                          {Number(
                            mapStats.matchedBblCount ||
                              0,
                          ).toLocaleString()}
                        </strong>{' '}
                        of 16,459 BBLs.
                      </p>
                    )}
                  </div>
                )}
            </aside>

            <section
              aria-label="3D map of covered NYC buildings"
              className="min-w-0"
            >
              {dataLoading && (
                <div className="flex h-[420px] items-center justify-center border border-gray-300 bg-white sm:h-[520px] lg:h-[620px]">
                  <p className="font-bold">
                    Loading building data...
                  </p>
                </div>
              )}

              {!dataLoading &&
                dataError && (
                  <div className="flex h-[420px] items-center justify-center border border-red-300 bg-red-50 px-6 text-center sm:h-[520px] lg:h-[620px]">
                    <div>
                      <p className="font-bold text-red-800">
                        Map data could not be loaded
                      </p>

                      <p className="mt-2 text-sm text-red-700">
                        {dataError}
                      </p>
                    </div>
                  </div>
                )}

              {!dataLoading &&
                !dataError && (
                  <ThreeComplianceMap
                    buildingsByBbl={
                      buildingsByBbl
                    }
                    borough={
                      borough
                    }
                    statuses={
                      statuses
                    }
                    focusBbl={
                      focusBbl
                    }
                    onSelect={
                      setSelected
                    }
                    onReady={
                      setMapStats
                    }
                  />
                )}

              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border border-gray-300 bg-white px-4 py-3 text-sm">
                <span className="font-bold">
                  Current compliance
                </span>

                {Object.entries(
                  STATUS,
                ).map(
                  ([
                    label,
                    config,
                  ]) => (
                    <span
                      key={
                        label
                      }
                      className="flex items-center gap-2"
                    >
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{
                          backgroundColor:
                            config.color,
                        }}
                      />

                      {label}
                    </span>
                  ),
                )}
              </div>
            </section>

            <aside className="border-t-4 border-[#0068A8] bg-[#F7F8F6] p-5">
              <h2 className="text-lg font-bold">
                Selected building
              </h2>

              {!selected ? (
                <p className="mt-3 text-sm leading-6 text-gray-600">
                  Select a 3D building or search for an address, BIN, or BBL to
                  review its Local Law 97 information.
                </p>
              ) : (
                <div className="mt-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-lg font-bold uppercase">
                        {selected.address ||
                          'Address unavailable'}
                      </p>

                      <p className="mt-1 text-sm text-gray-600">
                        {normalizeBorough(
                          selected.borough,
                        )}
                      </p>
                    </div>

                    <span
                      className="shrink-0 px-3 py-1 text-xs font-bold text-white"
                      style={{
                        backgroundColor:
                          STATUS[
                            selectedStatus
                          ].color,
                      }}
                    >
                      {selectedStatus}
                    </span>
                  </div>

                  {difference !==
                    null && (
                    <div className="mt-5 border border-gray-300 bg-white p-4">
                      <p
                        className={`text-xl font-bold ${
                          difference >
                          0
                            ? 'text-[#B3261E]'
                            : 'text-[#006B3C]'
                        }`}
                      >
                        {formatNumber(
                          Math.abs(
                            difference,
                          ),
                        )}{' '}
                        tCO₂e{' '}
                        {difference >
                        0
                          ? 'over'
                          : 'under'}{' '}
                        current limit
                      </p>
                    </div>
                  )}

                  <dl className="mt-5 space-y-3 text-sm">
                    <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                      <dt className="text-gray-600">
                        BBL
                      </dt>

                      <dd className="text-right font-semibold">
                        {selected.bbl ||
                          selected.id ||
                          'N/A'}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                      <dt className="text-gray-600">
                        BIN
                      </dt>

                      <dd className="max-w-[60%] break-words text-right font-semibold">
                        {selected.bin ||
                          'N/A'}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                      <dt className="text-gray-600">
                        Current emissions
                      </dt>

                      <dd className="text-right font-semibold">
                        {formatNumber(
                          selected.emissions,
                        )}{' '}
                        tCO₂e
                      </dd>
                    </div>

                    <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                      <dt className="text-gray-600">
                        Current limit
                      </dt>

                      <dd className="text-right font-semibold">
                        {formatNumber(
                          selected.limit,
                        )}{' '}
                        tCO₂e
                      </dd>
                    </div>

                    <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                      <dt className="text-gray-600">
                        2030 status
                      </dt>

                      <dd className="text-right font-semibold">
                        {selected.projected2030Status ||
                          'Unknown'}
                      </dd>
                    </div>

                    <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                      <dt className="text-gray-600">
                        2030 limit
                      </dt>

                      <dd className="text-right font-semibold">
                        {formatNumber(
                          selected.projected2030Limit,
                        )}{' '}
                        tCO₂e
                      </dd>
                    </div>

                    <div className="flex justify-between gap-4">
                      <dt className="text-gray-600">
                        Projected penalty
                      </dt>

                      <dd className="text-right font-semibold">
                        {formatCurrency(
                          selected.projectedPenalty,
                        )}
                      </dd>
                    </div>
                  </dl>

                  <Link
                    to={`/buildings/${
                      selected.id ||
                      selected.bbl
                    }`}
                    className="mt-6 block w-full bg-[#006B3C] px-5 py-3 text-center font-bold text-white transition hover:bg-[#004F2D]"
                  >
                    View building details
                  </Link>

                  <button
                    type="button"
                    onClick={() => {
                      setSelected(
                        null,
                      )

                      setFocusBbl(
                        '',
                      )
                    }}
                    className="mt-3 w-full border border-gray-400 bg-white px-5 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-100"
                  >
                    Clear selection
                  </button>
                </div>
              )}
            </aside>
          </div>

          <div className="mt-6 border-l-4 border-[#0068A8] bg-[#F7F8F6] px-5 py-4 text-xs leading-6 text-gray-600">
            <p>
              3D geometry is derived from NYC Open Data building footprints and
              roof-height attributes. Compliance colors come from this
              project&apos;s Local Law 97 database. Buildings without a matched
              footprint are not shown in the 3D model.
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default ComplianceMap