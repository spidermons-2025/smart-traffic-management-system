import { useState } from 'react'
import { UserCheck, X } from 'lucide-react'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'

/**
 * Confirmation modal for Admin assigning or reassigning a violation to an Active Officer.
 */
export function AssignOfficerModal({
  violation,
  officers = [],
  isSubmitting = false,
  onClose,
  onConfirm,
}) {
  const activeOfficers = officers.filter(
    (o) =>
      o.status === 'Active' &&
      (!violation?.createdByOfficerId || o.id !== violation.createdByOfficerId)
  )

  const [selectedOfficerId, setSelectedOfficerId] = useState(
    () =>
      (violation?.assignedOfficerId &&
      activeOfficers.some((o) => o.id === violation.assignedOfficerId)
        ? violation.assignedOfficerId
        : activeOfficers[0]?.id) || ''
  )

  if (!violation) return null

  const isReassign = Boolean(violation.assignedOfficerId)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-officer-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <UserCheck className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
            <div>
              <p className="font-mono text-[11px] text-[#F5A623]">
                {violation.violationId}
              </p>
              <h2 id="assign-officer-title" className="text-base font-semibold">
                {isReassign ? 'Reassign Violation Case' : 'Assign Violation to Officer'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close assignment modal"
            className="rounded p-1 text-slate-300 hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3.5 text-xs space-y-1">
            <p>
              <strong>Vehicle:</strong> {violation.registrationNumber}
            </p>
            <p>
              <strong>Category:</strong> {violation.violationType}
            </p>
            <p>
              <strong>Current Officer:</strong> {violation.assignedOfficerName}
            </p>
          </div>

          {violation.createdByOfficerId && (
            <Alert variant="info" title="Conflict-of-Interest Guard">
              The submitting officer ({violation.createdByOfficerName}) is automatically
              excluded from assignment so an independent officer reviews this report.
            </Alert>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="assign-officer-select"
              className="block text-sm font-medium text-slate-800"
            >
              Select Authorized Active Officer
            </label>
            <select
              id="assign-officer-select"
              value={selectedOfficerId}
              onChange={(e) => setSelectedOfficerId(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none"
            >
              {activeOfficers.map((officer) => (
                <option key={officer.id} value={officer.id}>
                  {officer.name} ({officer.id}) — {officer.assignedZone}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!selectedOfficerId || isSubmitting}
              onClick={() =>
                onConfirm(violation.violationId, selectedOfficerId, isReassign)
              }
            >
              {isSubmitting
                ? 'Saving...'
                : isReassign
                  ? 'Confirm Reassignment'
                  : 'Confirm Assignment'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
