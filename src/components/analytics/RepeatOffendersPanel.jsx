import { ShieldAlert, Users } from 'lucide-react'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * Repeat Offender Analytics panel.
 * Strictly classifies repeat vehicles or owners using ONLY Approved / Challan Issued
 * violations (>= minViolations). Pending and Rejected cases are excluded.
 */
export function RepeatOffendersPanel({
  records = [],
  mode = 'vehicles',
  minViolations = 2,
  onModeChange,
  onMinViolationsChange,
  onSelectOffender,
}) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-[#101B2D]">
              Repeat Offender Analysis (Approved Cases Only)
            </h3>
            <Badge variant="neutral">
              <Users className="h-3 w-3" aria-hidden="true" />
              {records.length} Flagged
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Vehicles or registered owners with {minViolations}+ verified{' '}
            <strong>Approved</strong> violations (click a row to inspect linked records)
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-[#F5F7FA] p-0.5">
            <button
              type="button"
              onClick={() => onModeChange?.('vehicles')}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                mode === 'vehicles'
                  ? 'bg-[#101B2D] text-white'
                  : 'text-slate-600 hover:text-[#101B2D]'
              }`}
            >
              Repeat Vehicles
            </button>
            <button
              type="button"
              onClick={() => onModeChange?.('owners')}
              className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                mode === 'owners'
                  ? 'bg-[#101B2D] text-white'
                  : 'text-slate-600 hover:text-[#101B2D]'
              }`}
            >
              Repeat Owners
            </button>
          </div>

          <select
            aria-label="Minimum approved violation count"
            value={minViolations}
            onChange={(e) => onMinViolationsChange?.(Number(e.target.value))}
            className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
          >
            <option value={2}>2+ Approved Violations</option>
            <option value={3}>3+ Approved Violations</option>
            <option value={4}>4+ Approved Violations</option>
          </select>
        </div>
      </div>

      <Alert variant="info" title="Classification Methodology">
        Repeat-offender classification counts <strong>only Approved</strong>{' '}
        violations meeting the selected threshold ({minViolations}+) within the active
        filter window. Pending Review, Assigned, Under Review, and Rejected cases are
        strictly excluded.
      </Alert>

      {records.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
          <ShieldAlert className="mx-auto mb-2 h-6 w-6 text-slate-400" aria-hidden="true" />
          No {mode === 'owners' ? 'owners' : 'vehicles'} meet the {minViolations}+
          approved violation threshold for the active filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="px-4 py-2.5">Vehicle Registration</th>
                <th className="px-4 py-2.5">Owner Name</th>
                <th className="px-4 py-2.5">Approved Violations</th>
                <th className="px-4 py-2.5">Total Fine Amount</th>
                <th className="px-4 py-2.5">Most Frequent Category</th>
                <th className="px-4 py-2.5">Most Recent Date</th>
                <th className="px-4 py-2.5">Payment Status Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {records.map((item) => (
                <tr
                  key={item.key}
                  onClick={() => onSelectOffender?.(item)}
                  className="hover:bg-slate-50 cursor-pointer"
                >
                  <td className="px-4 py-3 font-mono font-semibold text-[#101B2D]">
                    {item.registrationNumber}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {item.ownerName}
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-[#101B2D]">
                    {item.approvedViolationsCount}
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#101B2D]">
                    {formatInr(item.totalFineAmount)}
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {item.mostFrequentCategory}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600">
                    {item.mostRecentViolationDate || '—'}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.paymentStatusSummary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
