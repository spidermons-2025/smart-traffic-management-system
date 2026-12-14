import { useState } from 'react'
import { UserCheck } from 'lucide-react'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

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
    <Modal
      open={Boolean(violation)}
      onClose={onClose}
      icon={UserCheck}
      maxWidthClass="max-w-md"
      titleId="assign-officer-title"
      subtitle={violation.violationId}
      title={isReassign ? 'Reassign Violation Case' : 'Assign Violation to Officer'}
      bodyClassName="p-5 space-y-4"
    >
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5 text-xs space-y-1">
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
    </Modal>
  )
}
