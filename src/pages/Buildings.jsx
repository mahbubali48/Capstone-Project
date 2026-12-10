import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'

import {
  Link,
  useSearchParams,
} from 'react-router-dom'

import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import StatusBadge from '../components/StatusBadge'

import {
  getBuildings,
} from '../services/buildingService'

function formatBorough(value) {
  if (!value) {
    return 'N/A'
  }

  const normalizedValue = String(value)
    .trim()
    .toLowerCase()

  if (
    normalizedValue === 'staten is' ||
    normalizedValue === 'staten island'
  ) {
    return 'Staten Island'
  }

  return normalizedValue.replace(
    /\b\w/g,
    (letter) => letter.toUpperCase(),
  )
}

function formatEmissions(value) {
  if (
    value === null ||
    value === undefined ||
    Number.isNaN(Number(value))
  ) {
    return 'N/A'
  }

  return Number(value).toLocaleString(undefined, {
    maximumFractionDigits: 3,
  })
}

function getBinValues(value) {
  if (!value) {
    return []
  }

  return String(value)
    .split(/[;,]/)
    .map((bin) => bin.trim())
    .filter(Boolean)
}

function formatBinSummary(value) {
  const bins = getBinValues(value)

  if (bins.length === 0) {
    return 'N/A'
  }

  if (bins.length <= 3) {
    return bins.join(', ')
  }

  return `${bins.slice(0, 3).join(', ')} +${
    bins.length - 3
  } more`
}

