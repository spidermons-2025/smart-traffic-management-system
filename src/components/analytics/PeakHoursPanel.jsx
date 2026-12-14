import { useState } from 'react'
import { Clock } from 'lucide-react'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'

/**
 * Peak Violation Hours & Day-of-Week distribution derived strictly from
 * recorded violation timestamps in the demonstration dataset.
 */
export function PeakHoursPanel({ peakHours }) {
  const [hoveredHour, setHoveredHour] = useState(null)

  const hourly = peakHours?.hourlyDistribution || []
  const maxHourCount = Math.max(1, ...hourly.map((h) => h.count || 0))
  const dayDist = peakHours?.dayOfWeekDistribution || []
  const maxDayCount = Math.max(1, ...dayDist.map((d) => d.count || 0))
  const periods = peakHours?.timeOfDayBuckets || []

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#101B2D]">
            Peak Violation Hours (24-Hour Distribution)
          </h3>
          <p className="text-xs text-slate-500">
            Analyzed from recorded violation timestamps ({peakHours?.validTimeCount || 0}{' '}
            valid records
            {peakHours?.missingTimestampCount > 0
              ? `, ${peakHours.missingTimestampCount} missing time`
              : ''}
            )
          </p>
        </div>
        {peakHours?.peakHour ? (
          <Badge variant="amber">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Most Frequent: {peakHours.peakHour.label} ({peakHours.peakHour.count})
          </Badge>
        ) : (
          <Badge variant="neutral">No Timestamped Data</Badge>
        )}
      </div>

      <Alert variant="info" title="Recorded Timestamp Scope">
        These distributions reflect recorded violation timestamps within the available
        demonstration dataset and do not represent proof of city-wide traffic density.
      </Alert>

      {peakHours?.validTimeCount === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
          No valid hourly timestamps found for the active filter selection.
        </div>
      ) : (
        <>
          {/* 24-Hour Histogram */}
          <div className="overflow-x-auto">
            <div className="min-w-[540px] flex items-end gap-1 border-t border-slate-100 pt-7 h-44">
              {hourly.map((slot) => {
                const heightPct =
                  slot.count > 0
                    ? Math.max(10, Math.round((slot.count / maxHourCount) * 100))
                    : 4
                const isPeak =
                  peakHours?.peakHour && slot.hour === peakHours.peakHour.hour
                const isHovered = hoveredHour === slot.hour

                return (
                  <div
                    key={slot.hour}
                    onMouseEnter={() => setHoveredHour(slot.hour)}
                    onMouseLeave={() => setHoveredHour(null)}
                    className="relative flex-1 h-full flex flex-col items-center justify-end gap-1"
                  >
                    {isHovered && (
                      <div className="absolute -top-6 z-10 whitespace-nowrap rounded bg-[#101B2D] px-2 py-0.5 text-[10px] font-medium text-white shadow-xs">
                        {slot.label}: {slot.count} ({slot.percentage}%)
                      </div>
                    )}
                    <div className="flex h-28 w-full items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[14px] rounded-t transition-colors ${
                          slot.count === 0
                            ? 'bg-slate-100'
                            : isPeak
                            ? 'bg-[#F5A623]'
                            : 'bg-[#101B2D]'
                        }`}
                      />
                    </div>
                    <span className="font-mono text-[9px] text-slate-500">
                      {slot.shortLabel}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Time-of-Day & Day-of-Week Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                Time-of-Day Comparison
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {periods.map((p) => (
                  <div
                    key={p.id}
                    className="rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    <p className="text-[11px] font-medium text-slate-600">{p.label}</p>
                    <p className="mt-0.5 text-sm font-bold text-[#101B2D]">
                      {p.count}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({p.percentage}%)
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                Day-of-Week Variation
              </p>
              <div className="space-y-1.5">
                {dayDist.map((d) => {
                  const pct =
                    d.count > 0 ? Math.max(6, Math.round((d.count / maxDayCount) * 100)) : 0
                  return (
                    <div key={d.day} className="flex items-center gap-2 text-xs">
                      <span className="w-8 font-mono text-[11px] font-medium text-slate-600">
                        {d.day}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full rounded-full bg-[#101B2D]"
                        />
                      </div>
                      <span className="w-6 text-right font-mono text-[11px] font-semibold text-[#101B2D]">
                        {d.count}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
