/**
 * Proportional status breakdown of all E-Challan records in the mock dataset.
 */
export function ChallanStatusOverview({ statusCounts = {} }) {
  const entries = [
    {
      label: 'Paid',
      count: statusCounts.Paid || 0,
      color: 'bg-emerald-600',
    },
    {
      label: 'Pending Payment',
      count: statusCounts['Pending Payment'] || statusCounts.Pending || 0,
      color: 'bg-[#F5A623]',
    },
    {
      label: 'Cancelled',
      count: statusCounts.Cancelled || 0,
      color: 'bg-red-600',
    },
  ]

  const total = Math.max(
    1,
    entries.reduce((sum, item) => sum + item.count, 0)
  )

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
      <div>
        <h3 className="text-base font-semibold text-[#101B2D]">
          Challan Status Overview
        </h3>
        <p className="text-xs text-slate-500">
          Derived directly from current mock E-Challan records
        </p>
      </div>

      {/* Stacked proportion bar */}
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
        {entries.map((entry) => {
          const widthPct = (entry.count / total) * 100
          if (widthPct <= 0) return null
          return (
            <div
              key={entry.label}
              style={{ width: `${widthPct}%` }}
              className={entry.color}
              title={`${entry.label}: ${entry.count}`}
            />
          )
        })}
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {entries.map((entry) => (
          <div
            key={entry.label}
            className="flex items-center justify-between rounded-md border border-slate-200 bg-[#F5F7FA] px-3 py-2.5"
          >
            <dt className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <span
                className={`h-2.5 w-2.5 rounded-full ${entry.color}`}
                aria-hidden="true"
              />
              {entry.label}
            </dt>
            <dd className="text-sm font-bold text-[#101B2D]">{entry.count}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
