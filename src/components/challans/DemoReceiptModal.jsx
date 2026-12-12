import { CheckCircle2, Download, Printer, ShieldCheck, X } from 'lucide-react'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Button } from '../ui/Button'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

/**
 * Digital Demonstration Payment Receipt modal with print / Save-as-PDF support.
 * Only rendered for Successful simulated payments.
 */
export function DemoReceiptModal({ receipt, onClose }) {
  if (!receipt) return null

  const handlePrint = () => {
    window.print()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-receipt-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
    >
      <div className="printable-document relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl">
        {/* Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.045] select-none"
        >
          <p className="rotate-[-28deg] text-5xl font-black tracking-[0.22em] text-[#101B2D] whitespace-nowrap">
            DEMO RECEIPT
          </p>
        </div>

        {/* Brand Header */}
        <div className="relative flex items-start justify-between gap-4 border-b border-slate-200 bg-[#101B2D] px-6 py-4 text-white">
          <div>
            <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#F5A623]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {receipt.projectBrand ||
                'Smart Traffic Violation & Road Safety Management System'}
            </p>
            <h2 id="demo-receipt-title" className="mt-1 text-base font-bold">
              Digital Payment Receipt (Demonstration)
            </h2>
            <p className="font-mono text-xs text-slate-300">
              {receipt.receiptNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt modal"
            className="no-print rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative p-6 space-y-5">
          {/* Mandatory Demo Disclaimer */}
          <div className="rounded-md border border-amber-300 bg-[#FEF3D9] px-4 py-3 text-center">
            <p className="text-xs font-bold tracking-wide text-[#8F5A00]">
              {receipt.disclaimer ||
                'DEMO RECEIPT — NOT VALID AS OFFICIAL GOVERNMENT PAYMENT PROOF'}
            </p>
            <p className="mt-0.5 text-[11px] text-[#8F5A00]/90">
              Simulated transaction record only — no real money was transferred.
            </p>
          </div>

          {/* Settlement Highlight */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-700" aria-hidden="true" />
              <div>
                <p className="text-xs font-medium text-emerald-800">
                  Amount Paid (Demo)
                </p>
                <p className="text-xl font-bold text-emerald-950">
                  {formatInr(receipt.amountPaid)}
                </p>
              </div>
            </div>
            <StatusBadge status={receipt.transactionStatus || 'Successful'} />
          </div>

          {/* Receipt Details */}
          <dl className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-white text-xs">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Receipt Number</dt>
              <dd className="font-mono font-semibold text-[#101B2D]">
                {receipt.receiptNumber}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Demo Transaction ID</dt>
              <dd className="font-mono font-semibold text-[#101B2D]">
                {receipt.transactionId}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Challan Number</dt>
              <dd className="font-mono font-semibold text-[#101B2D]">
                {receipt.challanNumber}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Vehicle Registration Number</dt>
              <dd className="font-mono font-semibold text-[#101B2D]">
                {receipt.registrationNumber}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Citizen / Owner</dt>
              <dd className="font-medium text-slate-800">{receipt.ownerName}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Violation Type</dt>
              <dd className="font-medium text-slate-800">{receipt.violationType}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Payment Method</dt>
              <dd className="font-medium text-slate-800">{receipt.paymentMethod}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Payment Date &amp; Time</dt>
              <dd className="font-mono text-slate-800">{receipt.paymentDate}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-slate-500">Transaction Status</dt>
              <dd>
                <StatusBadge status={receipt.transactionStatus || 'Successful'} />
              </dd>
            </div>
          </dl>

          {/* Footer Actions */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handlePrint}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Receipt
              </Button>
              <Button variant="secondary" size="sm" onClick={handlePrint}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Save as PDF
              </Button>
            </div>
            <Button variant="primary" size="sm" onClick={onClose}>
              Close Receipt
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
