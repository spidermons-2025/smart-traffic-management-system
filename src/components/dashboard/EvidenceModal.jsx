import { useState } from 'react'
import { CheckCircle2, FileText, XCircle } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { StatusBadge } from './StatusBadge'

/**
 * Modal dialog for inspecting violation evidence, sample detection confidence,
 * review notes, and (when enabled for Officers) performing Approve/Reject actions.
 */
export function EvidenceModal({
  record,
  onClose,
  canReview = false,
  onReviewSubmit,
  isSubmitting = false,
}) {
  const [notes, setNotes] = useState(record?.reviewNotes || '')

  if (!record) return null

  return (
    <Modal
      open={Boolean(record)}
      onClose={onClose}
      icon={FileText}
      maxWidthClass="max-w-2xl"
      titleId="evidence-modal-title"
      subtitle={record.id || record.violationId}
      title="Violation Evidence Inspection"
      bodyClassName="p-6 space-y-5"
    >
          {record.evidenceImage && (
            <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-900">
              <img
                src={record.evidenceImage}
                alt={`Sample violation evidence for ${record.registrationNumber}`}
                className="w-full h-auto block"
              />
            </div>
          )}

          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Vehicle Registration
              </dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-[#101B2D]">
                {record.registrationNumber}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Violation Type</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#101B2D]">
                {record.violationType}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Location &amp; Time</dt>
              <dd className="mt-0.5 text-xs font-medium text-slate-700">
                {record.location} • {record.dateTime || record.issuedAt}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <dt className="text-[11px] font-medium text-slate-500">
                  Detection Confidence (Sample Data)
                </dt>
                <dd className="mt-0.5 text-sm font-semibold text-[#101B2D]">
                  {record.confidenceScore ? `${record.confidenceScore}%` : 'N/A'}
                </dd>
              </div>
              <StatusBadge status={record.reviewStatus || record.status} />
            </div>
          </dl>

          {canReview ? (
            <div className="space-y-3 border-t border-slate-200 pt-4">
              <label
                htmlFor="officer-review-notes"
                className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                Officer Review Notes
              </label>
              <textarea
                id="officer-review-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter verification notes, plate confirmation, or rejection rationale..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
              />
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-500">
                  Approval generates a Pending E-Challan record only (separate from payment).
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => onReviewSubmit?.(record.id, 'Rejected', notes)}
                    className="border-red-300 text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Reject Case
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => onReviewSubmit?.(record.id, 'Approved', notes)}
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                    Approve &amp; Issue Notice
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            record.reviewNotes && (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-4 py-3">
                <p className="text-xs font-semibold text-[#17243A]">Officer Notes</p>
                <p className="mt-1 text-sm text-[#64748B]">{record.reviewNotes}</p>
              </div>
            )
          )}
    </Modal>
  )
}
