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
import EmissionsTrendChart from '../components/EmissionsTrendChart'

import {
  getBuilding,
} from '../services/buildingService'

function toNumber(value) {
  if (
    value === null ||
    value === undefined ||
    value === ''
  ) {
    return null
  }

  const number = Number(value)

  return Number.isFinite(number)
    ? number
    : null
}

function formatNumber(value, maximumFractionDigits = 3) {
  const number = toNumber(value)

  if (number === null) {
    return 'N/A'
  }

  return number.toLocaleString(undefined, {
    maximumFractionDigits,
  })
}

function formatCurrency(value) {
  const number = toNumber(value)

  if (number === null) {
    return 'N/A'
  }

  return number.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

function formatBorough(value) {
  if (!value) {
    return 'Unknown Borough'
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

function formatBuildingType(value) {
  if (!value) {
    return 'N/A'
  }

  return String(value)
    .toLowerCase()
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase(),
    )
}

function formatText(value) {
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === ''
  ) {
    return 'N/A'
  }

  return String(value)
}
function formatIdList(value, maxShown = 3) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return 'N/A'
  }

  const parts = String(value)
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (parts.length === 0) {
    return 'N/A'
  }

  const shown = parts.slice(0, maxShown).join(', ')

  return parts.length > maxShown
    ? `${shown} +${parts.length - maxShown} more`
    : shown
}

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
      <div className="flex min-h-screen flex-col bg-white text-black">
        <Navbar />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16 sm:px-6">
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
      <div className="flex min-h-screen flex-col bg-white text-black">
        <Navbar />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16 sm:px-6">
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
    toNumber(building.emissions)

  const limit =
    toNumber(building.limit)

  const projected2030Emissions =
    toNumber(
      building.projected2030Emissions,
    )

  const projected2030Limit =
    toNumber(
      building.projected2030Limit,
    )

  const projectedPenalty =
    toNumber(building.projectedPenalty)

  const retrofitCost =
    toNumber(building.retrofitCost)

  const retrofitAvoidedPenalty5yr =
    toNumber(
      building.retrofitAvoidedPenalty5yr,
    )

  const retrofitRemainingPenaltyYr =
    toNumber(
      building.retrofitRemainingPenaltyYr,
    )

  const historicalEmissions =
    Array.isArray(
      building.historicalEmissions,
    )
      ? building.historicalEmissions
      : []

  const hasCurrentComparison =
    emissions !== null &&
    limit !== null

  const currentDifference =
    hasCurrentComparison
      ? emissions - limit
      : null

  const isOverCurrentLimit =
    currentDifference !== null &&
    currentDifference > 0

  const requiredCurrentReduction =
    currentDifference !== null &&
    currentDifference > 0
      ? currentDifference
      : 0

  const has2030Projection =
    projected2030Emissions !== null &&
    projected2030Limit !== null

  const difference2030 =
    has2030Projection
      ? projected2030Emissions -
        projected2030Limit
      : null

  const isOver2030Limit =
    difference2030 !== null &&
    difference2030 > 0

  const required2030Reduction =
    difference2030 !== null &&
    difference2030 > 0
      ? difference2030
      : 0

  const reductionPercent2030 =
    projected2030Emissions !== null &&
    projected2030Emissions > 0 &&
    required2030Reduction > 0
      ? (
          (required2030Reduction /
            projected2030Emissions) *
          100
        ).toFixed(1)
      : '0.0'

  const projectionYearsUsed =
    toNumber(building.projectionYearsUsed)

  const projectionFirstYear =
    toNumber(building.projectionFirstYear)

  const projectionLatestYear =
    toNumber(building.projectionLatestYear)

  const projectionIsActive =
    Number(
      building.projected2030Active,
    ) === 1

  const retrofitAvailable =
    building.retrofitAvailable === true

  const retrofitComplies =
    building.retrofitComplies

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
                <h1 className="text-3xl font-bold uppercase sm:text-4xl">
                  {building.address ||
                    'Unknown Address'}
                </h1>

                <p className="mt-2 break-words text-sm leading-6 text-gray-700 sm:text-base">
                  {formatBorough(
                    building.borough,
                  )}{' '}
                  · BIN {formatIdList(building.bin)} ·
                  BBL {formatIdList(building.bbl)}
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
                {formatBuildingType(
                  building.buildingType,
                )}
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
                {formatNumber(emissions)}{' '}
                {emissions !== null
                  ? 'tCO₂e'
                  : ''}
              </p>
            </div>

            <div className="border border-gray-300 p-5">
              <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                Projected 2030 Penalty
              </p>

              <p className="mt-2 text-xl font-bold sm:text-2xl">
                {formatCurrency(
                  projectedPenalty,
                )}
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
                  {hasCurrentComparison
                    ? formatNumber(
                        requiredCurrentReduction,
                      )
                    : 'N/A'}{' '}
                  {hasCurrentComparison
                    ? 'tCO₂e'
                    : ''}
                </p>
              </div>

              <div>
                <p className="text-sm font-semibold text-gray-600">
                  2030 reduction needed
                </p>

                <p className="mt-1 text-2xl font-bold sm:text-3xl">
                  {has2030Projection
                    ? formatNumber(
                        required2030Reduction,
                      )
                    : 'N/A'}{' '}
                  {has2030Projection
                    ? 'tCO₂e'
                    : ''}
                </p>
              </div>

              <div>
                <p className="text-sm font-semibold text-gray-600">
                  Reduction from projected emissions
                </p>

                <p className="mt-1 text-2xl font-bold text-[#006B3C] sm:text-3xl">
                  {has2030Projection
                    ? `${reductionPercent2030}%`
                    : 'N/A'}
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
                    {formatNumber(emissions)}{' '}
                    {emissions !== null
                      ? 'tCO₂e'
                      : ''}
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Applicable limit
                  </span>

                  <span className="font-bold">
                    {formatNumber(limit)}{' '}
                    {limit !== null
                      ? 'tCO₂e'
                      : ''}
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    {hasCurrentComparison
                      ? `Amount ${
                          isOverCurrentLimit
                            ? 'over'
                            : 'under'
                        } limit`
                      : 'Difference from limit'}
                  </span>

                  <span
                    className={`font-bold ${
                      !hasCurrentComparison
                        ? 'text-gray-600'
                        : isOverCurrentLimit
                          ? 'text-red-700'
                          : 'text-green-700'
                    }`}
                  >
                    {hasCurrentComparison
                      ? `${formatNumber(
                          Math.abs(
                            currentDifference,
                          ),
                        )} tCO₂e`
                      : 'N/A'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-600">
                    Compliance status
                  </span>

                  <StatusBadge
                    status={building.status}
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
                    Projected emissions
                  </span>

                  <span className="font-bold">
                    {formatNumber(
                      projected2030Emissions,
                    )}{' '}
                    {projected2030Emissions !==
                    null
                      ? 'tCO₂e'
                      : ''}
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    Projected 2030 limit
                  </span>

                  <span className="font-bold">
                    {formatNumber(
                      projected2030Limit,
                    )}{' '}
                    {projected2030Limit !== null
                      ? 'tCO₂e'
                      : ''}
                  </span>
                </div>

                <div className="flex justify-between gap-4 border-b border-gray-200 pb-4">
                  <span className="text-gray-600">
                    {has2030Projection
                      ? `Amount ${
                          isOver2030Limit
                            ? 'over'
                            : 'under'
                        } 2030 limit`
                      : 'Difference from 2030 limit'}
                  </span>

                  <span
                    className={`font-bold ${
                      !has2030Projection
                        ? 'text-gray-600'
                        : isOver2030Limit
                          ? 'text-red-700'
                          : 'text-green-700'
                    }`}
                  >
                    {has2030Projection
                      ? `${formatNumber(
                          Math.abs(
                            difference2030,
                          ),
                        )} tCO₂e`
                      : 'N/A'}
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

              <div className="mt-6 border-t border-gray-200 pt-5">
                <p className="text-sm leading-6 text-gray-600">
                  The 2030 baseline uses up to the
                  three most recent evaluated filing
                  years under the 2030 LL97 rules.
                  {projectionYearsUsed !== null && (
                    <>
                      {' '}
                      This projection uses{' '}
                      <span className="font-semibold text-gray-800">
                        {projectionYearsUsed}{' '}
                        {projectionYearsUsed === 1
                          ? 'year'
                          : 'years'}
                      </span>
                      {projectionFirstYear !==
                        null &&
                      projectionLatestYear !==
                        null
                        ? ` (${projectionFirstYear}${
                            projectionFirstYear !==
                            projectionLatestYear
                              ? `–${projectionLatestYear}`
                              : ''
                          })`
                        : ''}
                      .
                    </>
                  )}
                </p>

                {!projectionIsActive && (
                  <p className="mt-2 text-sm font-semibold text-amber-700">
                    This property does not have a
                    recent enough evaluated filing
                    for the active 2030 optimizer
                    baseline.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 sm:mt-10">
            <EmissionsTrendChart
              title="Historical Emissions"
              data={historicalEmissions}
              limit={limit}
            />

            <p className="mt-3 text-xs leading-5 text-gray-500">
              Historical emissions show available
              evaluated filing years using the LL97
              emissions methodology applied by the
              project database.
            </p>
          </div>

          <div className="mt-8 border border-gray-300 p-5 sm:mt-10 sm:p-6">
            <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
              Retrofit Planning
            </p>

            <h2 className="mt-2 text-xl font-bold sm:text-2xl">
              Retrofit Recommendation
            </h2>

            {retrofitAvailable ? (
              <>
                <div className="mt-5 border-l-4 border-[#0068A8] bg-[#F7F8F6] p-5">
                  <p className="text-sm font-bold uppercase tracking-wide text-[#0068A8]">
                    Recommended Retrofit Tier
                  </p>

                  <p className="mt-2 text-3xl font-bold">
                    {formatText(
                      building.retrofitTier,
                    )}
                  </p>

                  <p className="mt-3 max-w-4xl text-sm leading-6 text-gray-700">
                    The project optimizer recommends
                    the{' '}
                    <span className="font-bold">
                      {formatText(
                        building.retrofitTier,
                      )}
                    </span>{' '}
                    retrofit tier for this property
                    based on the modeled 2030
                    compliance gap and available
                    retrofit options.
                  </p>
                </div>

                <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="border border-gray-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                      Retrofit Effort
                    </p>

                    <p className="mt-2 text-xl font-bold">
                      {formatText(
                        building.retrofitEffort,
                      )}
                    </p>
                  </div>

                  <div className="border border-gray-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                      Estimated Cost
                    </p>

                    <p className="mt-2 text-xl font-bold">
                      {formatCurrency(
                        retrofitCost,
                      )}
                    </p>
                  </div>

                  <div className="border border-gray-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                      Avoided Penalty Over 5 Years
                    </p>

                    <p className="mt-2 text-xl font-bold text-[#006B3C]">
                      {formatCurrency(
                        retrofitAvoidedPenalty5yr,
                      )}
                    </p>
                  </div>

                  <div className="border border-gray-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                      Remaining Annual Penalty
                    </p>

                    <p className="mt-2 text-xl font-bold">
                      {formatCurrency(
                        retrofitRemainingPenaltyYr,
                      )}
                    </p>
                  </div>

                  <div className="border border-gray-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                      Meets 2030 Cap
                    </p>

                    <p
                      className={`mt-2 text-xl font-bold ${
                        retrofitComplies === true
                          ? 'text-green-700'
                          : retrofitComplies === false
                            ? 'text-red-700'
                            : 'text-gray-700'
                      }`}
                    >
                      {retrofitComplies === true
                        ? 'Yes'
                        : retrofitComplies === false
                          ? 'No'
                          : 'N/A'}
                    </p>
                  </div>

                  <div className="border border-gray-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-gray-600">
                      Property 2030 Status
                    </p>

                    <p className="mt-2 text-xl font-bold">
                      {formatText(
                        building.property2030Status,
                      )}
                    </p>
                  </div>
                </div>

                {retrofitComplies === false && (
                  <div className="mt-5 border-l-4 border-amber-600 bg-amber-50 px-4 py-4">
                    <p className="font-bold text-amber-900">
                      The modeled retrofit does not
                      fully reach the 2030 emissions
                      cap.
                    </p>

                    <p className="mt-2 text-sm leading-6 text-amber-800">
                      The optimizer recommends the{' '}
                      <span className="font-bold">
                        {formatText(
                          building.retrofitTier,
                        )}
                      </span>{' '}
                      tier as the strongest modeled
                      option for this property, but a
                      remaining annual penalty is
                      still projected after the
                      modeled improvements.
                    </p>
                  </div>
                )}

                {retrofitComplies === true && (
                  <div className="mt-5 border-l-4 border-green-700 bg-green-50 px-4 py-4">
                    <p className="font-bold text-green-900">
                      The modeled retrofit reaches
                      the 2030 emissions cap.
                    </p>

                    <p className="mt-2 text-sm leading-6 text-green-800">
                      The optimizer recommends the{' '}
                      <span className="font-bold">
                        {formatText(
                          building.retrofitTier,
                        )}
                      </span>{' '}
                      tier as sufficient to eliminate
                      the modeled 2030 excess
                      emissions penalty for this
                      property.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-5 border-l-4 border-gray-400 bg-[#F7F8F6] px-4 py-4">
                <p className="font-bold text-gray-800">
                  Retrofit recommendation unavailable
                </p>

                <p className="mt-2 max-w-3xl text-sm leading-6 text-gray-600">
                  Retrofit recommendations are only
                  available for properties with
                  sufficient optimizer input data and
                  a modeled need for 2030 compliance
                  improvements. This property does
                  not currently have an optimizer
                  recommendation.
                </p>

                {building.property2030Status && (
                  <p className="mt-2 text-sm text-gray-600">
                    Property 2030 status:{' '}
                    <span className="font-semibold text-gray-800">
                      {formatText(
                        building.property2030Status,
                      )}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="mt-5 text-xs leading-5 text-gray-500">
            Building, emissions, compliance,
            projection, and retrofit values are
            loaded from the project database through
            the dashboard API. Retrofit results
            reflect the project optimization model
            and represent modeled retrofit tiers,
            costs, and compliance outcomes rather
            than specific equipment or construction
            recommendations.
          </p>
        </section>
      </main>

      <Footer />
    </div>
  )
}

export default BuildingDetail