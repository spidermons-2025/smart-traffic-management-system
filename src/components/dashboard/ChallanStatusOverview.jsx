/**
 * Proportional status breakdown of active digital E-Challan records.
 */
export function ChallanStatusOverview({ statusCounts = {} }) {
  const entries = [
    {
      label: 'Paid',
      count: statusCounts.Paid || 0,
      color: 'bg-emerald-600',
    },
    {
      label: 'Pending',
      count: statusCounts['Pending Payment'] || statusCounts.Pending || 0,
      color: 'bg-[#F5A623]',
    },
    {
      label: 'Cancelled',
      count: statusCounts.Cancelled || 0,
      color: 'bg-red-600',
    },
  ]

  const totalRaw = entries.reduce((sum, item) => sum + item.count, 0)
  const total = Math.max(1, totalRaw)

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D]">
            Challan Status Breakdown
          </h3>
          <p className="text-xs text-[#64748B]">
            Proportion across {totalRaw} recorded E-Challans
          </p>
        </div>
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
              className={`${entry.color} transition-all duration-300`}
              title={`${entry.label}: ${entry.count}`}
            />
          )
        })}
      </div>

      <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {entries.map((entry) => (
          <div
            key={entry.label}
            className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-2.5"
          >
            <dt className="flex items-center gap-2 text-xs font-medium text-[#17243A] truncate">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${entry.color}`}
                aria-hidden="true"
              />
              <span className="truncate">{entry.label}</span>
            </dt>
            <dd className="text-sm font-bold text-[#101B2D] pl-2">{entry.count}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
