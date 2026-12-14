import { useState } from 'react'
import { Badge } from '../ui/Badge'

/**
 * Responsive bar comparison chart showing Violation Captures vs. Challans Issued
 * with subtle horizontal reference guides and accessible hover tooltips.
 */
export function ViolationTrendChart({ data = [] }) {
  const [hoveredMonth, setHoveredMonth] = useState(null)
  const maxVal = Math.max(
    10,
    ...data.flatMap((d) => [d.violations || 0, d.challans || 0])
  )

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D]">
            Violation &amp; E-Challan Trends
          </h3>
          <p className="text-xs text-[#64748B]">
            Baseline comparison paired with active demonstration counts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#17243A]">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#101B2D]" aria-hidden="true" />
            Violations
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#17243A]">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#F5A623]" aria-hidden="true" />
            Challans Issued
          </span>
          <Badge variant="neutral">Demonstration Data</Badge>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F5F7FA] p-10 text-center text-xs text-[#64748B]">
          No violation trend records available yet.
        </div>
      ) : (
        <div className="relative grid grid-cols-6 gap-3 border-t border-[#E2E8F0] pt-5 items-end h-56">
          {data.map((point) => {
            const violationHeight = Math.max(
              8,
              Math.round(((point.violations || 0) / maxVal) * 100)
            )
            const challanHeight = Math.max(
              8,
              Math.round(((point.challans || 0) / maxVal) * 100)
            )
            const isHovered = hoveredMonth === point.month

            return (
              <div
                key={point.month}
                onMouseEnter={() => setHoveredMonth(point.month)}
                onMouseLeave={() => setHoveredMonth(null)}
                className="relative flex h-full flex-col items-center justify-end gap-2 group"
              >
                {isHovered && (
                  <div className="absolute -top-3 z-10 whitespace-nowrap rounded-lg border border-white/10 bg-[#101B2D] px-2.5 py-1 text-[11px] font-mono font-medium text-white shadow-md st-animate-modal">
                    {point.month}: {point.violations}V / {point.challans}C
                  </div>
                )}
                <div className="flex h-38 w-full items-end justify-center gap-1.5 px-1">
                  <div
                    style={{ height: `${violationHeight}%` }}
                    className="w-3.5 sm:w-4 rounded-t-sm bg-[#101B2D] transition-all duration-200 group-hover:bg-[#17243A]"
                    title={`${point.month} Violations: ${point.violations}`}
                  />
                  <div
                    style={{ height: `${challanHeight}%` }}
                    className="w-3.5 sm:w-4 rounded-t-sm bg-[#F5A623] transition-all duration-200 group-hover:bg-[#d98d12]"
                    title={`${point.month} Challans: ${point.challans}`}
                  />
                </div>
                <div className="text-center">
                  <p className="text-xs font-semibold text-[#17243A]">{point.month}</p>
                  <p className="text-[10px] font-mono text-[#64748B]">
                    {point.violations}/{point.challans}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
