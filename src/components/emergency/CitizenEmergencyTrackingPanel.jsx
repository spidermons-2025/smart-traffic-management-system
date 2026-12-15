import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Siren,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { EMERGENCY_STATUS_LABELS } from '../../constants/emergencyConstants'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import {
  buildCitizenResponseTimeline,
  toEpochMs,
} from '../../services/emergencyTrackingEngine'
import { Badge } from '../ui/Badge'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

function formatTs(ts) {
  const ms = toEpochMs(ts)
  return ms ? new Date(ms).toLocaleString() : '—'
}

/**
 * Step 7: Dedicated "My Emergency Tracking" panel for Citizens.
 * Uses real-time Firestore listener scoped strictly to the authenticated citizen's own reports.
 */
export function CitizenEmergencyTrackingPanel({ currentUser = null }) {
  const [reports, setReports] = useState([])
  const [incidentsById, setIncidentsById] = useState({})
  const [selectedReportId, setSelectedReportId] = useState('')
  const [connectionState, setConnectionState] = useState('live')
  const [lastUpdatedAt, setLastUpdatedAt] = useState('')
  const [loading, setLoading] = useState(() => Boolean(currentUser?.uid))
  const [error, setError] = useState('')

  useEffect(() => {
    if (!currentUser?.uid) {
      return () => {}
    }

    const unsub = emergencyDataService.subscribeToCitizenEmergencyTracking(
      currentUser.uid,
      {
        onData: ({ reports: r, incidentsById: incMap, lastUpdatedAt: ts, connectionState: conn }) => {
          setReports(r || [])
          setIncidentsById(incMap || {})
          setLastUpdatedAt(ts || new Date().toISOString())
          setConnectionState(conn || 'live')
          setLoading(false)
          setError('')
        },
        onError: (err) => {
          setConnectionState('unavailable')
          setError(err?.message || 'Unable to load emergency tracking.')
          setLoading(false)
        },
      }
    )

    return () => {
      if (typeof unsub === 'function') unsub()
    }
  }, [currentUser?.uid])

  const selectedReport = useMemo(
    () =>
      reports.find((r) => r.id === selectedReportId) || reports[0] || null,
    [reports, selectedReportId]
  )

  const selectedIncidentId = selectedReport?.incidentId || selectedReport?.masterIncidentId
  const selectedIncident = selectedIncidentId
    ? incidentsById[selectedIncidentId] || null
    : null

  const timeline = useMemo(
    () => buildCitizenResponseTimeline(selectedIncident, selectedReport, []),
    [selectedIncident, selectedReport]
  )

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Siren className="w-4 h-4 text-[#101B2D]" />
            <h2 className="text-base font-semibold text-[#101B2D]">
              My Emergency Tracking
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                connectionState === 'live'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {connectionState === 'live' ? (
                <Wifi className="w-3 h-3" />
              ) : (
                <WifiOff className="w-3 h-3" />
              )}
              {connectionState === 'live' ? 'Live Updates' : 'Connection Unavailable'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
            <Lock className="w-3 h-3" />
            Privacy protected: only your own reports and authorized Master Incident progress are shown.
            {lastUpdatedAt && ` · Updated ${new Date(lastUpdatedAt).toLocaleTimeString()}`}
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading your emergency tracking timeline...
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          You have not submitted any emergency reports yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Citizen Report List */}
          <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {reports.map((rep) => {
              const incId = rep.incidentId || rep.masterIncidentId
              const inc = incId ? incidentsById[incId] : null
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setSelectedReportId(rep.id)}
                  className={`w-full text-left p-3.5 transition-colors ${
                    selectedReport?.id === rep.id
                      ? 'bg-blue-50/70 border-l-4 border-l-[#101B2D]'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#101B2D]">
                      {rep.id}
                    </span>
                    <EmergencyPriorityBadge priority={inc?.priority || rep.priority} />
                  </div>
                  <p className="text-xs font-medium text-slate-800 mt-1">
                    {rep.incidentType || rep.category || inc?.incidentType || inc?.category || 'Emergency Report'}
                  </p>
                  <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500">
                    <span>
                      Master: <span className="font-mono">{incId || 'Pending'}</span>
                    </span>
                    <span>{formatTs(rep.submittedAt || rep.createdAt)}</span>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Selected Report & Chronological Timeline */}
          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            {selectedReport && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#101B2D]">
                        Report: {selectedReport.id}
                      </span>
                      {selectedIncident && (
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          Incident: {selectedIncident.id}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {selectedReport.address || selectedIncident?.address || 'Location recorded'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="cyan">
                      {EMERGENCY_STATUS_LABELS[selectedIncident?.status] ||
                        selectedIncident?.status ||
                        'Submitted'}
                    </Badge>
                    <EmergencyPriorityBadge
                      priority={selectedIncident?.priority || selectedReport.priority}
                    />
                  </div>
                </div>

                {/* Summary Badges */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-slate-400 block">Verification Status</span>
                    <span className="font-semibold text-slate-800">
                      {selectedReport.verificationStatus || 'PENDING'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-slate-400 block">Officer Assignment</span>
                    <span className="font-semibold text-slate-800">
                      {selectedIncident?.assignedOfficerId
                        ? selectedIncident.assignedOfficerName || 'Assigned'
                        : 'Awaiting Assignment'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <span className="text-slate-400 block">Combined Incident Reports</span>
                    <span className="font-semibold text-slate-800">
                      {selectedIncident?.totalReports || 1} report(s) linked
                    </span>
                  </div>
                </div>

                {/* Chronological Timeline */}
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Response Progress Timeline
                  </h4>
                  <div className="space-y-2">
                    {timeline.map((step) => (
                      <div
                        key={step.key}
                        className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-100 bg-slate-50/60 text-xs"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">
                              {step.title}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {formatTs(step.timestamp)}
                            </span>
                          </div>
                          <p className="text-slate-600 mt-0.5">{step.description}</p>
                          <span className="text-[10px] font-medium text-slate-400">
                            Updated by: {step.role}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedIncident?.resolutionCategory && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Final Resolution: {selectedIncident.resolutionCategory}
                      </p>
                      <p className="text-emerald-800 mt-0.5">
                        Approval Status: {selectedIncident.resolutionApprovalStatus || 'PENDING_REVIEW'}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
