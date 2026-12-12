import { useState } from 'react'
import { AlertTriangle, X, XCircle } from 'lucide-react'
import { validateChallanCancellationReason } from '../../utils/validation'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

/**
 * Admin-only modal to cancel an unpaid E-Challan with a mandatory audit reason.
 */
export function CancelChallanModal({
  challan,
  isSubmitting = false,
  serverError = '',
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState('')

  if (!challan) return null

  const handleSubmit = (event) => {
    event.preventDefault()
    const validationError = validateChallanCancellationReason(reason)
    if (validationError) {
      setFieldError(validationError)
      return
    }
    setFieldError('')
    onConfirm(challan, reason.trim())
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-challan-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
          <div>
            <p className="font-mono text-xs text-[#F5A623]">
              ADMIN CHALLAN CANCELLATION
            </p>
            <h2 id="cancel-challan-title" className="text-base font-semibold">
              Cancel {challan.challanNumber}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cancellation modal"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <Alert variant="warning" title="Irreversible Administrative Action">
            Cancelling an unpaid E-Challan marks it <strong>Cancelled</strong>, prevents
            any future payment on this notice, and logs your reason in the activity audit
            trail. Paid challans cannot be cancelled.
          </Alert>

          {serverError && (
            <Alert variant="error" title="Cancellation Blocked">
              {serverError}
            </Alert>
          )}

          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3.5 text-xs space-y-1">
            <p>
              <strong>Challan Number:</strong>{' '}
              <span className="font-mono">{challan.challanNumber}</span>
            </p>
            <p>
              <strong>Vehicle:</strong>{' '}
              <span className="font-mono">{challan.registrationNumber}</span> ({challan.ownerName})
            </p>
            <p>
              <strong>Violation:</strong> {challan.violationType} •{' '}
              <strong>Fine:</strong> ₹{Number(challan.fineAmount || 0).toLocaleString('en-IN')}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cancel-challan-reason"
              className="flex items-center gap-1.5 text-sm font-medium text-slate-800"
            >
              <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
              Mandatory Cancellation Reason <span className="text-red-600">*</span>
            </label>
            <textarea
              id="cancel-challan-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value)
                if (fieldError) setFieldError('')
              }}
              placeholder="Provide the administrative justification for cancelling this unpaid challan..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none"
            />
            {fieldError && (
              <p className="text-xs font-medium text-red-600">{fieldError}</p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Keep Challan
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting}
              className="bg-red-700 hover:bg-red-800 text-white"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
