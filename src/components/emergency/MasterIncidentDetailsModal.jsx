import { useEffect, useState } from 'react'
import {
  Clock,
  ExternalLink,
  FileText,
  GitMerge,
  History,
  Link2,
  MapPin,
  ShieldAlert,
  Split,
  X,
} from 'lucide-react'
import {
  EMERGENCY_STATUS_LABELS,
  getAllowedNextEmergencyStatuses,
  TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES,
} from '../../constants/emergencyConstants'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { buildGoogleMapsUrl, hasExactCoordinates } from '../../utils/mapLinks'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

function formatTs(ts) {
  if (!ts) return '—'
  if (typeof ts?.toDate === 'function') return ts.toDate().toLocaleString()
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? String(ts) : d.toLocaleString()
}

/**
 * Step 4 Master Incident Inspection, Linked Reports, Manual Merge & Correction Modal.
 *
 * Allows Admins to:
 *  - Inspect Master Incident metadata, evidence references, and status transitions
 *  - View all individual linked Citizen Reports (preserving original content & timestamps)
 *  - Unlink or move an incorrectly linked Citizen Report (correction workflow)
 *  - Manually merge another Master Incident into this canonical Master Incident
 *  - Inspect the append-only Emergency Audit Log history
 */
export function MasterIncidentDetailsModal({
  incident,
  allIncidents = [],
  currentUser,
  onClose,
  onRefresh,
  onNotify,
}) {
  const [linkedReports, setLinkedReports] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [loading, setLoading] = useState(true)

  // Manual Merge state
  const [mergeSourceId, setMergeSourceId] = useState('')
  const [mergeReason, setMergeReason] = useState('')
  const [confirmResolvedOverride, setConfirmResolvedOverride] = useState(false)
  const [merging, setMerging] = useState(false)

  // Relink / Unlink state
  const [relinkReportId, setRelinkReportId] = useState('')
  const [relinkTargetId, setRelinkTargetId] = useState('')
  const [relinkReason, setRelinkReason] = useState('')
  const [relinking, setRelinking] = useState(false)

  // Status update state
  const [nextStatus, setNextStatus] = useState('')
  const [updatingStatus, setUpdatingStatus] = useState(false)

  useEffect(() => {
    let active = true
    async function loadDetails() {
      if (!incident?.incidentId || !currentUser) return
      setLoading(true)
      try {
        const [reports, logs] = await Promise.all([
          emergencyDataService.getReportsForIncident(incident.incidentId, currentUser),
          emergencyDataService.getAuditLogsForIncident(incident.incidentId, currentUser),
        ])
        if (active) {
          setLinkedReports(reports)
          setAuditLogs(logs)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    loadDetails()
    return () => {
      active = false
    }
  }, [incident?.incidentId, incident?.totalReports, incident?.status, currentUser])

  if (!incident) return null

  const otherMergeableIncidents = allIncidents.filter(
    (other) => other.incidentId !== incident.incidentId && !other.mergedInto
  )
  const selectedMergeSource = otherMergeableIncidents.find(
    (i) => i.incidentId === mergeSourceId
  )
  const involvesResolvedOrClosed =
    TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(incident.status) ||
    (selectedMergeSource &&
      TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(selectedMergeSource.status))

  const allowedNextStatuses = getAllowedNextEmergencyStatuses(
    incident.status,
    currentUser?.roleKey || currentUser?.role || 'admin'
  )

  const handleStatusTransition = async () => {
    if (!nextStatus) return
    setUpdatingStatus(true)
    try {
      const res = await emergencyDataService.updateIncidentStatus(
        incident.incidentId,
        nextStatus,
        {},
        currentUser
      )
      if (res.success) {
        onNotify?.('success', res.message)
        setNextStatus('')
        await onRefresh?.()
      } else {
        onNotify?.('error', res.error || 'Failed to update status.')
      }
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleManualMerge = async () => {
    if (!mergeSourceId) return
    setMerging(true)
    try {
      const res = await emergencyDataService.mergeMasterIncidents(
        {
          canonicalIncidentId: incident.incidentId,
          duplicateIncidentId: mergeSourceId,
          mergeReason,
          confirmResolvedOverride,
        },
        currentUser
      )
      if (res.success) {
        onNotify?.('success', res.message)
        setMergeSourceId('')
        setMergeReason('')
        setConfirmResolvedOverride(false)
        await onRefresh?.()
      } else {
        onNotify?.('error', res.error || 'Merge failed.')
      }
    } finally {
      setMerging(false)
    }
  }

  const handleRelink = async (reportId, createNewIncident = false) => {
    setRelinking(true)
    try {
      const res = await emergencyDataService.relinkEmergencyReport(
        {
          reportId,
          targetIncidentId: createNewIncident ? '' : relinkTargetId,
          createNewIncident,
          reason: relinkReason,
        },
        currentUser
      )
      if (res.success) {
        onNotify?.('success', res.message)
        setRelinkReportId('')
        setRelinkTargetId('')
        setRelinkReason('')
        await onRefresh?.()
      } else {
        onNotify?.('error', res.error || 'Correction failed.')
      }
    } finally {
      setRelinking(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="master-incident-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#DDE5F0] bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#101B32] px-6 py-4 text-white">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#FFB547]">
                {incident.incidentId}
              </span>
              <EmergencyPriorityBadge priority={incident.priority} showLevel />
              <Badge variant="navy">
                {EMERGENCY_STATUS_LABELS[incident.status] || incident.status}
              </Badge>
              <Badge variant="emerald">
                {incident.totalReports || 0} Linked Report(s)
              </Badge>
            </div>
            <h2 id="master-incident-modal-title" className="text-base font-bold">
              {incident.title || incident.incidentType}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Master Incident details"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {incident.mergedInto && (
            <Alert variant="warning" title="Merged Duplicate Record">
              This Master Incident was merged into canonical Master Incident{' '}
              <span className="font-mono font-semibold">{incident.mergedInto}</span>
              {incident.mergeReason ? ` (${incident.mergeReason})` : ''}. Original
              citizen reports were preserved and re-linked to the canonical incident.
            </Alert>
          )}

          {/* Core Metadata */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 md:grid-cols-2">
            <div className="space-y-1.5 text-xs">
              <p className="font-semibold text-[#101B2D]">Category & Description</p>
              <p className="text-[#475569]">{incident.incidentType}</p>
              <p className="leading-relaxed text-[#17243A]">{incident.description}</p>
            </div>
            <div className="space-y-1.5 text-xs text-[#475569]">
              <p className="font-semibold text-[#101B2D]">Location & Timestamps</p>
              <p className="inline-flex flex-wrap items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                <span>
                  {incident.address} ({Number(incident.latitude).toFixed(5)},{' '}
                  {Number(incident.longitude).toFixed(5)})
                </span>
                {(() => {
                  const modalMapUrl = buildGoogleMapsUrl({
                    record: incident,
                    address: incident.address,
                  })
                  if (!modalMapUrl) return null
                  return (
                    <a
                      href={modalMapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8] hover:bg-slate-100"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      {hasExactCoordinates({ record: incident, text: incident.address })
                        ? 'Open GPS in Map'
                        : 'Open in Map'}
                    </a>
                  )
                })()}
              </p>
              <p className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                First Reported: {formatTs(incident.firstReportedAt || incident.createdAt)}
              </p>
              {Array.isArray(incident.mergedFromIncidentIds) &&
                incident.mergedFromIncidentIds.length > 0 && (
                  <p className="text-[11px] text-amber-800">
                    Absorbed Merged Incident(s):{' '}
                    <span className="font-mono">
                      {incident.mergedFromIncidentIds.join(', ')}
                    </span>
                  </p>
                )}
            </div>
          </div>

          {/* Admin Status Transition (Manual Only — No Auto-Dispatch) */}
          {!incident.mergedInto && allowedNextStatuses.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <span className="text-xs font-semibold text-[#101B2D]">
                Update Incident Status:
              </span>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#101B2D]"
              >
                <option value="">Select next lifecycle stage...</option>
                {allowedNextStatuses.map((st) => (
                  <option key={st} value={st}>
                    {EMERGENCY_STATUS_LABELS[st] || st}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!nextStatus || updatingStatus}
                onClick={handleStatusTransition}
                className="rounded-lg bg-[#101B32] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E2F54] disabled:opacity-50 cursor-pointer"
              >
                {updatingStatus ? 'Updating...' : 'Apply Status'}
              </button>
            </div>
          )}

          {/* Linked Citizen Reports + Correction Workflow */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-[#101B2D]">
                <FileText className="h-4 w-4 text-[#182A46]" aria-hidden="true" />
                Linked Citizen Reports ({linkedReports.length})
              </h3>
              <span className="text-[11px] text-[#64748B]">
                Original citizen submissions are immutable and never deleted
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-[#64748B]">Loading linked reports...</p>
            ) : linkedReports.length === 0 ? (
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-[#64748B]">
                No individual citizen reports are currently linked to this Master Incident.
              </p>
            ) : (
              <div className="space-y-2.5">
                {linkedReports.map((rpt) => {
                  const rId = rpt.reportId || rpt.id
                  const isEditingRelink = relinkReportId === rId
                  return (
                    <div
                      key={rId}
                      className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#101B2D]">
                            {rId}
                          </span>
                          <Badge variant="neutral">{rpt.incidentType}</Badge>
                          {rpt.duplicateMatchStatus && (
                            <Badge variant="navy">{rpt.duplicateMatchStatus}</Badge>
                          )}
                        </div>
                        {!incident.mergedInto && (
                          <button
                            type="button"
                            onClick={() =>
                              setRelinkReportId(isEditingRelink ? '' : rId)
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-[#17243A] hover:bg-slate-100 cursor-pointer"
                          >
                            <Split className="h-3 w-3" aria-hidden="true" />
                            {isEditingRelink ? 'Cancel' : 'Unlink / Move Report'}
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-[#17243A]">{rpt.description}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                        <span>Reporter: {rpt.reporterName || rpt.citizenId}</span>
                        <span>Submitted: {formatTs(rpt.submittedAt)}</span>
                        <span>
                          Coords: {Number(rpt.latitude).toFixed(5)},{' '}
                          {Number(rpt.longitude).toFixed(5)}
                        </span>
                      </div>

                      {isEditingRelink && (
                        <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-2.5">
                          <p className="text-[11px] font-semibold text-amber-900">
                            Incorrect Link Correction (Audit-Logged)
                          </p>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <select
                              value={relinkTargetId}
                              onChange={(e) => setRelinkTargetId(e.target.value)}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <option value="">Move to another Master Incident...</option>
                              {otherMergeableIncidents.map((other) => (
                                <option key={other.incidentId} value={other.incidentId}>
                                  {other.incidentId} — {other.incidentType} ({other.address})
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={relinkReason}
                              onChange={(e) => setRelinkReason(e.target.value)}
                              placeholder="Reason for correction..."
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={!relinkTargetId || relinking}
                              onClick={() => handleRelink(rId, false)}
                              className="inline-flex items-center gap-1 rounded-md bg-[#101B32] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D2D4F] disabled:opacity-50 cursor-pointer"
                            >
                              <Link2 className="h-3 w-3" aria-hidden="true" />
                              Move to Selected Incident
                            </button>
                            <button
                              type="button"
                              disabled={relinking}
                              onClick={() => handleRelink(rId, true)}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 disabled:opacity-50 cursor-pointer"
                            >
                              <Split className="h-3 w-3" aria-hidden="true" />
                              Unlink into New Separate Incident
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Manual Merge Master Incident (Admin Only) */}
          {!incident.mergedInto && otherMergeableIncidents.length > 0 && (
            <section className="rounded-xl border border-[#DDE5F0] bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex items-center gap-2">
                <GitMerge className="h-4 w-4 text-[#101B32]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  Manual Merge Another Incident into {incident.incidentId}
                </h3>
              </div>
              <p className="text-xs text-[#64748B]">
                Absorb a duplicate Master Incident into this canonical incident.
                All citizen reports, evidence references, and assignments are
                preserved and never deleted.
              </p>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <select
                  value={mergeSourceId}
                  onChange={(e) => {
                    setMergeSourceId(e.target.value)
                    setConfirmResolvedOverride(false)
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#101B2D]"
                >
                  <option value="">Select duplicate Master Incident to merge...</option>
                  {otherMergeableIncidents.map((other) => (
                    <option key={other.incidentId} value={other.incidentId}>
                      {other.incidentId} — {other.incidentType} ({other.address}) [
                      {other.status}, {other.totalReports || 0} reports]
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={mergeReason}
                  onChange={(e) => setMergeReason(e.target.value)}
                  placeholder="Reason for manual merge (logged in audit trail)..."
                  maxLength={500}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#101B2D]"
                />
              </div>

              {involvesResolvedOrClosed && (
                <label className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  <input
                    type="checkbox"
                    checked={confirmResolvedOverride}
                    onChange={(e) => setConfirmResolvedOverride(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Resolved/Closed Incident Safeguard:</strong> One of
                    the selected incidents is already Resolved, Closed, or
                    Cancelled. I explicitly authorize merging these records.
                  </span>
                </label>
              )}

              <button
                type="button"
                disabled={
                  !mergeSourceId ||
                  merging ||
                  (involvesResolvedOrClosed && !confirmResolvedOverride)
                }
                onClick={handleManualMerge}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B32] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D2D4F] disabled:opacity-50 cursor-pointer"
              >
                <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                {merging ? 'Merging Incidents...' : 'Merge into Canonical Incident'}
              </button>
            </section>
          )}

          {/* Audit History */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#101B2D]">
              <History className="h-4 w-4 text-[#182A46]" aria-hidden="true" />
              Emergency Audit History ({auditLogs.length})
            </h3>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-[#64748B]">No audit entries loaded yet.</p>
            ) : (
              <div className="space-y-1.5">
                {auditLogs.slice(0, 15).map((log) => (
                  <div
                    key={log.logId || log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px]"
                  >
                    <div className="space-y-0.5">
                      <span className="font-mono font-semibold text-[#101B2D]">
                        {log.action}
                      </span>
                      <span className="ml-2 text-[#64748B]">
                        by {log.performedByRole} ({log.performedBy})
                      </span>
                      {log.newValue && (
                        <p className="text-[#475569]">{log.newValue}</p>
                      )}
                    </div>
                    <span className="text-[#64748B]">{formatTs(log.timestamp)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748B]">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            Manual Dispatch Only — Officer assignment is not automated
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-100 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
