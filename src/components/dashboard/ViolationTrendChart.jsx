import { useState } from 'react'
import { Badge } from '../ui/Badge'

/**
 * Clean, responsive bar comparison chart showing Violation Captures vs. Challans Issued.
 * Built natively with Tailwind and SVG/flexbox without extra chart dependencies.
 */
export function ViolationTrendChart({ data = [] }) {
  const [hoveredMonth, setHoveredMonth] = useState(null)
  const maxVal = Math.max(
    10,
    ...data.flatMap((d) => [d.violations || 0, d.challans || 0])
  )

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D]">
            Violation &amp; E-Challan Trends
          </h3>
          <p className="text-xs text-slate-500">
            6-month illustrative baseline with live December mock dataset counts
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#101B2D]" aria-hidden="true" />
            Violations
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#F5A623]" aria-hidden="true" />
            Challans Issued
          </span>
          <Badge variant="neutral">Sample Data</Badge>
        </div>
      </div>

      {/* Bar Chart Area */}
      <div className="grid grid-cols-6 gap-3 pt-4 border-t border-slate-100 items-end h-52">
        {data.map((point) => {
          const violationHeight = Math.max(8, Math.round((point.violations / maxVal) * 100))
          const challanHeight = Math.max(8, Math.round((point.challans / maxVal) * 100))
          const isHovered = hoveredMonth === point.month

          return (
            <div
              key={point.month}
              onMouseEnter={() => setHoveredMonth(point.month)}
              onMouseLeave={() => setHoveredMonth(null)}
              className="relative flex h-full flex-col items-center justify-end gap-2 group"
            >
              {isHovered && (
                <div className="absolute -top-2 z-10 whitespace-nowrap rounded border border-slate-200 bg-[#101B2D] px-2 py-1 text-[11px] font-medium text-white shadow-xs">
                  {point.month}: {point.violations}V / {point.challans}C
                </div>
              )}
              <div className="flex h-36 w-full items-end justify-center gap-1.5 px-1">
                <div
                  style={{ height: `${violationHeight}%` }}
                  className="w-3.5 sm:w-4 rounded-t bg-[#101B2D] transition-all duration-200 group-hover:bg-[#17263D]"
                  title={`${point.month} Violations: ${point.violations}`}
                />
                <div
                  style={{ height: `${challanHeight}%` }}
                  className="w-3.5 sm:w-4 rounded-t bg-[#F5A623] transition-all duration-200 group-hover:bg-[#d98d12]"
                  title={`${point.month} Challans: ${point.challans}`}
                />
              </div>
              <div className="text-center">
                <p className="text-xs font-medium text-slate-700">{point.month}</p>
                <p className="text-[10px] font-mono text-slate-400">
                  {point.violations}/{point.challans}
                </p>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
