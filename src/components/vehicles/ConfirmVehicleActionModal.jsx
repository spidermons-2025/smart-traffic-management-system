import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

/**
 * Confirmation dialog for sensitive vehicle actions:
 * - Admin Approve, Reject (with mandatory reason), Suspend, Reactivate
 * - Citizen Withdraw pending registration
 */
export function ConfirmVehicleActionModal({
  actionState,
  isSubmitting = false,
  onClose,
  onConfirm,
}) {
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')

  if (!actionState) return null

  const { type, vehicle } = actionState
  const isReject = type === 'reject'

  const configMap = {
    approve: {
      title: 'Approve Vehicle Registration',
      description: `Confirm verification for ${vehicle.registrationNumber} (${vehicle.manufacturer} ${vehicle.model}) belonging to ${vehicle.ownerName}. Status will become Verified.`,
      confirmLabel: 'Confirm & Verify Vehicle',
      variant: 'primary',
      icon: CheckCircle2,
      iconClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    reject: {
      title: 'Reject Vehicle Registration',
      description: `Provide a clear rejection reason for ${vehicle.registrationNumber}. This reason will be visible to the citizen owner.`,
      confirmLabel: 'Reject Registration',
      variant: 'secondary',
      icon: AlertTriangle,
      iconClass: 'text-red-700 bg-red-50 border-red-200',
    },
    suspend: {
      title: 'Suspend Vehicle Registration',
      description: `Suspending ${vehicle.registrationNumber} marks the vehicle as Suspended in the registry. Existing historical violations and challans remain intact.`,
      confirmLabel: 'Suspend Vehicle',
      variant: 'secondary',
      icon: AlertTriangle,
      iconClass: 'text-amber-700 bg-[#FEF3D9] border-[#F5A623]/40',
    },
    reactivate: {
      title: 'Reactivate Suspended Vehicle',
      description: `Restore ${vehicle.registrationNumber} back to Verified status in the vehicle registry?`,
      confirmLabel: 'Reactivate Vehicle',
      variant: 'primary',
      icon: CheckCircle2,
      iconClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    withdraw: {
      title: 'Withdraw Pending Registration',
      description: `Withdraw your pending registration request for ${vehicle.registrationNumber}? You can submit a new registration later if needed.`,
      confirmLabel: 'Withdraw Request',
      variant: 'secondary',
      icon: AlertTriangle,
      iconClass: 'text-red-700 bg-red-50 border-red-200',
    },
  }

  const cfg = configMap[type] || configMap.approve
  const Icon = cfg.icon

  const handleConfirmClick = () => {
    if (isReject) {
      const clean = reason.trim()
      if (clean.length < 5) {
        setReasonError(
          'Please enter a rejection reason of at least 5 characters.'
        )
        return
      }
      onConfirm(clean)
      return
    }
    onConfirm()
  }

  return (
    <Modal
      open={Boolean(actionState)}
      onClose={onClose}
      icon={Icon}
      maxWidthClass="max-w-md"
      titleId="confirm-vehicle-action-title"
      subtitle={`VEHICLE ${vehicle.registrationNumber}`}
      title={cfg.title}
      bodyClassName="p-6 space-y-4"
    >
          <p className="text-sm leading-relaxed text-slate-600">
            {cfg.description}
          </p>

          {isReject && (
            <div className="space-y-1.5">
              <label
                htmlFor="vehicle-rejection-reason"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Rejection Reason <span className="text-red-600">*</span>
              </label>
              <textarea
                id="vehicle-rejection-reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value)
                  if (reasonError) setReasonError('')
                }}
                placeholder="Explain why this vehicle registration is being rejected..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
              />
              {reasonError && (
                <p className="text-xs font-medium text-red-600">{reasonError}</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={cfg.variant}
              size="sm"
              disabled={isSubmitting}
              onClick={handleConfirmClick}
              className={
                isReject || type === 'withdraw'
                  ? 'border-red-300 text-red-700 hover:bg-red-50'
                  : ''
              }
            >
              {isSubmitting ? 'Processing...' : cfg.confirmLabel}
            </Button>
          </div>
    </Modal>
  )
}
