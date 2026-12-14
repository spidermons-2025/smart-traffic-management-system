import { Download, Eye } from 'lucide-react'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * Interactive Drill-Down modal launched when clicking KPI cards, trend buckets,
 * categories, hotspots, repeat offenders, paid challans, or collection bars.
 */
export function AnalyticsDrillDownModal({
  drillDown,
  onClose,
  onInspectViolation,
  onInspectChallan,
  onExportCsv,
}) {
  if (!drillDown) return null

  const { title, subtitle, kind, records = [] } = drillDown

  return (
    <Modal
      open={Boolean(drillDown)}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      titleId="analytics-drilldown-title"
      subtitle="ANALYTICS DRILL-DOWN • DEMONSTRATION RECORDS"
      title={subtitle ? `${title} — ${subtitle}` : title}
      bodyClassName="p-6 space-y-4"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#64748B]">
            Showing <strong className="text-[#101B2D]">{records.length}</strong> filtered
            demonstration records
          </span>
          <div className="flex items-center gap-2">
            {onExportCsv && records.length > 0 && (
              <Button variant="secondary" size="sm" onClick={() => onExportCsv(drillDown)}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export Slice CSV
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      }
    >
          {records.length === 0 ? (
            <div className="rounded-md border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
              No matching records found for this drill-down selection.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              {kind === 'violations' && (
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Violation ID</th>
                      <th className="px-3.5 py-2.5">Vehicle</th>
                      <th className="px-3.5 py-2.5">Category</th>
                      <th className="px-3.5 py-2.5">Location</th>
                      <th className="px-3.5 py-2.5">Date &amp; Time</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {records.map((v) => (
                      <tr key={v.violationId || v.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[#101B2D]">
                          {v.violationId || v.id}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono">
                          {v.registrationNumber}
                        </td>
                        <td className="px-3.5 py-2.5">{v.violationType}</td>
                        <td className="px-3.5 py-2.5 text-slate-600">{v.location}</td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-600">
                          {v.dateTime}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge status={v.reviewStatus} />
                        </td>
                        <td className="px-3.5 py-2.5">
                          {onInspectViolation && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onInspectViolation(v)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {kind === 'challans' && (
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Challan Number</th>
                      <th className="px-3.5 py-2.5">Vehicle</th>
                      <th className="px-3.5 py-2.5">Category</th>
                      <th className="px-3.5 py-2.5">Issued At</th>
                      <th className="px-3.5 py-2.5">Fine</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {records.map((c) => (
                      <tr key={c.challanId || c.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[#101B2D]">
                          {c.challanNumber || c.id}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono">
                          {c.registrationNumber}
                        </td>
                        <td className="px-3.5 py-2.5">{c.violationType}</td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-600">
                          {c.issuedAt}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold">
                          {formatInr(c.fineAmount ?? c.amount)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge status={c.status} />
                        </td>
                        <td className="px-3.5 py-2.5">
                          {onInspectChallan && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => onInspectChallan(c)}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {kind === 'payments' && (
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Transaction ID</th>
                      <th className="px-3.5 py-2.5">Challan Number</th>
                      <th className="px-3.5 py-2.5">Vehicle</th>
                      <th className="px-3.5 py-2.5">Method</th>
                      <th className="px-3.5 py-2.5">Date</th>
                      <th className="px-3.5 py-2.5">Amount</th>
                      <th className="px-3.5 py-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {records.map((p) => (
                      <tr key={p.paymentId || p.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-[#101B2D]">
                          {p.transactionId}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono">
                          {p.challanNumber}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono">
                          {p.registrationNumber}
                        </td>
                        <td className="px-3.5 py-2.5">{p.paymentMethod}</td>
                        <td className="px-3.5 py-2.5 font-mono text-slate-600">
                          {p.completedAt || p.initiatedAt}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold">
                          {formatInr(p.amount)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <StatusBadge status={p.paymentStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
    </Modal>
  )
}
