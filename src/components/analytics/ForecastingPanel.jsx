import { useMemo } from 'react'
import { BarChart3, Clock, Info, TrendingUp } from 'lucide-react'
import { computeStatisticalForecast } from '../../utils/mobilityMath'
import { Badge } from '../ui/Badge'

/**
 * Transparent Statistical Forecasting Panel embedded into Admin Analytics.
 */
export function ForecastingPanel({ violations = [], incidents = [] }) {
  const forecast = useMemo(
    () => computeStatisticalForecast(violations, incidents),
    [violations, incidents]
  )

  return (
    <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#17243A]">
              Historical Activity Statistical Projection
            </h3>
          </div>
          <p className="text-xs text-[#74839A]">
            Transparent linear baseline derived strictly from recorded Firestore
            violations and incidents (Sample size: {forecast.sampleSize} events across{' '}
            {forecast.dateRangeLabel}).
          </p>
        </div>
        <Badge variant={forecast.sufficient ? 'cyan' : 'amber'}>
          {forecast.sufficient ? forecast.trendDirection : 'Small Sample Baseline'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
            Sample Size &amp; Span
          </p>
          <p className="mt-1 text-lg font-bold text-[#101B32]">
            {forecast.sampleSize} records
          </p>
          <p className="font-mono text-[11px] text-[#74839A]">{forecast.dateRangeLabel}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
            Mean Daily Volume
          </p>
          <p className="mt-1 text-lg font-bold text-[#101B32]">
            {forecast.dailyAverage} / active day
          </p>
          <p className="text-[11px] text-[#74839A]">Across {forecast.distinctDays || 0} active days</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A]">
            Expected Next Active Bucket
          </p>
          <p className="mt-1 text-lg font-bold text-[#182A46]">
            {forecast.sufficient ? `~${forecast.projectedNextDay}` : 'Needs ≥ 2 days'}
          </p>
          <p className="text-[11px] text-[#74839A]">Linear moving expectation</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74839A] flex items-center gap-1">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Historical Peak Hour
          </p>
          <p className="mt-1 text-sm font-bold text-[#101B32]">{forecast.peakHourLabel}</p>
          <p className="text-[11px] text-[#74839A]">Recorded timestamps only</p>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
        <Info className="h-4 w-4 text-[#20C6D7] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          <BarChart3 className="inline h-3.5 w-3.5 mr-1 text-slate-500" aria-hidden="true" />
          <strong>Statistical Disclosure:</strong> Projections reflect historical linear
          averages from the existing dataset ({forecast.sampleSize} samples) and do{' '}
          <strong>not</strong> represent confirmed future traffic demand or accident rates.
        </p>
      </div>
    </div>
  )
}
