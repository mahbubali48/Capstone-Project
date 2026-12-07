const WIDTH = 640
const HEIGHT = 320
const PAD = { top: 24, right: 24, bottom: 44, left: 64 }

function niceMax(value) {
  // Round the top of the y-axis up to a clean number (e.g. 8420 -> 9000).
  if (value <= 0) return 1

  const magnitude = Math.pow(
    10,
    Math.floor(Math.log10(value)),
  )

  return Math.ceil(value / magnitude) * magnitude
}

function EmissionsTrendChart({
  data,
  xKey = 'year',
  yKey = 'emissions',
  limit,
  unit = 'tCO₂e',
  title = 'Emissions trend',
}) {
  const points = Array.isArray(data)
    ? data.filter(
        (d) =>
          d &&
          Number.isFinite(Number(d[yKey])),
      )
    : []

  if (points.length === 0) {
    return (
      <section className="border border-gray-300 bg-white p-5">
        <h3 className="text-lg font-bold">
          {title}
        </h3>

        <p className="mt-2 text-sm text-gray-600">
          No emissions history is available for this building yet.
        </p>
      </section>
    )
  }

  const innerW =
    WIDTH - PAD.left - PAD.right

  const innerH =
    HEIGHT - PAD.top - PAD.bottom

  const values = points.map((d) =>
    Number(d[yKey]),
  )

  const hasLimit =
    Number.isFinite(Number(limit))

  const yMax = niceMax(
    Math.max(
      ...values,
      hasLimit ? Number(limit) : 0,
    ),
  )

  const xFor = (i) =>
    points.length === 1
      ? PAD.left + innerW / 2
      : PAD.left +
        (i / (points.length - 1)) *
          innerW

  const yFor = (v) =>
    PAD.top +
    innerH -
    (v / yMax) * innerH

  const linePath = points
    .map(
      (d, i) =>
        `${i === 0 ? 'M' : 'L'} ${xFor(
          i,
        )} ${yFor(Number(d[yKey]))}`,
    )
    .join(' ')

  const ticks = [
    0,
    0.25,
    0.5,
    0.75,
    1,
  ].map((t) => t * yMax)

  return (
    <section className="border border-gray-300 bg-white p-5">
      <h3 className="text-lg font-bold text-black">
        {title}
      </h3>

      {/* viewBox + w-full lets the chart shrink to any screen width */}
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mt-3 block h-auto w-full"
        role="img"
        aria-label={`${title}, ${points.length} data points`}
      >
        {/* grid lines + y-axis labels */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={
                WIDTH -
                PAD.right
              }
              y1={yFor(t)}
              y2={yFor(t)}
              stroke="#E3E7E4"
              strokeWidth="1"
            />

            <text
              x={
                PAD.left -
                8
              }
              y={
                yFor(t) +
                4
              }
              textAnchor="end"
              fontSize="12"
              fill="#4B5563"
            >
              {Math.round(
                t,
              ).toLocaleString()}
            </text>
          </g>
        ))}

        {/* optional 2024 limit line */}
        {hasLimit && (
          <g>
            <line
              x1={PAD.left}
              x2={
                WIDTH -
                PAD.right
              }
              y1={yFor(
                Number(limit),
              )}
              y2={yFor(
                Number(limit),
              )}
              stroke="#0068A8"
              strokeWidth="2"
              strokeDasharray="6 4"
            />

            <text
              x={
                WIDTH -
                PAD.right
              }
              y={
                values[
                  values.length -
                    1
                ] >=
                Number(limit)
                  ? yFor(
                      Number(
                        limit,
                      ),
                    ) + 16
                  : yFor(
                      Number(
                        limit,
                      ),
                    ) - 6
              }
              textAnchor="end"
              fontSize="12"
              fontWeight="700"
              fill="#0068A8"
            >
              2024 Limit:{' '}
              {Number(
                limit,
              ).toLocaleString()}
            </text>
          </g>
        )}

        {/* emissions line */}
        <path
          d={linePath}
          fill="none"
          stroke="#006B3C"
          strokeWidth="3"
        />

        {/* points + x-axis year labels */}
        {points.map(
          (d, i) => (
            <g
              key={`${d[xKey]}-${i}`}
            >
              <circle
                cx={xFor(i)}
                cy={yFor(
                  Number(
                    d[yKey],
                  ),
                )}
                r="5"
                fill="#006B3C"
              >
                <title>
                  {`${d[xKey]}: ${Number(
                    d[yKey],
                  ).toLocaleString()} ${unit}`}
                </title>
              </circle>

              <text
                x={xFor(i)}
                y={
                  HEIGHT -
                  PAD.bottom +
                  20
                }
                textAnchor="middle"
                fontSize="12"
                fill="#111111"
              >
                {d[xKey]}
              </text>
            </g>
          ),
        )}

        {/* y-axis unit */}
        <text
          x={PAD.left}
          y={14}
          fontSize="12"
          fontWeight="700"
          fill="#111111"
        >
          {unit}
        </text>
      </svg>

      <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span className="inline-block h-1 w-5 bg-[#006B3C]" />
          Emissions
        </span>

        {hasLimit && (
          <span className="flex items-center gap-2">
            <span className="inline-block h-0 w-5 border-t-2 border-dashed border-[#0068A8]" />
            2024 Limit
          </span>
        )}
      </div>
    </section>
  )
}

export default EmissionsTrendChart