function Buildings() {
  const [searchParams] = useSearchParams()

  const urlSearch =
    searchParams.get('search') || ''

  const [buildings, setBuildings] = useState([])

  const [search, setSearch] =
    useState(urlSearch)

  const [debouncedSearch, setDebouncedSearch] =
    useState(urlSearch.trim())

  const [borough, setBorough] = useState('All')
  const [status, setStatus] = useState('All')

  const [currentPage, setCurrentPage] =
    useState(1)

  const [buildingsPerPage, setBuildingsPerPage] =
    useState(100)

  const [totalBuildings, setTotalBuildings] =
    useState(0)

  const [totalPages, setTotalPages] =
    useState(1)

  const [loading, setLoading] =
    useState(true)

  const [error, setError] =
    useState('')

  useEffect(() => {
    setSearch(urlSearch)
    setDebouncedSearch(urlSearch.trim())
    setCurrentPage(1)
  }, [urlSearch])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedSearch(search.trim())
      setCurrentPage(1)
    }, 300)

    return () => {
      window.clearTimeout(timeout)
    }
  }, [search])

  useEffect(() => {
    setCurrentPage(1)
  }, [
    borough,
    status,
    buildingsPerPage,
  ])

  const loadBuildings = useCallback(async () => {
    try {
      setLoading(true)
      setError('')

      const data = await getBuildings({
        page: currentPage,
        limit: buildingsPerPage,
        search: debouncedSearch,
        borough,
        status,
      })

      if (
        !data ||
        !Array.isArray(data.buildings) ||
        !data.pagination
      ) {
        throw new Error(
          'Building data is not in the expected format.',
        )
      }

      setBuildings(data.buildings)

      setTotalBuildings(
        Number(data.pagination.total) || 0,
      )

      setTotalPages(
        Math.max(
          1,
          Number(
            data.pagination.totalPages,
          ) || 1,
        ),
      )

      if (
        Number(data.pagination.page) &&
        Number(data.pagination.page) !==
          currentPage
      ) {
        setCurrentPage(
          Number(data.pagination.page),
        )
      }
    } catch {
      setBuildings([])
      setTotalBuildings(0)
      setTotalPages(1)

      setError(
        'Unable to load building data. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }, [
    currentPage,
    buildingsPerPage,
    debouncedSearch,
    borough,
    status,
  ])

  useEffect(() => {
    loadBuildings()
  }, [loadBuildings])

  const firstBuildingNumber =
    totalBuildings === 0
      ? 0
      : (currentPage - 1) *
          buildingsPerPage +
        1

  const lastBuildingNumber =
    Math.min(
      currentPage *
        buildingsPerPage,
      totalBuildings,
    )

  const pageBlockSize = 10

  const pageBlockStart =
    Math.floor(
      (currentPage - 1) /
        pageBlockSize,
    ) *
      pageBlockSize +
    1

  const pageBlockEnd =
    Math.min(
      pageBlockStart +
        pageBlockSize -
        1,
      totalPages,
    )

  const visiblePages = useMemo(
    () =>
      Array.from(
        {
          length:
            pageBlockEnd -
            pageBlockStart +
            1,
        },
        (_, index) =>
          pageBlockStart + index,
      ),
    [
      pageBlockStart,
      pageBlockEnd,
    ],
  )

  const scrollToResults = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  const goToPage = (page) => {
    setCurrentPage(page)
    scrollToResults()
  }

  const goToPreviousPageBlock = () => {
    const previousBlockStart =
      Math.max(
        1,
        pageBlockStart -
          pageBlockSize,
      )

    setCurrentPage(
      previousBlockStart,
    )

    scrollToResults()
  }

  const goToNextPageBlock = () => {
    const nextBlockStart =
      Math.min(
        totalPages,
        pageBlockEnd + 1,
      )

    setCurrentPage(
      nextBlockStart,
    )

    scrollToResults()
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-black">
      <Navbar />

      <main className="flex-1">
        <section className="border-b border-gray-200 bg-[#F7F8F6]">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
            <p className="text-sm font-bold uppercase tracking-wider text-[#0068A8]">
              Building Directory
            </p>

            <h1 className="mt-2 text-3xl font-bold text-black sm:text-4xl">
              Explore Covered Buildings
            </h1>

            <p className="mt-4 max-w-3xl text-sm leading-7 text-gray-700 sm:text-base">
              Search and filter buildings affected by Local Law 97 to review
              building identifiers, emissions information, and current
              compliance status.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="border border-gray-300 bg-white p-4 sm:p-6">
            <div className="grid gap-5 lg:grid-cols-[2fr_1fr_1fr]">
              <div>
                <label
                  htmlFor="building-search"
                  className="mb-2 block text-sm font-bold"
                >
                  Search Buildings
                </label>

                <input
                  id="building-search"
                  type="text"
                  value={search}
                  onChange={(e) =>
                    setSearch(
                      e.target.value,
                    )
                  }
                  placeholder="Enter address, BIN, or BBL"
                  className="w-full border border-gray-400 bg-white px-4 py-3 outline-none focus:border-[#0068A8]"
                />
              </div>

              <div>
                <label
                  htmlFor="borough-filter"
                  className="mb-2 block text-sm font-bold"
                >
                  Borough
                </label>

                <select
                  id="borough-filter"
                  value={borough}
                  onChange={(e) =>
                    setBorough(
                      e.target.value,
                    )
                  }
                  className="w-full border border-gray-400 bg-white px-4 py-3 outline-none focus:border-[#0068A8]"
                >
                  <option>All</option>
                  <option>Manhattan</option>
                  <option>Brooklyn</option>
                  <option>Queens</option>
                  <option>Bronx</option>
                  <option>Staten Island</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="status-filter"
                  className="mb-2 block text-sm font-bold"
                >
                  Compliance Status
                </label>

                <select
                  id="status-filter"
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value,
                    )
                  }
                  className="w-full border border-gray-400 bg-white px-4 py-3 outline-none focus:border-[#0068A8]"
                >
                  <option>All</option>
                  <option>Compliant</option>
                  <option>At Risk</option>
                  <option>Needs Review</option>
                  <option>Unknown</option>
                </select>
              </div>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-4 sm:mt-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-bold uppercase tracking-wider text-[#0068A8]">
                Results
              </p>

              <h2 className="mt-1 text-2xl font-bold">
                Covered Buildings
              </h2>
            </div>

            {!loading &&
              !error &&
              totalBuildings > 0 && (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <p className="text-sm text-gray-600">
                    Showing{' '}
                    {firstBuildingNumber}–
                    {lastBuildingNumber} of{' '}
                    {totalBuildings.toLocaleString()}
                  </p>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="rows-per-page"
                      className="text-sm text-gray-600"
                    >
                      Rows per page
                    </label>

                    <select
                      id="rows-per-page"
                      value={buildingsPerPage}
                      onChange={(e) =>
                        setBuildingsPerPage(
                          Number(
                            e.target.value,
                          ),
                        )
                      }
                      className="border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0068A8]"
                    >
                      <option value={100}>
                        100
                      </option>

                      <option value={150}>
                        150
                      </option>

                      <option value={200}>
                        200
                      </option>
                    </select>
                  </div>
                </div>
              )}
          </div>

          {loading && (
            <div className="mt-5 border border-gray-300 bg-[#F7F8F6] px-6 py-12 text-center">
              <p className="font-bold">
                Loading buildings...
              </p>

              <p className="mt-2 text-sm text-gray-600">
                Retrieving building information.
              </p>
            </div>
          )}

          {!loading &&
            error && (
              <div className="mt-5 border-l-4 border-red-700 bg-red-50 px-6 py-6">
                <p className="font-bold text-red-800">
                  Building data could not be loaded
                </p>

                <p className="mt-2 text-sm text-red-700">
                  {error}
                </p>

                <button
                  type="button"
                  onClick={
                    loadBuildings
                  }
                  className="mt-4 border border-red-700 px-4 py-2 text-sm font-bold text-red-700 transition hover:bg-red-700 hover:text-white"
                >
                  Try Again
                </button>
              </div>
            )}

          {!loading &&
            !error && (
              <>
                <div className="mt-5 space-y-4 md:hidden">
                  {buildings.map(
                    (building) => (
                      <article
                        key={
                          building.id
                        }
                        className="border border-gray-300 bg-white p-5"
                      >
                        <div className="flex flex-col gap-3">
                          <div>
                            <p className="break-words text-lg font-bold uppercase">
                              {building.address ||
                                'Address unavailable'}
                            </p>

                            <p className="mt-1 text-sm text-gray-600">
                              {formatBorough(
                                building.borough,
                              )}
                            </p>
                          </div>

                          <StatusBadge
                            status={
                              building.status
                            }
                          />
                        </div>

                        <dl className="mt-5 space-y-3 text-sm">
                          <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                            <dt className="text-gray-600">
                              BIN
                            </dt>

                            <dd
                              className="min-w-0 max-w-[70%] break-words text-right font-semibold"
                              title={
                                building.bin
                                  ? String(
                                      building.bin,
                                    )
                                  : undefined
                              }
                            >
                              {formatBinSummary(
                                building.bin,
                              )}
                            </dd>
                          </div>

                          <div className="flex justify-between gap-4 border-b border-gray-200 pb-3">
                            <dt className="text-gray-600">
                              BBL
                            </dt>

                            <dd className="font-semibold">
                              {building.bbl ||
                                'N/A'}
                            </dd>
                          </div>

                          <div className="flex justify-between gap-4">
                            <dt className="text-gray-600">
                              Emissions
                            </dt>

                            <dd className="font-semibold">
                              {formatEmissions(
                                building.emissions,
                              )}{' '}
                              tCO₂e
                            </dd>
                          </div>
                        </dl>

                        <Link
                          to={`/buildings/${building.id}`}
                          className="mt-5 block border border-[#0068A8] px-4 py-3 text-center text-sm font-bold text-[#0068A8] transition hover:bg-[#0068A8] hover:text-white"
                        >
                          View Building →
                        </Link>
                      </article>
                    ),
                  )}
                </div>

                <div className="mt-5 hidden overflow-x-auto border border-gray-300 md:block">
                  <table className="w-full table-fixed border-collapse">
                    <colgroup>
                      <col className="w-[28%]" />
                      <col className="w-[12%]" />
                      <col className="w-[15%]" />
                      <col className="w-[13%]" />
                      <col className="w-[14%]" />
                      <col className="w-[10%]" />
                      <col className="w-[8%]" />
                    </colgroup>

                    <thead className="bg-[#006B3C] text-left text-white">
                      <tr>
                        <th className="px-4 py-4 text-sm font-bold">
                          Address
                        </th>

                        <th className="px-4 py-4 text-sm font-bold">
                          Borough
                        </th>

                        <th className="px-4 py-4 text-sm font-bold">
                          BIN
                        </th>

                        <th className="px-4 py-4 text-sm font-bold">
                          BBL
                        </th>

                        <th className="px-4 py-4 text-sm font-bold">
                          Emissions
                        </th>

                        <th className="px-4 py-4 text-center text-sm font-bold">
                          Compliance
                        </th>

                        <th className="px-4 py-4" />
                      </tr>
                    </thead>

                    <tbody>
                      {buildings.map(
                        (building) => (
                          <tr
                            key={
                              building.id
                            }
                            className="border-t border-gray-200 hover:bg-[#F7F8F6]"
                          >
                            <td className="px-4 py-5 align-top font-semibold">
                              <span className="block break-words uppercase">
                                {building.address ||
                                  'Address unavailable'}
                              </span>
                            </td>

                            <td className="px-4 py-5 align-top text-sm text-gray-700">
                              {formatBorough(
                                building.borough,
                              )}
                            </td>

                            <td
                              className="px-4 py-5 align-top text-sm text-gray-700"
                              title={
                                building.bin
                                  ? String(
                                      building.bin,
                                    )
                                  : undefined
                              }
                            >
                              <span className="block break-words">
                                {formatBinSummary(
                                  building.bin,
                                )}
                              </span>
                            </td>

                            <td className="px-4 py-5 align-top text-sm text-gray-700">
                              {building.bbl ||
                                'N/A'}
                            </td>

                            <td className="px-4 py-5 align-top text-sm text-gray-700">
                              {formatEmissions(
                                building.emissions,
                              )}{' '}
                              tCO₂e
                            </td>

                            <td className="px-4 py-5 align-middle">
                              <div className="flex items-center justify-center">
                                <StatusBadge
                                  status={
                                    building.status
                                  }
                                />
                              </div>
                            </td>

                            <td className="px-4 py-5 text-right align-top">
                              <Link
                                to={`/buildings/${building.id}`}
                                className="whitespace-nowrap text-sm font-bold text-[#0068A8] hover:underline"
                              >
                                View →
                              </Link>
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>

                {buildings.length ===
                  0 && (
                    <div className="mt-5 border border-gray-300 px-6 py-12 text-center">
                      <p className="font-bold">
                        No buildings found
                      </p>

                      <p className="mt-2 text-sm text-gray-600">
                        Try changing your search or filter options.
                      </p>
                    </div>
                  )}

                {totalPages > 1 && (
                  <div className="mt-6 flex flex-col items-center gap-4 border-t border-gray-200 pt-6">
                    <p className="text-sm text-gray-600">
                      Page {currentPage} of{' '}
                      {totalPages}
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={
                          goToPreviousPageBlock
                        }
                        disabled={
                          pageBlockStart ===
                          1
                        }
                        className="border border-[#0068A8] px-3 py-2 text-sm font-bold text-[#0068A8] transition hover:bg-[#0068A8] hover:text-white disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-white"
                      >
                        ← Previous 10
                      </button>

                      {visiblePages.map(
                        (page) => (
                          <button
                            key={page}
                            type="button"
                            onClick={() =>
                              goToPage(
                                page,
                              )
                            }
                            aria-current={
                              currentPage ===
                              page
                                ? 'page'
                                : undefined
                            }
                            className={`min-w-10 border px-3 py-2 text-sm font-bold transition ${
                              currentPage ===
                              page
                                ? 'border-[#0068A8] bg-[#0068A8] text-white'
                                : 'border-gray-300 text-gray-700 hover:border-[#0068A8] hover:text-[#0068A8]'
                            }`}
                          >
                            {page}
                          </button>
                        ),
                      )}

                      <button
                        type="button"
                        onClick={
                          goToNextPageBlock
                        }
                        disabled={
                          pageBlockEnd ===
                          totalPages
                        }
                        className="border border-[#0068A8] px-3 py-2 text-sm font-bold text-[#0068A8] transition hover:bg-[#0068A8] hover:text-white disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-white"
                      >
                        Next 10 →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

          {!loading &&
            !error && (
              <p className="mt-4 text-xs leading-5 text-gray-500">
                Building and emissions information is loaded from the project
                database through the dashboard API. Compliance calculations may
                be unavailable for records with incomplete source data.
              </p>
            )}
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default Buildings