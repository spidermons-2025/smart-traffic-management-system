import { CheckCircle2, Download, Printer, ShieldCheck } from 'lucide-react'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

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
    <Modal
      open={Boolean(receipt)}
      onClose={onClose}
      icon={ShieldCheck}
      maxWidthClass="max-w-xl"
      cardClassName="printable-document relative"
      titleId="demo-receipt-title"
      subtitle={`${receipt.projectBrand || 'SmartTraffic'} • ${receipt.receiptNumber}`}
      title="Digital Payment Receipt (Demonstration)"
      bodyClassName="relative"
    >
      <div className="relative">
        {/* Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.045] select-none"
        >
          <p className="rotate-[-28deg] text-5xl font-black tracking-[0.22em] text-[#101B2D] whitespace-nowrap">
            DEMO RECEIPT
          </p>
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
    </Modal>
  )
}
