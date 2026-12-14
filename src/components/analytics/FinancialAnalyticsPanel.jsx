import { useState } from 'react'
import { Badge } from '../ui/Badge'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * E-Challan & Simulated Payment Analytics panel featuring:
 * A. Challans Issued vs Challans Paid
 * B. Monthly Fine Collection (Successful payments only)
 * C. Payment Success vs Failure Distribution
 * D. Pending vs Paid Amount (Cancelled excluded from outstanding/paid)
 * E. Violation Category-wise Fine Collection
 */
export function FinancialAnalyticsPanel({
  analytics,
  onSelectPaidChallans,
  onSelectMonthlyCollection,
  onSelectPaymentsByStatus,
  onSelectCategoryPayments,
}) {
  const [hoveredMonth, setHoveredMonth] = useState(null)

  const summary = analytics?.summary || {
    totalChallansIssued: 0,
    pendingPaymentChallans: 0,
    paidChallans: 0,
    cancelledChallans: 0,
    successfulTransactions: 0,
    failedTransactions: 0,
    totalFineAmount: 0,
    totalAmountCollected: 0,
    outstandingBalance: 0,
  }
  const monthly = analytics?.monthlySeries || []
  const maxChallanCount = Math.max(
    1,
    ...monthly.flatMap((m) => [m.challansIssued || 0, m.challansPaid || 0])
  )
  const maxCollected = Math.max(
    100,
    ...monthly.map((m) => m.collectedAmount || 0)
  )
  const txDist = analytics?.transactionDistribution || []
  const amountSplit = analytics?.amountSplit || []
  const catCollection = analytics?.categoryCollection || []
  const maxCatCollected = Math.max(
    100,
    ...catCollection.map((c) => c.collectedAmount || 0)
  )

  return (
    <div className="space-y-6">
      {/* Financial Summary Strip */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#101B2D]">
              E-Challan &amp; Simulated Payment Analytics
            </h3>
            <p className="text-xs text-slate-500">
              Demonstration financial breakdown. Only Successful simulated transactions
              contribute to collected amounts; Cancelled challans are excluded from
              outstanding balances.
            </p>
          </div>
          <Badge variant="amber">Simulated Financial Data Only</Badge>
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 text-xs">
          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3">
            <dt className="text-[11px] text-slate-500">Challans Issued</dt>
            <dd className="mt-1 text-base font-bold text-[#101B2D]">
              {summary.totalChallansIssued}
            </dd>
          </div>
          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3">
            <dt className="text-[11px] text-slate-500">Pending Payment</dt>
            <dd className="mt-1 text-base font-bold text-[#8F5A00]">
              {summary.pendingPaymentChallans}
            </dd>
          </div>
          <button
            type="button"
            onClick={() => onSelectPaidChallans?.()}
            className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3 text-left hover:border-emerald-400 cursor-pointer"
          >
            <dt className="text-[11px] text-slate-500">Paid Challans</dt>
            <dd className="mt-1 text-base font-bold text-emerald-700">
              {summary.paidChallans}
            </dd>
          </button>
          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3">
            <dt className="text-[11px] text-slate-500">Cancelled</dt>
            <dd className="mt-1 text-base font-bold text-slate-700">
              {summary.cancelledChallans}
            </dd>
          </div>
          <button
            type="button"
            onClick={() => onSelectPaymentsByStatus?.('Successful')}
            className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3 text-left hover:border-emerald-400 cursor-pointer"
          >
            <dt className="text-[11px] text-slate-500">Successful Tx</dt>
            <dd className="mt-1 text-base font-bold text-emerald-700">
              {summary.successfulTransactions}
            </dd>
          </button>
          <button
            type="button"
            onClick={() => onSelectPaymentsByStatus?.('Failed')}
            className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3 text-left hover:border-red-300 cursor-pointer"
          >
            <dt className="text-[11px] text-slate-500">Failed Tx</dt>
            <dd className="mt-1 text-base font-bold text-red-700">
              {summary.failedTransactions}
            </dd>
          </button>
          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3">
            <dt className="text-[11px] text-slate-500">Total Fine (Demo)</dt>
            <dd className="mt-1 text-base font-bold text-[#101B2D]">
              {formatInr(summary.totalFineAmount)}
            </dd>
          </div>
          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3">
            <dt className="text-[11px] text-emerald-800">Collected (Demo)</dt>
            <dd className="mt-1 text-base font-bold text-emerald-900">
              {formatInr(summary.totalAmountCollected)}
            </dd>
          </div>
          <div className="rounded-md border border-amber-200 bg-[#FEF3D9] p-3">
            <dt className="text-[11px] text-[#8F5A00]">Outstanding (Demo)</dt>
            <dd className="mt-1 text-base font-bold text-[#8F5A00]">
              {formatInr(summary.outstandingBalance)}
            </dd>
          </div>
        </dl>
      </div>

      {/* Charts A & B */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. Challans Issued vs Paid */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-[#101B2D]">
                A. Challans Issued vs. Challans Paid
              </h4>
              <p className="text-xs text-slate-500">
                Excludes Cancelled notices from issued counts
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#101B2D]" /> Issued
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" /> Paid
              </span>
            </div>
          </div>

          {monthly.length === 0 ? (
            <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
              No challan data in selected range.
            </div>
          ) : (
            <div className="flex items-end gap-3 border-t border-slate-100 pt-7 h-48">
              {monthly.map((m) => {
                const issuedH =
                  m.challansIssued > 0
                    ? Math.max(8, Math.round((m.challansIssued / maxChallanCount) * 100))
                    : 0
                const paidH =
                  m.challansPaid > 0
                    ? Math.max(8, Math.round((m.challansPaid / maxChallanCount) * 100))
                    : 0
                return (
                  <div
                    key={m.monthKey}
                    className="flex-1 h-full flex flex-col items-center justify-end gap-2"
                  >
                    <div className="flex h-32 w-full items-end justify-center gap-1.5">
                      <div
                        style={{ height: `${issuedH}%` }}
                        className="w-3.5 rounded-t bg-[#101B2D]"
                        title={`${m.label} Issued: ${m.challansIssued}`}
                      />
                      <div
                        style={{ height: `${paidH}%` }}
                        className="w-3.5 rounded-t bg-emerald-600"
                        title={`${m.label} Paid: ${m.challansPaid}`}
                      />
                    </div>
                    <div className="text-center">
                      <p className="font-mono text-[11px] font-semibold text-slate-700">
                        {m.label}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {m.challansIssued}/{m.challansPaid}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* B. Monthly Fine Collection */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-[#101B2D]">
                B. Monthly Fine Collection (Demo Only)
              </h4>
              <p className="text-xs text-slate-500">
                Sum of Successful demo payments (click a bar to inspect records)
              </p>
            </div>
            <Badge variant="neutral">Successful Tx Only</Badge>
          </div>

          {monthly.length === 0 ? (
            <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-8 text-center text-xs text-slate-500">
              No successful collections in selected range.
            </div>
          ) : (
            <div className="flex items-end gap-3 border-t border-slate-100 pt-7 h-48">
              {monthly.map((m) => {
                const h =
                  m.collectedAmount > 0
                    ? Math.max(8, Math.round((m.collectedAmount / maxCollected) * 100))
                    : 0
                const isHovered = hoveredMonth === m.monthKey
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onMouseEnter={() => setHoveredMonth(m.monthKey)}
                    onMouseLeave={() => setHoveredMonth(null)}
                    onClick={() => onSelectMonthlyCollection?.(m)}
                    className="relative flex-1 h-full flex flex-col items-center justify-end gap-2 rounded p-1 hover:bg-slate-50 cursor-pointer"
                  >
                    {isHovered && (
                      <div className="absolute -top-5 z-10 whitespace-nowrap rounded bg-[#101B2D] px-2 py-0.5 text-[10px] font-medium text-white">
                        {m.label}: {formatInr(m.collectedAmount)}
                      </div>
                    )}
                    <div className="flex h-32 w-full items-end justify-center">
                      <div
                        style={{ height: `${h}%` }}
                        className="w-6 rounded-t bg-[#F5A623]"
                      />
                    </div>
                    <div className="text-center">
                      <p className="font-mono text-[11px] font-semibold text-slate-700">
                        {m.label}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500">
                        {formatInr(m.collectedAmount)}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Charts C, D, and E */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* C. Payment Success vs Failure Distribution */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
          <div>
            <h4 className="text-sm font-semibold text-[#101B2D]">
              C. Payment Success vs. Failure
            </h4>
            <p className="text-xs text-slate-500">
              Historical transaction outcomes (click to filter)
            </p>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
            {txDist.map((item) =>
              item.percentage > 0 ? (
                <div
                  key={item.label}
                  style={{ width: `${item.percentage}%` }}
                  className={item.color}
                  title={`${item.label}: ${item.count}`}
                />
              ) : null
            )}
          </div>
          <div className="space-y-2">
            {txDist.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => onSelectPaymentsByStatus?.(item.label)}
                className="flex w-full items-center justify-between rounded border border-slate-200 bg-[#F5F7FA] px-3 py-2 text-xs hover:border-[#101B2D]/40 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                  {item.label}
                </span>
                <span className="font-mono font-semibold text-[#101B2D]">
                  {item.count} ({item.percentage}%)
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* D. Pending vs Paid Amount */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
          <div>
            <h4 className="text-sm font-semibold text-[#101B2D]">
              D. Pending vs. Paid Amount (Demo)
            </h4>
            <p className="text-xs text-slate-500">
              Cancelled challans excluded from both totals
            </p>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
            {amountSplit.map((item) =>
              item.percentage > 0 ? (
                <div
                  key={item.label}
                  style={{ width: `${item.percentage}%` }}
                  className={item.color}
                  title={`${item.label}: ${formatInr(item.amount)}`}
                />
              ) : null
            )}
          </div>
          <div className="space-y-2">
            {amountSplit.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between rounded border border-slate-200 bg-[#F5F7FA] px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2 font-medium text-slate-700">
                  <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                  {item.label}
                </span>
                <span className="font-mono font-semibold text-[#101B2D]">
                  {formatInr(item.amount)} ({item.percentage}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* E. Violation Category-wise Fine Collection */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-2xs">
          <div>
            <h4 className="text-sm font-semibold text-[#101B2D]">
              E. Category-wise Collection (Demo)
            </h4>
            <p className="text-xs text-slate-500">
              Successful payments grouped by violation category
            </p>
          </div>
          {catCollection.length === 0 ? (
            <div className="rounded border border-dashed border-slate-200 bg-[#F5F7FA] p-6 text-center text-xs text-slate-500">
              No successful collections match active filters.
            </div>
          ) : (
            <div className="space-y-2.5">
              {catCollection.map((item) => {
                const widthPct = Math.max(
                  8,
                  Math.round((item.collectedAmount / maxCatCollected) * 100)
                )
                return (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => onSelectCategoryPayments?.(item.category)}
                    className="w-full text-left space-y-1 rounded p-1.5 hover:bg-slate-50 cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {item.category}
                      </span>
                      <span className="font-mono font-semibold text-[#101B2D]">
                        {formatInr(item.collectedAmount)} ({item.transactionCount})
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-[#101B2D]"
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
