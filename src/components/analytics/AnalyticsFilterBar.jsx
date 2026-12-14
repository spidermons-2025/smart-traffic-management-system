import { Filter, RotateCcw } from 'lucide-react'
import { VIOLATION_WORKFLOW_STATUSES } from '../../constants/violationConstants'
import { CHALLAN_STATUSES } from '../../constants/challanConstants'
import { getCurrentYear } from '../../utils/dateUtils'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

const TIME_RANGE_OPTIONS = [
  { value: 'all', label: 'All Available Dates' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'year', label: `This Year (${getCurrentYear()})` },
  { value: 'custom', label: 'Custom Date Range' },
]

/**
 * Unified Global Analytics Filters panel.
 * Updating any control updates all dependent KPIs, charts, drill-downs, and CSV exports.
 */
export function AnalyticsFilterBar({
  filters,
  filterOptions = { locations: [], vehicleTypes: [], violationTypes: [] },
  onChange,
  onReset,
}) {
  const activeCount = [
    filters.timeRange !== 'all',
    filters.violationTypeId !== 'all',
    filters.vehicleType !== 'all',
    filters.location !== 'all',
    filters.reviewStatus !== 'all',
    filters.challanStatus !== 'all',
  ].filter(Boolean).length

  const update = (patch) => onChange({ ...filters, ...patch })

  return (
    <div className="no-print rounded-lg border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[#101B2D]" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
            Global Analytics Filters
          </h2>
          {activeCount > 0 && (
            <Badge variant="amber">{activeCount} active</Badge>
          )}
        </div>
        {activeCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Filters
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div>
          <label
            htmlFor="analytics-time-range"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Time Range
          </label>
          <select
            id="analytics-time-range"
            value={filters.timeRange}
            onChange={(e) => update({ timeRange: e.target.value })}
            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            {TIME_RANGE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-violation-type"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Violation Type
          </label>
          <select
            id="analytics-violation-type"
            value={filters.violationTypeId}
            onChange={(e) => update({ violationTypeId: e.target.value })}
            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Categories</option>
            {(filterOptions.violationTypes || []).map((vt) => (
              <option key={vt.typeId} value={vt.typeId}>
                {vt.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-vehicle-type"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Vehicle Type
          </label>
          <select
            id="analytics-vehicle-type"
            value={filters.vehicleType}
            onChange={(e) => update({ vehicleType: e.target.value })}
            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Vehicle Types</option>
            {(filterOptions.vehicleTypes || []).map((vt) => (
              <option key={vt} value={vt}>
                {vt}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-location"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Location
          </label>
          <select
            id="analytics-location"
            value={filters.location}
            onChange={(e) => update({ location: e.target.value })}
            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Locations</option>
            {(filterOptions.locations || []).map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-review-status"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Review Status
          </label>
          <select
            id="analytics-review-status"
            value={filters.reviewStatus}
            onChange={(e) => update({ reviewStatus: e.target.value })}
            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Review Statuses</option>
            {VIOLATION_WORKFLOW_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="analytics-challan-status"
            className="mb-1 block text-[11px] font-medium text-slate-600"
          >
            Challan Status
          </label>
          <select
            id="analytics-challan-status"
            value={filters.challanStatus}
            onChange={(e) => update({ challanStatus: e.target.value })}
            className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value="all">All Challan Statuses</option>
            {CHALLAN_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filters.timeRange === 'custom' && (
        <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3">
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-medium">From</span>
            <input
              type="date"
              aria-label="Analytics custom date from"
              value={filters.dateFrom}
              onChange={(e) => update({ dateFrom: e.target.value })}
              className="h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-medium">To</span>
            <input
              type="date"
              aria-label="Analytics custom date to"
              value={filters.dateTo}
              onChange={(e) => update({ dateTo: e.target.value })}
              className="h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
            />
          </label>
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        Date rules: Violation metrics filter by <span className="font-mono">violationDate</span>;
        Challan metrics filter by <span className="font-mono">issuedAt</span>; Collection metrics
        filter by <span className="font-mono">completedAt</span> of Successful payments.
      </p>
    </div>
  )
}
