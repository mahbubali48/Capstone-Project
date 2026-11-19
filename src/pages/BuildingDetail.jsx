import {
  useCallback,
  useEffect,
  useState,
} from 'react'

import {
  Link,
  useParams,
} from 'react-router-dom'

import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import StatusBadge from '../components/StatusBadge'

import {
  getBuilding,
} from '../services/buildingService'

function BuildingDetail() {
  const { id } = useParams()

  const [building, setBuilding] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadBuilding = useCallback(async () => {
    try {
      setLoading(true)
      setError('')
      setBuilding(null)

      const data = await getBuilding(id)

      if (!data) {
        setError(
          'The requested building could not be found.',
        )
        return
      }

      setBuilding(data)
    } catch {
      setError(
        'Unable to load building information. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadBuilding()
  }, [loadBuilding])

  if (loading) {
    return (
      <div className="min-h-screen bg-white text-black">
        <Navbar />

        <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-wider text-[#0068A8]">
            Building Overview
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            Loading building...
          </h1>

          <p className="mt-3 text-gray-600">
            Retrieving building information.
          </p>
        </main>

        <Footer />
      </div>
    )
  }

  if (error || !building) {
    return (
      <div className="min-h-screen bg-white text-black">
        <Navbar />

        <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-wider text-[#0068A8]">
            Building Not Found
          </p>

          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            We could not load this building.
          </h1>

          <p className="mt-3 text-gray-600">
            {error}
          </p>

          <div className="mt-6 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={loadBuilding}
              className="bg-[#006B3C] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#004F2D]"
            >
              Try Again
            </button>

            <Link
              to="/buildings"
              className="border border-[#0068A8] px-5 py-3 text-sm font-bold text-[#0068A8] hover:bg-[#0068A8] hover:text-white"
            >
              ← Back to Buildings
            </Link>
          </div>
        </main>

        <Footer />
      </div>
    )
  }

  const emissions =
    Number(building.emissions) || 0

  const limit =
    Number(building.limit) || 0

  const projected2030Limit =
    Number(building.projected2030Limit) || 0

  const historicalEmissions =
    Array.isArray(building.historicalEmissions)
      ? building.historicalEmissions
      : []

  const currentDifference =
    emissions - limit

  const isOverCurrentLimit =
    currentDifference > 0

  const difference2030 =
    emissions - projected2030Limit

  const isOver2030Limit =
    difference2030 > 0

  const requiredCurrentReduction =
    isOverCurrentLimit
      ? currentDifference
      : 0

  const required2030Reduction =
    isOver2030Limit
      ? difference2030
      : 0

  const reductionPercent2030 =
    emissions > 0 &&
    required2030Reduction > 0
      ? (
          (required2030Reduction /
            emissions) *
          100
        ).toFixed(1)
      : 0

  const maxHistoricalEmissions =
    historicalEmissions.length > 0
      ? Math.max(
          ...historicalEmissions.map(
            (item) =>
              Number(item.emissions) || 0,
          ),
        )
      : 0

  return (
    <div className="min-h-screen bg-white text-black">
      <Navbar />

      <main>
        <section className="border-b border-gray-200 bg-[#F7F8F6]">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
            <Link
              to="/buildings"
              className="text-sm font-bold text-[#0068A8] hover:underline"
            >
              ← Back to Buildings
            </Link>

            <p className="mt-6 text-sm font-bold uppercase tracking-wider text-[#0068A8]">
              Building Overview
            </p>

            <div className="mt-2 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h1 className="text-3xl font-bold sm:text-4xl">
                  {building.address ||
                    'Unknown Address'}
                </h1>

                <p className="mt-2 text-sm leading-6 text-gray-700 sm:text-base">
                  {building.borough ||
                    'Unknown Borough'}{' '}
                  · BIN {building.bin || 'N/A'} ·
                  BBL {building.bbl || 'N/A'}
                </p>
              </div>

              <StatusBadge
                status={building.status}
                className="px-4 py-2 text-sm"
              />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="border border-gray-300 p-5">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                Building Type
              </p>

              <p className="mt-2 text-xl font-bold sm:text-2xl">
                {building.buildingType ||
                  'N/A'}
              </p>
            </div>

            <div className="border border-gray-300 p-5">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                Gross Floor Area
              </p>

              <p className="mt-2 text-xl font-bold sm:text-2xl">
                {building.squareFeet
                  ? Number(
                      building.squareFeet,
                    ).toLocaleString()
                  : 'N/A'}{' '}
                {building.squareFeet
                  ? 'sq ft'
                  : ''}
              </p>
            </div>

            <div className="border border-gray-300 p-5">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                Current Emissions
              </p>

              <p className="mt-2 text-xl font-bold sm:text-2xl">
                {emissions.toLocaleString()} tCO₂e
              </p>
            </div>

            <div className="border border-gray-300 p-5">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                Projected Penalty
              </p>

              <p className="mt-2 text-xl font-bold sm:text-2xl">
                {building.projectedPenalty ||
                  'N/A'}
              </p>
            </div>
          </div>

          <div className="mt-8 border-l-4 border-[#006B3C] bg-[#F7F8F6] p-5 sm:mt-10 sm:p-6">
            <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
              Compliance Gap
            </p>

            <h2 className="mt-2 text-xl font-bold sm:text-2xl">
              Reduction Needed to Meet Emissions Limits
            </h2>

            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <div>
                <p className="text-sm font-semibold text-gray-600">
                  Current limit reduction
                </p>

                <p className="mt-1 text-2xl font-bold sm:text-3xl">
                  {requiredCurrentReduction.toLocaleString()}{' '}
                  tCO₂e
                </p>
              </div>

              <div>
                <p className="text-sm font-semibold text-gray-600">
                  2030 reduction needed
                </p>

                <p className="mt-1 text-2xl font-bold sm:text-3xl">
                  {required2030Reduction.toLocaleString()}{' '}
                  tCO₂e
                </p>
              </div>

              <div>
                <p className="text-sm font-semibold text-gray-600">
                  Reduction from current emissions
                </p>

                <p className="mt-1 text-2xl font-bold text-[#006B3C] sm:text-3xl">
                  {reductionPercent2030}%
                </p>
              </div>
            </div>
          </div>

          <div className="mt-8 grid gap-6 lg:mt-10 lg:grid-cols-2">
            <div className="border border-gray-300 p-5 sm:p-6">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                Compliance
              </p>

              <h2 className="mt-2 text-xl font-bold sm:text-2xl">
                Current LL97 Performance
              </h2>

              <div className="mt-6 space-y-5">
                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Current emissions
                  </span>

                  <span className="font-bold">
                    {emissions.toLocaleString()}{' '}
                    tCO₂e
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Applicable limit
                  </span>

                  <span className="font-bold">
                    {limit.toLocaleString()}{' '}
                    tCO₂e
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Amount{' '}
                    {isOverCurrentLimit
                      ? 'over'
                      : 'under'}{' '}
                    limit
                  </span>

                  <span
                    className={`font-bold ${
                      isOverCurrentLimit
                        ? 'text-red-700'
                        : 'text-green-700'
                    }`}
                  >
                    {Math.abs(
                      currentDifference,
                    ).toLocaleString()}{' '}
                    tCO₂e
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-600">
                    Compliance status
                  </span>

                  <StatusBadge
                    status={
                      building.status
                    }
                  />
                </div>
              </div>
            </div>

            <div className="border border-gray-300 p-5 sm:p-6">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                2030 Outlook
              </p>

              <h2 className="mt-2 text-xl font-bold sm:text-2xl">
                Projected Compliance
              </h2>

              <div className="mt-6 space-y-5">
                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Projected 2030 limit
                  </span>

                  <span className="font-bold">
                    {projected2030Limit.toLocaleString()}{' '}
                    tCO₂e
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Amount{' '}
                    {isOver2030Limit
                      ? 'over'
                      : 'under'}{' '}
                    2030 limit
                  </span>

                  <span
                    className={`font-bold ${
                      isOver2030Limit
                        ? 'text-red-700'
                        : 'text-green-700'
                    }`}
                  >
                    {Math.abs(
                      difference2030,
                    ).toLocaleString()}{' '}
                    tCO₂e
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-600">
                    Projected status
                  </span>

                  <StatusBadge
                    status={
                      building.projected2030Status
                    }
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 border border-gray-300 p-5 sm:mt-10 sm:p-6">
            <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
              Emissions Trend
            </p>

            <h2 className="mt-2 text-xl font-bold sm:text-2xl">
              Historical Emissions
            </h2>

            {historicalEmissions.length > 0 &&
            maxHistoricalEmissions > 0 ? (
              <div className="mt-6 w-full border border-dashed border-gray-400 bg-[#F7F8F6] p-3 sm:p-6">
                <div className="flex h-52 items-end border-b border-l border-gray-400 px-2 pb-4 sm:h-56 sm:px-4">
                  <div className="flex h-full w-full items-end justify-between gap-2">
                    {historicalEmissions.map(
                      (record) => {
                        const value =
                          Number(
                            record.emissions,
                          ) || 0

                        const height =
                          (value /
                            maxHistoricalEmissions) *
                          85

                        return (
                          <div
                            key={record.year}
                            className="flex h-full min-w-0 flex-1 items-end justify-center"
                          >
                            <div
                              className="w-5 bg-gray-300 sm:w-10"
                              style={{
                                height: `${height}%`,
                              }}
                            />
                          </div>
                        )
                      },
                    )}
                  </div>
                </div>

                <div className="mt-3 flex text-[10px] text-gray-500 sm:text-xs">
                  {historicalEmissions.map(
                    (record) => (
                      <span
                        key={record.year}
                        className="flex-1 text-center"
                      >
                        {record.year}
                      </span>
                    ),
                  )}
                </div>

                <p className="mt-4 text-center text-xs text-gray-500">
                  Prototype visualization — not real emissions data
                </p>
              </div>
            ) : (
              <div className="mt-6 border border-gray-300 bg-[#F7F8F6] px-6 py-10 text-center">
                <p className="font-bold">
                  Historical emissions unavailable
                </p>

                <p className="mt-2 text-sm text-gray-600">
                  Historical emissions data has not been provided for this building.
                </p>
              </div>
            )}
          </div>

          <div className="mt-8 border border-gray-300 p-5 sm:mt-10 sm:p-6">
            <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
              Retrofit Planning
            </p>

            <h2 className="mt-2 text-xl font-bold sm:text-2xl">
              Recommended Upgrades
            </h2>

            <p className="mt-3 max-w-3xl text-gray-700">
              Cost-efficient retrofit recommendations will be displayed here
              once the optimization engine and backend data are connected.
            </p>
          </div>

          <p className="mt-5 text-xs text-gray-500">
            Prototype data shown for frontend development. Values and
            recommendations will be replaced with backend data during
            integration.
          </p>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default BuildingDetail