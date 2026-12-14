import { useState } from 'react'
import { Badge } from '../ui/Badge'

const GRANULARITY_OPTIONS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
]

/**
 * Interactive Violation Trend Chart built with native flexbox/SVG.
 * Displays Total, Approved, Rejected, and Pending Review trends across
 * Daily, Weekly, or Monthly buckets derived strictly from actual timestamps.
 */
export function InteractiveTrendChart({
  data = [],
  granularity = 'monthly',
  onGranularityChange,
  onSelectBucket,
}) {
  const [hoveredKey, setHoveredKey] = useState(null)

  const maxVal = Math.max(
    1,
    ...data.map((d) =>
      Math.max(d.total || 0, d.approved || 0, d.rejected || 0, d.pending || 0)
    )
  )

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-[#101B2D]">
              Violation Trend Analytics
            </h3>
            <Badge variant="neutral">Demonstration Data</Badge>
          </div>
          <p className="text-xs text-slate-500">
            Grouped from actual <span className="font-mono">violationDate</span>{' '}
            timestamps (click a bucket to inspect records)
          </p>
        </div>

        <div className="no-print inline-flex rounded-md border border-slate-200 bg-[#F5F7FA] p-0.5">
          {GRANULARITY_OPTIONS.map((opt) => {
            const active = granularity === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onGranularityChange?.(opt.id)}
                className={`rounded px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#101B2D] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#101B2D]'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#101B2D]" aria-hidden="true" />
          Total Violations
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
          Approved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#F5A623]" aria-hidden="true" />
          Pending Review
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-red-600" aria-hidden="true" />
          Rejected
        </span>
      </div>

      {data.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
          No violation records fall within the selected global filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[420px] flex items-end gap-3 border-t border-slate-100 pt-8 h-56">
            {data.map((point) => {
              const totalH = Math.max(6, Math.round((point.total / maxVal) * 100))
              const approvedH =
                point.approved > 0
                  ? Math.max(6, Math.round((point.approved / maxVal) * 100))
                  : 0
              const pendingH =
                point.pending > 0
                  ? Math.max(6, Math.round((point.pending / maxVal) * 100))
                  : 0
              const rejectedH =
                point.rejected > 0
                  ? Math.max(6, Math.round((point.rejected / maxVal) * 100))
                  : 0
              const isHovered = hoveredKey === point.key

              return (
                <button
                  key={point.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(point.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => onSelectBucket?.(point)}
                  className="relative flex-1 min-w-[60px] h-full flex flex-col items-center justify-end gap-2 rounded p-1 hover:bg-slate-50 cursor-pointer text-left"
                >
                  {isHovered && (
                    <div className="absolute -top-6 z-10 whitespace-nowrap rounded border border-slate-700 bg-[#101B2D] px-2.5 py-1 text-[11px] font-medium text-white shadow-sm">
                      {point.label}: {point.total} Total • {point.approved} Appr •{' '}
                      {point.pending} Pend • {point.rejected} Rej
                    </div>
                  )}

                  <div className="flex h-36 w-full items-end justify-center gap-1">
                    <div
                      style={{ height: `${totalH}%` }}
                      className="w-2.5 rounded-t bg-[#101B2D]"
                      title={`Total: ${point.total}`}
                    />
                    <div
                      style={{ height: `${approvedH}%` }}
                      className="w-2.5 rounded-t bg-emerald-600"
                      title={`Approved: ${point.approved}`}
                    />
                    <div
                      style={{ height: `${pendingH}%` }}
                      className="w-2.5 rounded-t bg-[#F5A623]"
                      title={`Pending Review: ${point.pending}`}
                    />
                    <div
                      style={{ height: `${rejectedH}%` }}
                      className="w-2.5 rounded-t bg-red-600"
                      title={`Rejected: ${point.rejected}`}
                    />
                  </div>

                  <div className="text-center">
                    <p className="font-mono text-[11px] font-semibold text-slate-700">
                      {point.label}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400">
                      {point.total} rec
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
