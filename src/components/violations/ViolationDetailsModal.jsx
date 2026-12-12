import { useState } from 'react'
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  FileText,
  ShieldAlert,
  User,
  X,
  XCircle,
} from 'lucide-react'
import { evidenceStorageService } from '../../services/evidenceStorageService'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

/**
 * Reusable Violation Details & Review Timeline Modal.
 * Adapts visibility by viewerRole ('admin' | 'officer' | 'citizen') so internal-only
 * review notes and timeline entries are never exposed to Citizens.
 */
export function ViolationDetailsModal({
  violation,
  viewerRole = 'citizen',
  currentOfficerId = null,
  isSubmitting = false,
  onClose,
  onMarkUnderReview,
  onApprove,
  onReject,
}) {
  const [internalNotes, setInternalNotes] = useState(violation?.reviewNotes || '')
  const [citizenNotes, setCitizenNotes] = useState(violation?.citizenNotes || '')
  const [rejectionReason, setRejectionReason] = useState('')
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [rejectError, setRejectError] = useState('')

  if (!violation) return null

  const isCitizen = viewerRole === 'citizen'
  const isOfficer = viewerRole === 'officer'
  const isFinalized = ['Approved', 'Rejected', 'Challan Issued'].includes(
    violation.reviewStatus
  )
  const isAssignedToCurrentOfficer =
    isOfficer && currentOfficerId && violation.assignedOfficerId === currentOfficerId
  const isSelfSubmitted =
    isOfficer &&
    currentOfficerId &&
    violation.createdByOfficerId &&
    violation.createdByOfficerId === currentOfficerId

  const canOfficerAct =
    isOfficer && !isFinalized && isAssignedToCurrentOfficer && !isSelfSubmitted

  const evidenceUrl = evidenceStorageService.resolveEvidencePreview(violation)
  const timelineEntries = (violation.reviewHistory || []).filter((item) =>
    isCitizen ? !item.isInternal : true
  )

  const handleRejectClick = () => {
    if (!showRejectBox) {
      setShowRejectBox(true)
      return
    }
    const clean = rejectionReason.trim()
    if (clean.length < 5) {
      setRejectError('Provide a mandatory rejection reason (at least 5 characters).')
      return
    }
    setRejectError('')
    onReject?.(violation.violationId, {
      rejectionReason: clean,
      reviewNotes: internalNotes || clean,
      citizenNotes: citizenNotes || clean,
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="violation-details-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
            <div>
              <p className="font-mono text-xs text-[#F5A623]">
                {violation.violationId} • {violation.detectionSource || 'Sample Seed'}
              </p>
              <h2 id="violation-details-modal-title" className="text-base font-semibold">
                {violation.violationType} — {violation.registrationNumber}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close violation details"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Status & Fine Snapshot */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-[#F5F7FA] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={violation.reviewStatus} />
              <Badge variant="neutral">
                Fine Snapshot: ₹{violation.fineAmountSnapshot ?? violation.fineAmount}
              </Badge>
              {violation.detectionSource !== 'Manual Report' &&
                violation.detectionConfidence != null && (
                  <Badge variant="amber">
                    Sample Confidence: {violation.detectionConfidence}%
                  </Badge>
                )}
            </div>
            <span className="text-xs font-mono text-slate-500">
              {violation.dateTime}
            </span>
          </div>

          {violation.reviewStatus === 'Rejected' && violation.rejectionReason && (
            <Alert variant="error" title="Rejection Reason">
              {violation.rejectionReason}
            </Alert>
          )}

          {/* Evidence Preview */}
          {evidenceUrl && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold uppercase tracking-wider text-slate-600">
                  Evidence Preview ({violation.evidenceType || 'Camera Frame'})
                </span>
                {violation.evidenceFileName && (
                  <span className="font-mono">{violation.evidenceFileName}</span>
                )}
              </div>
              <div className="overflow-hidden rounded-md border border-slate-200 bg-slate-900">
                <img
                  src={evidenceUrl}
                  alt={`Evidence for ${violation.violationId}`}
                  className="w-full h-auto block max-h-72 object-contain mx-auto"
                />
              </div>
            </div>
          )}

          {/* Core Violation Metadata */}
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">Location</dt>
              <dd className="mt-0.5 text-sm font-medium text-[#101B2D]">
                {violation.location}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5">
              <dt className="text-[11px] font-medium text-slate-500">
                Violation Category
              </dt>
              <dd className="mt-0.5 text-sm font-medium text-[#101B2D]">
                {violation.violationType}
                {violation.violationTypeDetails?.legalReference && (
                  <span className="block text-[11px] text-slate-500">
                    {violation.violationTypeDetails.legalReference}
                  </span>
                )}
              </dd>
            </div>
            <div className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5 sm:col-span-2">
              <dt className="text-[11px] font-medium text-slate-500">Description</dt>
              <dd className="mt-0.5 text-sm text-slate-700">
                {violation.description || 'No description provided.'}
              </dd>
            </div>
          </dl>

          {/* Vehicle, Owner & Officer Summary */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3.5 space-y-1.5 text-xs">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-600">
                <Car className="h-3.5 w-3.5" aria-hidden="true" />
                Vehicle &amp; Owner
              </p>
              <p className="font-mono font-semibold text-[#101B2D]">
                {violation.registrationNumber}{' '}
                {violation.vehicleDetails
                  ? `(${violation.vehicleDetails.manufacturer} ${violation.vehicleDetails.model})`
                  : ''}
              </p>
              <p className="text-slate-600">
                Owner: <strong className="text-[#101B2D]">{violation.ownerName}</strong>
              </p>
              {!isCitizen && (violation.ownerPhone || violation.ownerEmail) && (
                <p className="text-slate-500">
                  {violation.ownerPhone || violation.ownerEmail}
                </p>
              )}
            </div>

            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-3.5 space-y-1.5 text-xs">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-600">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                Assignment &amp; Submission
              </p>
              <p className="text-slate-600">
                Reported By:{' '}
                <strong className="text-[#101B2D]">
                  {violation.createdByOfficerName}
                </strong>
              </p>
              <p className="text-slate-600">
                Assigned Officer:{' '}
                <strong className="text-[#101B2D]">
                  {violation.assignedOfficerName}
                </strong>
              </p>
              {violation.reviewedAt && (
                <p className="text-slate-500">
                  Reviewed At: <span className="font-mono">{violation.reviewedAt}</span>
                </p>
              )}
            </div>
          </div>

          {/* Linked Challan Info */}
          {violation.linkedChallan && (
            <div className="rounded-md border border-slate-200 bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                  <FileText className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                  Linked E-Challan Record
                </p>
                <StatusBadge status={violation.linkedChallan.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                <div>
                  <span className="text-slate-500">Challan Number:</span>
                  <p className="font-mono font-semibold text-[#101B2D]">
                    {violation.linkedChallan.challanNumber || violation.linkedChallan.id}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Amount:</span>
                  <p className="font-semibold text-[#101B2D]">
                    ₹{violation.linkedChallan.fineAmount ?? violation.linkedChallan.amount}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Issued:</span>
                  <p className="font-mono text-slate-700">
                    {violation.linkedChallan.issuedAt}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Due Date:</span>
                  <p className="font-mono text-slate-700">
                    {violation.linkedChallan.dueAt || violation.linkedChallan.dueDate}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Citizen-visible review note */}
          {isCitizen && violation.citizenNotes && (
            <div className="rounded-md border border-slate-200 bg-[#F5F7FA] px-4 py-3 text-xs">
              <p className="font-semibold text-[#101B2D]">Official Review Summary</p>
              <p className="mt-1 text-slate-700">{violation.citizenNotes}</p>
            </div>
          )}

          {/* Internal notes for Admin / Officer */}
          {!isCitizen && violation.reviewNotes && (
            <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <p className="font-semibold text-slate-700">Internal Officer Notes</p>
              <p className="mt-1 text-slate-600">{violation.reviewNotes}</p>
            </div>
          )}

          {/* Review Timeline */}
          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Review Timeline
            </p>
            {timelineEntries.length === 0 ? (
              <p className="text-xs text-slate-500">
                No public timeline updates logged yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {timelineEntries.map((entry, idx) => (
                  <li
                    key={`${entry.timestamp}-${idx}`}
                    className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#101B2D]">
                        {entry.action} — {entry.actorName}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {entry.timestamp}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="mt-1 text-slate-600">{entry.note}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Officer Review Controls */}
          {isOfficer && !isFinalized && (
            <div className="space-y-4 border-t border-slate-200 pt-4">
              {isSelfSubmitted ? (
                <Alert variant="warning" title="Self-Submitted Report Restriction">
                  You submitted this manual violation report ({violation.createdByOfficerId}
                  ). Another assigned officer must review and approve/reject it.
                </Alert>
              ) : !isAssignedToCurrentOfficer ? (
                <Alert variant="info" title="Assigned to Another Officer">
                  Only the assigned officer ({violation.assignedOfficerName}) may
                  review this case.
                </Alert>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="modal-internal-notes"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Internal Review Notes (Admin &amp; Officer Only)
                      </label>
                      <textarea
                        id="modal-internal-notes"
                        rows={2}
                        value={internalNotes}
                        onChange={(e) => setInternalNotes(e.target.value)}
                        placeholder="Internal verification notes..."
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="modal-citizen-notes"
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Official Citizen-Visible Notes
                      </label>
                      <textarea
                        id="modal-citizen-notes"
                        rows={2}
                        value={citizenNotes}
                        onChange={(e) => setCitizenNotes(e.target.value)}
                        placeholder="Summary visible to vehicle owner..."
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                      />
                    </div>
                  </div>

                  {showRejectBox && (
                    <div className="rounded-md border border-red-200 bg-red-50/70 p-3 space-y-2">
                      <label
                        htmlFor="modal-reject-reason"
                        className="flex items-center gap-1.5 text-xs font-semibold text-red-900"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Mandatory Rejection Reason *
                      </label>
                      <textarea
                        id="modal-reject-reason"
                        rows={2}
                        value={rejectionReason}
                        onChange={(e) => {
                          setRejectionReason(e.target.value)
                          if (rejectError) setRejectError('')
                        }}
                        placeholder="Explain clearly why this violation report is being rejected..."
                        className="w-full rounded-md border border-red-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-red-500 focus:outline-none"
                      />
                      {rejectError && (
                        <p className="text-xs font-medium text-red-700">{rejectError}</p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isSubmitting || !canOfficerAct}
                      onClick={() =>
                        onMarkUnderReview?.(violation.violationId, {
                          reviewNotes: internalNotes,
                          citizenNotes,
                        })
                      }
                    >
                      Save Note (Under Review)
                    </Button>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isSubmitting || !canOfficerAct}
                        onClick={handleRejectClick}
                        className="border-red-300 text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        {showRejectBox ? 'Confirm Rejection' : 'Reject Case'}
                      </Button>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isSubmitting || !canOfficerAct}
                        onClick={() =>
                          onApprove?.(violation.violationId, {
                            reviewNotes: internalNotes,
                            citizenNotes,
                          })
                        }
                      >
                        <CheckCircle2
                          className="h-4 w-4 text-[#F5A623]"
                          aria-hidden="true"
                        />
                        Approve &amp; Issue Notice
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="flex justify-end border-t border-slate-200 pt-3">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
