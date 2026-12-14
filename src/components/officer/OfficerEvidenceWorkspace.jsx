import { useState } from 'react'
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Lock,
  MessageSquare,
  ShieldAlert,
  User,
  XCircle,
} from 'lucide-react'
import { evidenceStorageService } from '../../services/evidenceStorageService'
import { formatInr } from '../../utils/formatters'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { ErrorState } from '../ui/ErrorState'

/**
 * Dedicated Split-Pane Officer Evidence Review Workspace (Phase E5).
 * Left column: queue selector & compact case metadata.
 * Right primary content area: evidence preview, vehicle info, review status,
 * separate Internal Officer Notes vs Citizen-Visible Notes, and Approve/Reject/Review controls.
 */
export function OfficerEvidenceWorkspace({
  violations = [],
  officerId = null,
  loading = false,
  error = '',
  onRetry,
  isMutating = false,
  onMarkUnderReview,
  onApprove,
  onReject,
  onInspectFullModal,
  emptyTitle = 'No pending cases in queue',
  emptyDescription = 'Assigned violations awaiting officer verification appear here.',
}) {
  const [selectedId, setSelectedId] = useState(null)
  const [internalNotesMap, setInternalNotesMap] = useState({})
  const [citizenNotesMap, setCitizenNotesMap] = useState({})
  const [rejectionReasonsMap, setRejectionReasonsMap] = useState({})
  const [rejectExpandedFor, setRejectExpandedFor] = useState(null)
  const [rejectError, setRejectError] = useState('')

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-4 space-y-3">
          {[1, 2, 3].map((k) => (
            <div key={k} className="h-24 animate-pulse rounded-xl bg-white border border-[#E2E8F0]" />
          ))}
        </div>
        <div className="lg:col-span-8 h-96 animate-pulse rounded-xl bg-white border border-[#E2E8F0]" />
      </div>
    )
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} />
  }

  if (!violations.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  const activeViolation =
    violations.find((v) => (v.violationId || v.id) === selectedId) || violations[0]
  const activeId = activeViolation.violationId || activeViolation.id

  const isActionable = ['Pending Review', 'Assigned', 'Under Review'].includes(
    activeViolation.reviewStatus
  )
  const isSelfSubmitted =
    Boolean(activeViolation.createdByOfficerId) &&
    Boolean(officerId) &&
    activeViolation.createdByOfficerId === officerId
  const isAssignedToOfficer =
    Boolean(officerId) && activeViolation.assignedOfficerId === officerId
  const canFinalize = isActionable && isAssignedToOfficer && !isSelfSubmitted

  const internalNoteValue =
    internalNotesMap[activeId] !== undefined
      ? internalNotesMap[activeId]
      : activeViolation.reviewNotes || ''
  const citizenNoteValue =
    citizenNotesMap[activeId] !== undefined
      ? citizenNotesMap[activeId]
      : activeViolation.citizenNotes || ''
  const rejectionReasonValue = rejectionReasonsMap[activeId] || ''
  const showRejectBox = rejectExpandedFor === activeId

  const evidenceSrc = evidenceStorageService.resolveEvidencePreview(activeViolation)

  const handleSaveUnderReview = () => {
    setRejectError('')
    onMarkUnderReview?.(activeId, {
      reviewNotes: internalNoteValue,
      citizenNotes: citizenNoteValue,
    })
  }

  const handleApproveClick = () => {
    setRejectError('')
    setRejectExpandedFor(null)
    onApprove?.(activeId, {
      reviewNotes: internalNoteValue,
      citizenNotes: citizenNoteValue,
    })
  }

  const handleRejectSubmit = () => {
    const clean = rejectionReasonValue.trim()
    if (clean.length < 5) {
      setRejectError('Please provide a mandatory rejection reason (at least 5 characters).')
      return
    }
    setRejectError('')
    setRejectExpandedFor(null)
    onReject?.(activeId, {
      rejectionReason: clean,
      reviewNotes: internalNoteValue || clean,
      citizenNotes: citizenNoteValue || clean,
    })
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left Queue Pane: Case Selector & Compact Details */}
      <div className="lg:col-span-4 space-y-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3.5 max-h-[780px] overflow-y-auto">
        <div className="flex items-center justify-between px-1 pb-2 border-b border-[#E2E8F0]">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Queue Cases ({violations.length})
          </span>
          <span className="font-mono text-[11px] text-[#64748B]">Select to inspect</span>
        </div>

        <div className="space-y-2">
          {violations.map((item) => {
            const itemId = item.violationId || item.id
            const selected = itemId === activeId
            return (
              <button
                key={itemId}
                type="button"
                onClick={() => {
                  setSelectedId(itemId)
                  setRejectError('')
                }}
                className={`w-full rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                  selected
                    ? 'border-[#101B2D] bg-[#F5F7FA] ring-1 ring-[#101B2D]/20'
                    : 'border-[#E2E8F0] bg-white hover:bg-[#F5F7FA]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#101B2D]">
                    {itemId}
                  </span>
                  <StatusBadge status={item.reviewStatus} />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#17243A] truncate">
                  {item.violationType}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span className="font-mono font-medium text-[#101B2D]">
                    {item.registrationNumber}
                  </span>
                  <span>{item.dateTime || item.violationDate}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#64748B] truncate">{item.location}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Right Primary Review Workspace */}
      <div className="lg:col-span-8 rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        {/* Top Metadata Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] bg-[#101B2D] px-6 py-4 text-white">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#F5A623]">
                {activeId}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="font-mono text-xs text-slate-200">
                {activeViolation.registrationNumber}
              </span>
              {activeViolation.detectionSource && (
                <Badge variant="darkAmber">{activeViolation.detectionSource}</Badge>
              )}
            </div>
            <h2 className="text-lg font-semibold">{activeViolation.violationType}</h2>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge status={activeViolation.reviewStatus} />
            {onInspectFullModal && (
              <Button
                type="button"
                variant="outlineLight"
                size="sm"
                onClick={() => onInspectFullModal(activeViolation)}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Full Audit Log
              </Button>
            )}
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Primary Evidence Frame */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#0B1423] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] font-mono text-slate-300">
              <span>EVIDENCE REFERENCE — {activeViolation.evidenceType || 'Manual Report'}</span>
              <span className="text-[#F5A623]">
                {activeViolation.cameraCode || activeViolation.detectionSource || 'METADATA RECORD'}
              </span>
            </div>
            {evidenceSrc ? (
              <div className="flex items-center justify-center bg-[#0B1423] p-3">
                <img
                  src={evidenceSrc}
                  alt={`Violation evidence for ${activeViolation.registrationNumber}`}
                  className="max-h-72 w-auto rounded border border-white/10 object-contain"
                />
              </div>
            ) : (
              <div className="px-5 py-8 text-center text-xs text-slate-300 space-y-1.5">
                <p className="font-semibold text-white">
                  No Attached Image Preview Available
                </p>
                <p className="text-slate-400 max-w-md mx-auto leading-relaxed">
                  Permanent Cloud Storage uploads are disabled on the Firebase Spark plan.
                  Inspect the officer description, location, and vehicle record below to review this case.
                </p>
                {activeViolation.evidenceFileName && (
                  <p className="font-mono text-[11px] text-[#F5A623] pt-1">
                    Reference: {activeViolation.evidenceFileName}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Vehicle & Case Summary Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <Car className="h-3.5 w-3.5 text-[#101B2D]" aria-hidden="true" />
                Vehicle Info
              </p>
              <p className="font-mono text-sm font-bold text-[#101B2D]">
                {activeViolation.registrationNumber}
              </p>
              <p className="text-xs text-[#64748B]">
                {activeViolation.vehicleDetails
                  ? `${activeViolation.vehicleDetails.manufacturer} ${activeViolation.vehicleDetails.model} • ${activeViolation.vehicleDetails.vehicleType}`
                  : 'Registered vehicle record'}
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <User className="h-3.5 w-3.5 text-[#101B2D]" aria-hidden="true" />
                Incident &amp; Owner
              </p>
              <p className="text-sm font-semibold text-[#101B2D]">
                {activeViolation.ownerName || 'Vehicle Owner'}
              </p>
              <p className="text-xs text-[#64748B] truncate">
                {activeViolation.location} • {activeViolation.dateTime}
              </p>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-3.5 space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <FileText className="h-3.5 w-3.5 text-[#101B2D]" aria-hidden="true" />
                Fee Snapshot
              </p>
              <p className="font-mono text-base font-bold text-[#101B2D]">
                {formatInr(activeViolation.fineAmountSnapshot ?? activeViolation.fineAmount)}
              </p>
              <p className="text-xs text-[#64748B]">
                Reported by {activeViolation.createdByOfficerName || 'System'}
              </p>
            </div>
          </div>

          {activeViolation.description && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA]/60 px-4 py-3 text-xs leading-relaxed text-[#17243A]">
              <span className="font-semibold text-[#101B2D]">Incident Description: </span>
              {activeViolation.description}
            </div>
          )}

          {/* Self-submission guard notice */}
          {isSelfSubmitted && isActionable && (
            <Alert variant="warning" title="Conflict of Interest Guard Active">
              You submitted this manual report ({activeId}). An independent Traffic Officer
              assigned by an Administrator must approve or reject it.
            </Alert>
          )}

          {/* Internal Notes vs Citizen-Visible Notes */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor={`workspace-internal-${activeId}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#101B2D]"
              >
                <Lock className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                Internal Officer Notes (Hidden from Citizen)
              </label>
              <textarea
                id={`workspace-internal-${activeId}`}
                rows={3}
                disabled={!canFinalize || isMutating}
                value={internalNoteValue}
                onChange={(e) =>
                  setInternalNotesMap((prev) => ({ ...prev, [activeId]: e.target.value }))
                }
                placeholder="Confidential verification observations saved to violationPrivateNotes..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#17243A] placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none disabled:bg-[#F5F7FA] disabled:text-[#64748B]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={`workspace-citizen-${activeId}`}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#101B2D]"
              >
                <MessageSquare className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Citizen-Visible Note (Shown on E-Challan)
              </label>
              <textarea
                id={`workspace-citizen-${activeId}`}
                rows={3}
                disabled={!canFinalize || isMutating}
                value={citizenNoteValue}
                onChange={(e) =>
                  setCitizenNotesMap((prev) => ({ ...prev, [activeId]: e.target.value }))
                }
                placeholder="Clear rationale displayed to vehicle owner upon approval or rejection..."
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#17243A] placeholder:text-slate-400 focus:border-[#101B2D] focus:outline-none disabled:bg-[#F5F7FA] disabled:text-[#64748B]"
              />
            </div>
          </div>

          {/* Rejection reason confirmation drawer */}
          {canFinalize && showRejectBox && (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-red-900">
                <AlertTriangle className="h-4 w-4 text-red-700" aria-hidden="true" />
                Confirm Violation Rejection (No E-Challan Will Be Generated)
              </div>
              <textarea
                rows={2}
                value={rejectionReasonValue}
                onChange={(e) => {
                  setRejectionReasonsMap((prev) => ({ ...prev, [activeId]: e.target.value }))
                  if (rejectError) setRejectError('')
                }}
                placeholder="Mandatory rejection reason (e.g., blurred registration plate, insufficient stop-line clarity)..."
                className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs text-[#17243A] focus:border-red-500 focus:outline-none"
              />
              {rejectError && (
                <p className="text-xs font-medium text-red-700">{rejectError}</p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isMutating}
                  onClick={() => {
                    setRejectExpandedFor(null)
                    setRejectError('')
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isMutating}
                  onClick={handleRejectSubmit}
                  className="border-red-400 bg-red-600 text-white hover:bg-red-700"
                >
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Confirm Reject Case
                </Button>
              </div>
            </div>
          )}

          {/* Decision Controls Bar */}
          {canFinalize ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isMutating}
                onClick={handleSaveUnderReview}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Save Under Review
              </Button>

              <div className="flex flex-wrap items-center gap-2.5">
                {!showRejectBox && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isMutating}
                    onClick={() => {
                      setRejectExpandedFor(activeId)
                      setRejectError('')
                    }}
                    className="border-red-300 text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Reject Case
                  </Button>
                )}
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isMutating}
                  onClick={handleApproveClick}
                >
                  <CheckCircle2 className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                  Approve &amp; Issue E-Challan
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-4 py-3 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#101B2D]" aria-hidden="true" />
                {isActionable
                  ? 'Read-only view (assigned to another officer or self-submitted).'
                  : `Case finalized as ${activeViolation.reviewStatus}.`}
              </span>
              {activeViolation.linkedChallan && (
                <span className="font-mono font-semibold text-[#101B2D]">
                  Challan: {activeViolation.linkedChallan.challanNumber}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
