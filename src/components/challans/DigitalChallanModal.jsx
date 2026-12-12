import {
  AlertTriangle,
  Calendar,
  Camera,
  Car,
  CreditCard,
  FileText,
  History,
  MapPin,
  Printer,
  Receipt,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * Professional Digital E-Challan document modal with an explicit DEMONSTRATION
 * watermark. Displays all statutory-style notice fields, linked violation evidence,
 * payment/cancellation details, and role-permitted actions.
 */
export function DigitalChallanModal({
  challan,
  viewerRole = 'citizen',
  onClose,
  onPayNow,
  onCancelChallan,
  onViewReceipt,
  onInspectViolation,
}) {
  if (!challan) return null

  const canPay = viewerRole === 'citizen' && challan.status === 'Pending Payment'
  const canCancel = viewerRole === 'admin' && challan.status === 'Pending Payment'
  const hasSuccessfulPayment =
    challan.status === 'Paid' && Boolean(challan.successfulPayment || challan.paymentId)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="digital-challan-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
    >
      <div className="printable-document relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
        {/* Subtle Demonstration Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.045] select-none"
        >
          <p className="rotate-[-28deg] text-5xl sm:text-6xl font-black tracking-[0.22em] text-[#101B2D] whitespace-nowrap">
            DEMONSTRATION
          </p>
        </div>

        {/* Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-slate-200 bg-[#101B2D] px-6 py-4 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-[#F5A623]/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#F5A623]">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                DIGITAL E-CHALLAN • DEMONSTRATION
              </span>
              <span className="font-mono text-xs text-slate-300">
                ID: {challan.challanId}
              </span>
            </div>
            <h2
              id="digital-challan-title"
              className="mt-1 font-mono text-lg font-bold tracking-tight text-white"
            >
              {challan.challanNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close E-Challan modal"
            className="no-print rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative p-6 space-y-5">
          {/* Mandatory Academic Demonstration Banner */}
          <Alert variant="warning" title="DEMONSTRATION NOTICE — NOT AN OFFICIAL GOVERNMENT CHALLAN">
            This digital E-Challan document is generated from local mock datasets for
            academic demonstration in the Smart Traffic Violation &amp; Road Safety
            Management System. It carries no legal or financial authority.
          </Alert>

          {/* Status & Monetary Summary Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-[#F5F7FA] p-4 sm:grid-cols-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Challan Status
              </p>
              <div className="mt-1.5">
                <StatusBadge status={challan.status} />
              </div>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Payment Status
              </p>
              <div className="mt-1.5">
                <StatusBadge status={challan.paymentStatus || 'Unpaid'} />
              </div>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Snapshot Fine Amount
              </p>
              <p className="mt-1 text-lg font-bold text-[#101B2D]">
                {formatInr(challan.fineAmount)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Issue &amp; Due Date
              </p>
              <p className="mt-1 font-mono text-xs font-medium text-slate-800">
                Issued: {challan.issuedAt}
              </p>
              {challan.dueAt && (
                <p className="font-mono text-xs text-slate-500">
                  Due: {challan.dueAt}
                </p>
              )}
            </div>
          </div>

          {/* Vehicle, Owner & Violation Details */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                <Car className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                Vehicle &amp; Owner Details
              </h3>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Vehicle Registration</dt>
                  <dd className="font-mono font-semibold text-[#101B2D]">
                    {challan.registrationNumber}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Registered Owner</dt>
                  <dd className="font-medium text-slate-800 flex items-center gap-1">
                    <User className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    {challan.ownerName}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Linked Violation ID</dt>
                  <dd className="font-mono font-semibold text-[#101B2D]">
                    {challan.violationId}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Issuing Officer</dt>
                  <dd className="font-medium text-slate-800">
                    {challan.officerName}{' '}
                    <span className="font-mono text-[11px] text-slate-500">
                      ({challan.createdBy})
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-md border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="flex items-center gap-1.5 border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                <FileText className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                Violation Citation
              </h3>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-slate-500">Violation Category</dt>
                  <dd className="mt-0.5 font-semibold text-[#101B2D]">
                    {challan.violationType}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    Violation Location
                  </dt>
                  <dd className="mt-0.5 text-slate-800">{challan.location}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    Violation Date &amp; Time
                  </dt>
                  <dd className="mt-0.5 font-mono text-slate-800">
                    {challan.violationDateTime || challan.issuedAt}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Description</dt>
                  <dd className="mt-0.5 leading-relaxed text-slate-700">
                    {challan.violationDescription || 'Verified traffic violation record.'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Evidence Image */}
          {challan.evidenceImage && (
            <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                  <Camera className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                  Linked Violation Evidence (Sample)
                </h3>
                {challan.violationCameraCode && (
                  <span className="font-mono text-[11px] text-slate-500">
                    {challan.violationCameraCode}
                  </span>
                )}
              </div>
              <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-900">
                <img
                  src={challan.evidenceImage}
                  alt={`Evidence snapshot for ${challan.challanNumber}`}
                  className="w-full max-h-64 object-contain mx-auto block"
                />
              </div>
            </div>
          )}

          {/* Cancellation Notice (if Cancelled) */}
          {challan.status === 'Cancelled' && (
            <div className="rounded-md border border-red-200 bg-red-50 p-4 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-900">
                <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />
                Administrative Cancellation Record
              </p>
              <p className="text-xs text-red-800">
                <strong>Reason:</strong> {challan.cancellationReason}
              </p>
              <p className="font-mono text-[11px] text-red-700">
                Cancelled At: {challan.cancelledAt}
                {challan.cancelledByName ? ` • By: ${challan.cancelledByName}` : ''}
              </p>
            </div>
          )}

          {/* Successful Payment Summary (if Paid) */}
          {hasSuccessfulPayment && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-emerald-900">
                  Settled via Simulated Demo Payment ({challan.paymentMethod || 'Demo'})
                </p>
                <p className="font-mono text-[11px] text-emerald-800">
                  Transaction: {challan.transactionId} • Receipt: {challan.receiptNumber} •
                  Paid At: {challan.paidAt}
                </p>
              </div>
              {onViewReceipt && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onViewReceipt(challan)}
                  className="no-print border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100"
                >
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                  View Demo Receipt
                </Button>
              )}
            </div>
          )}

          {/* Challan Audit History */}
          {Array.isArray(challan.history) && challan.history.length > 0 && (
            <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                <History className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                Challan Lifecycle History
              </h3>
              <ul className="space-y-2 divide-y divide-slate-100">
                {challan.history.map((entry, idx) => (
                  <li key={`${entry.timestamp}-${idx}`} className="pt-2 first:pt-0 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#101B2D]">
                        {entry.action} — {entry.actorName} ({entry.actorRole})
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {entry.timestamp}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="mt-0.5 text-slate-600">{entry.note}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Footer Actions */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Notice
              </Button>
              {onInspectViolation && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onInspectViolation(challan.violationId)}
                >
                  View Linked Violation
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canCancel && onCancelChallan && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onCancelChallan(challan)}
                  className="border-red-200 text-red-700 hover:bg-red-50"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel Unpaid Challan
                </Button>
              )}
              {canPay && onPayNow && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => onPayNow(challan)}
                >
                  <CreditCard className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                  Pay Now (Demo)
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
