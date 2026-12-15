import { useState } from 'react'
import {
  CheckCircle2,
  Clock,
  GitMerge,
  Link2,
  MapPin,
  RefreshCw,
  Split,
  XCircle,
} from 'lucide-react'
import {
  DUPLICATE_REVIEW_DECISIONS,
  EMERGENCY_STATUS_LABELS,
} from '../../constants/emergencyConstants'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

function formatTimestamp(ts) {
  if (!ts) return 'Unknown'
  if (typeof ts?.toDate === 'function') {
    return ts.toDate().toLocaleString()
  }
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? String(ts) : d.toLocaleString()
}

/**
 * Step 4 Admin "Duplicate Review Queue" Panel.
 *
 * Displays medium-confidence (or scanned) possible duplicate reports with full
 * side-by-side comparison against candidate Master Incidents and provides
 * audit-logged Admin actions:
 *   - Confirm Match
 *   - Reject Match
 *   - Link to Existing Incident
 *   - Keep as Separate Incident
 */
export function DuplicateReviewQueuePanel({
  queueReports = [],
  activeIncidents = [],
  loading = false,
  onReviewDecision,
  onScanDuplicates,
  onInspectIncident,
}) {
  const [selectedTargets, setSelectedTargets] = useState({})
  const [notesByReport, setNotesByReport] = useState({})
  const [submittingId, setSubmittingId] = useState('')
  const [scanning, setScanning] = useState(false)

  const handleAction = async (reportId, decision, targetIncidentId = '') => {
    if (!onReviewDecision) return
    setSubmittingId(`${reportId}:${decision}`)
    try {
      await onReviewDecision({
        reportId,
        decision,
        targetIncidentId,
        reviewNotes: notesByReport[reportId] || '',
      })
    } finally {
      setSubmittingId('')
    }
  }

  const handleScan = async () => {
    if (!onScanDuplicates) return
    setScanning(true)
    try {
      await onScanDuplicates()
    } finally {
      setScanning(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE5F0] bg-white px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#101B2D]">
              Duplicate Review Queue
            </h2>
            <Badge variant={queueReports.length > 0 ? 'amber' : 'neutral'}>
              {queueReports.length} Pending Review
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Medium-confidence matches and ambiguous multi-candidate reports stay
            visible in monitoring and require explicit Admin confirmation before
            merging.
          </p>
        </div>

        <button
          type="button"
          onClick={handleScan}
          disabled={scanning || loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#DDE5F0] bg-[#F5F7FB] px-3.5 py-2 text-xs font-semibold text-[#101B2D] transition-colors hover:bg-slate-200/70 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {scanning ? 'Scanning Active Reports...' : 'Scan Active Reports'}
        </button>
      </div>

      <Alert variant="info" title="Zero-Hidden-Emergency Safeguard">
        Reports in this queue remain visible as active alerts until an
        Administrator confirms a match, links to an existing Master Incident, or
        marks them as separate incidents. Every decision is permanently recorded
        in the Emergency Audit Log.
      </Alert>

      {queueReports.length === 0 ? (
        <EmptyState
          icon={GitMerge}
          title="No possible duplicates awaiting Admin review"
          description="When incoming citizen reports partially match an active Master Incident (medium confidence or ambiguous tie), they will appear here for side-by-side verification."
        />
      ) : (
        <div className="space-y-4">
          {queueReports.map((report) => {
            const reportId = report.reportId || report.id
            const candidates = Array.isArray(report.candidateMatches)
              ? report.candidateMatches
              : []
            const topCandidate = candidates[0] || null
            const defaultTarget =
              selectedTargets[reportId] ??
              topCandidate?.incidentId ??
              report.candidateIncidentIds?.[0] ??
              ''
            const isBusy = submittingId.startsWith(`${reportId}:`)

            const linkableIncidents = activeIncidents.filter(
              (inc) => !inc.mergedInto && inc.incidentId !== report.incidentId
            )

            return (
              <article
                key={reportId}
                className="rounded-xl border border-amber-200 bg-white p-5 shadow-2xs space-y-4"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#101B2D]">
                        {reportId}
                      </span>
                      <Badge variant="amber">Possible Duplicate</Badge>
                      {report.duplicateConfidence && (
                        <Badge variant="navy">
                          Confidence: {report.duplicateConfidence}
                          {typeof report.duplicateScore === 'number'
                            ? ` (${Math.round(report.duplicateScore * 100)}%)`
                            : ''}
                        </Badge>
                      )}
                      {report.priority && (
                        <EmergencyPriorityBadge priority={report.priority} />
                      )}
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Current Incident:{' '}
                      <button
                        type="button"
                        onClick={() =>
                          report.incidentId && onInspectIncident?.(report.incidentId)
                        }
                        className="font-mono font-semibold text-[#101B32] underline hover:text-blue-700 cursor-pointer"
                      >
                        {report.incidentId || 'Unlinked'}
                      </button>
                      {' • '}Submitted: {formatTimestamp(report.submittedAt)}
                    </p>
                  </div>
                </div>

                {/* Side-by-side comparison */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* New Citizen Report */}
                  <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        New Citizen Report
                      </span>
                      <Badge variant="neutral">{report.incidentType}</Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-[#17243A]">
                      {report.description}
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#475569]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                        {report.address || 'No address'} (
                        {Number(report.latitude).toFixed(5)},{' '}
                        {Number(report.longitude).toFixed(5)})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                        {formatTimestamp(report.submittedAt)}
                      </span>
                    </div>
                    {report.reporterName && (
                      <p className="text-[11px] text-[#64748B]">
                        Reporter: {report.reporterName}
                        {report.reporterPhone ? ` (${report.reporterPhone})` : ''}
                      </p>
                    )}
                  </div>

                  {/* Candidate Master Incident(s) */}
                  <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                        Candidate Master Incident(s)
                      </span>
                      <Badge variant="amber">
                        {candidates.length || report.candidateIncidentIds?.length || 0}{' '}
                        Candidate(s)
                      </Badge>
                    </div>

                    {candidates.length > 0 ? (
                      <div className="space-y-2">
                        {candidates.slice(0, 3).map((cand) => (
                          <div
                            key={cand.incidentId}
                            className="rounded-md border border-amber-200 bg-white p-2.5 text-xs space-y-1"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => onInspectIncident?.(cand.incidentId)}
                                className="font-mono font-bold text-[#101B32] underline hover:text-blue-700 cursor-pointer"
                              >
                                {cand.incidentId}
                              </button>
                              <div className="flex items-center gap-1.5">
                                <Badge variant="neutral">{cand.incidentType}</Badge>
                                <Badge variant="navy">
                                  {Math.round((cand.score || 0) * 100)}% match
                                </Badge>
                              </div>
                            </div>
                            <p className="text-[11px] font-medium text-[#17243A]">
                              {cand.incidentTitle || cand.incidentAddress}
                            </p>
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#475569]">
                              <span>Distance: {cand.distanceMeters} m</span>
                              <span>Time Delta: {cand.timeDiffMinutes} min</span>
                              <span>
                                Status:{' '}
                                {EMERGENCY_STATUS_LABELS[cand.incidentStatus] ||
                                  cand.incidentStatus}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">
                        Candidate IDs:{' '}
                        {(report.candidateIncidentIds || []).join(', ') || 'None recorded'}
                      </p>
                    )}
                  </div>
                </div>

                {/* Match Reasons */}
                {Array.isArray(report.duplicateReasons) &&
                  report.duplicateReasons.length > 0 && (
                    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1">
                        Matching Reasons
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#334155]">
                        {report.duplicateReasons.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {/* Admin Decision Controls */}
                <div className="space-y-3 border-t border-slate-100 pt-3">
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`target-inc-${reportId}`}
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1"
                      >
                        Target Master Incident (for Confirm / Link)
                      </label>
                      <select
                        id={`target-inc-${reportId}`}
                        value={defaultTarget}
                        onChange={(e) =>
                          setSelectedTargets((prev) => ({
                            ...prev,
                            [reportId]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#101B2D]"
                      >
                        <option value="">Select active Master Incident...</option>
                        {linkableIncidents.map((inc) => (
                          <option key={inc.incidentId} value={inc.incidentId}>
                            {inc.incidentId} — {inc.incidentType} ({inc.address}) [
                            {inc.totalReports || 0} reports]
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor={`notes-${reportId}`}
                        className="block text-[11px] font-semibold uppercase tracking-wider text-[#64748B] mb-1"
                      >
                        Admin Review Notes (Audit Log)
                      </label>
                      <input
                        id={`notes-${reportId}`}
                        type="text"
                        value={notesByReport[reportId] || ''}
                        onChange={(e) =>
                          setNotesByReport((prev) => ({
                            ...prev,
                            [reportId]: e.target.value,
                          }))
                        }
                        placeholder="Optional verification note..."
                        maxLength={500}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#101B2D]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy || !topCandidate?.incidentId}
                      onClick={() =>
                        handleAction(
                          reportId,
                          DUPLICATE_REVIEW_DECISIONS.CONFIRM_MATCH,
                          topCandidate?.incidentId || defaultTarget
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirm Match
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || !defaultTarget}
                      onClick={() =>
                        handleAction(
                          reportId,
                          DUPLICATE_REVIEW_DECISIONS.LINK_EXISTING,
                          defaultTarget
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B32] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D2D4F] disabled:opacity-50 cursor-pointer"
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Link to Existing Incident
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleAction(reportId, DUPLICATE_REVIEW_DECISIONS.REJECT_MATCH)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject Match
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleAction(reportId, DUPLICATE_REVIEW_DECISIONS.KEEP_SEPARATE)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#17243A] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <Split className="h-3.5 w-3.5" aria-hidden="true" />
                      Keep as Separate Incident
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
