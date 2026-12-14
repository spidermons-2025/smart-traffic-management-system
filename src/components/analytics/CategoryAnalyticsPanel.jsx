import { ArrowUpRight } from 'lucide-react'
import { Badge } from '../ui/Badge'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * Violation Category Analytics displaying category counts, percentage share,
 * fine volume, and approval/rejection breakdown with click-to-inspect drill-down.
 */
export function CategoryAnalyticsPanel({ categories = [], onSelectCategory }) {
  const maxCount = Math.max(1, ...categories.map((c) => c.count || 0))
  const totalCount = categories.reduce((sum, c) => sum + (c.count || 0), 0)

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D]">
            Violation Category Analytics
          </h3>
          <p className="text-xs text-slate-500">
            Distribution, fine exposure, and approval vs. rejection ratios across
            categories (click any row to inspect records)
          </p>
        </div>
        <Badge variant="neutral">{totalCount} Violations</Badge>
      </div>

      {totalCount === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
          No violations match the active filters.
        </div>
      ) : (
        <div className="space-y-3">
          {categories.map((cat) => {
            const barWidth = cat.count > 0 ? Math.max(4, Math.round((cat.count / maxCount) * 100)) : 0
            const reviewed = cat.approvedCount + cat.rejectedCount
            const approvedPct = reviewed > 0 ? Math.round((cat.approvedCount / reviewed) * 100) : 0
            const rejectedPct = reviewed > 0 ? 100 - approvedPct : 0

            return (
              <button
                key={cat.violationTypeId}
                type="button"
                onClick={() => onSelectCategory?.(cat)}
                className="w-full rounded-md border border-slate-200 bg-[#F5F7FA]/60 p-3 text-left transition hover:border-[#101B2D]/40 hover:bg-white cursor-pointer group"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#101B2D]">
                      {cat.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {cat.violationTypeId}
                    </span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 text-slate-400 opacity-0 transition group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-mono font-semibold text-[#101B2D]">
                      {cat.count} ({cat.percentage}%)
                    </span>
                    <span className="text-slate-600">
                      Issued Fines:{' '}
                      <strong className="text-[#101B2D]">
                        {formatInr(cat.issuedChallanFineAmount)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Volume bar */}
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    style={{ width: `${barWidth}%` }}
                    className="h-full rounded-full bg-[#101B2D]"
                  />
                </div>

                {/* Approval / Rejection / Pending summary */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-700 font-medium">
                      Approved: {cat.approvedCount}
                    </span>
                    <span className="text-red-700 font-medium">
                      Rejected: {cat.rejectedCount}
                    </span>
                    <span className="text-amber-700 font-medium">
                      Pending: {cat.pendingCount}
                    </span>
                  </div>
                  {reviewed > 0 ? (
                    <div className="flex items-center gap-2">
                      <span>
                        Approval Ratio: <strong>{cat.approvalRate}%</strong>
                      </span>
                      <div className="flex h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                        <div
                          style={{ width: `${approvedPct}%` }}
                          className="bg-emerald-600"
                        />
                        <div
                          style={{ width: `${rejectedPct}%` }}
                          className="bg-red-600"
                        />
                      </div>
                    </div>
                  ) : (
                    <span className="text-slate-400">No reviewed cases yet</span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
