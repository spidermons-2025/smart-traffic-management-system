import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BellRing,
  Clock,
  Copy,
  Crosshair,
  Eye,
  FilePlus2,
  GitBranch,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
} from '../../constants/mobilityConstants'
import { dashboardDataService } from '../../services/dashboardDataService'
import { computeFileSha256 } from '../../utils/cryptoHash'
import {
  OFFICER_AVAILABILITY_STATES,
  computeIncidentPriority,
  computeOfficerWorkloadSummary,
  evaluateEscalations,
  recommendOfficersForIncident,
} from '../../utils/dispatchEngine'
import {
  buildIncidentTimeline,
  computeIncidentResolutionMetrics,
  detectDuplicateIncidents,
} from '../../utils/incidentIntelligence'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Drawer } from '../ui/Drawer'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'
import { useLanguage } from '../../context/useLanguage'

const INITIAL_REPORT = {
  category: INCIDENT_CATEGORIES[0],
  severity: 'Medium',
  location: '',
  latitude: '',
  longitude: '',
  description: '',
  evidenceHash: '',
  evidenceFileName: '',
}

const AVAILABILITY_STORAGE_KEY = 'smarttraffic.officerAvailability.v1'
const ESCALATION_RULES_KEY = 'smarttraffic.escalationRules.v1'

function loadStoredAvailabilityMap() {
  try {
    const raw = localStorage.getItem(AVAILABILITY_STORAGE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function loadStoredEscalationRules() {
  try {
    const raw = localStorage.getItem(ESCALATION_RULES_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (parsed && Number.isFinite(parsed.criticalUnassignedMinutes)) {
      return parsed
    }
  } catch {
    // ignore
  }
  return {
    criticalUnassignedMinutes: 15,
    highWaitingMinutes: 60,
    emergencyActiveMinutes: 45,
  }
}

/**
 * Role-aware Smart Incident Management & Intelligent Dispatch module:
 * - Deterministic Incident Priority Engine with transparent factor breakdown
 * - Duplicate Incident Detection (manual review & confirmation; never auto-merges)
 * - Ranked Officer Recommendation Engine with conflict-of-interest guard & override rationale
 * - Smart Workload Balancing & Officer Availability Controls
 * - Configurable Escalation Rules & Auditable Incident Lifecycle Timeline
 */
export function IncidentManagementPanel({
  incidents = [],
  officers = [],
  violations = [],
  emergencies = [],
  loading,
  error,
  onRetry,
  currentUser,
  onChanged,
  onNotify,
}) {
  const { tLabel } = useLanguage()
  const roleKey = currentUser?.roleKey || 'citizen'
  const isAdmin = roleKey === 'admin'
  const isOfficer = roleKey === 'office'
  const currentUid = currentUser?.uid || currentUser?.id || ''

  const [activeTab, setActiveTab] = useState('incidents')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [severityFilter, setSeverityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')

  const [reportOpen, setReportOpen] = useState(false)
  const [reportDraftOpenedAt, setReportDraftOpenedAt] = useState(0)
  const [reportForm, setReportForm] = useState(INITIAL_REPORT)
  const [reportError, setReportError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [gpsStatus, setGpsStatus] = useState('')

  const [selectedIncident, setSelectedIncident] = useState(null)
  const [assignOfficerId, setAssignOfficerId] = useState('')
  const [overrideReason, setOverrideReason] = useState('')
  const [nextStatus, setNextStatus] = useState('Under Review')
  const [resolutionNotes, setResolutionNotes] = useState('')
  const [publishAdvisory, setPublishAdvisory] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updateError, setUpdateError] = useState('')

  // Audit logs for incident lifecycle timeline (fetched lazily for Admin)
  const [auditLogs, setAuditLogs] = useState([])
  const [availabilityMap, setAvailabilityMap] = useState(loadStoredAvailabilityMap)
  const [escalationRules, setEscalationRules] = useState(loadStoredEscalationRules)
  const [showEscalationConfig, setShowEscalationConfig] = useState(false)
  const [dismissedDuplicatePairs, setDismissedDuplicatePairs] = useState([])

  useEffect(() => {
    if (!isAdmin) return
    let active = true
    dashboardDataService
      .getAllAuditLogs(120)
      .then((logs) => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAdmin, incidents.length])

  const enrichedOfficers = useMemo(() => {
    return officers.map((off) => {
      const offId = off.id || off.uid
      const localState = availabilityMap[offId]
      return {
        ...off,
        availabilityStatus:
          localState ||
          off.availabilityStatus ||
          (off.status === 'Active' ? 'Available' : 'Off Duty'),
      }
    })
  }, [officers, availabilityMap])

  const handleSetAvailability = (officerId, nextState) => {
    setAvailabilityMap((prev) => {
      const next = { ...prev, [officerId]: nextState }
      try {
        localStorage.setItem(AVAILABILITY_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore storage quota errors
      }
      return next
    })
    onNotify?.({
      variant: 'info',
      title: 'Availability Updated',
      message: `Operational availability set to ${nextState} (session state).`,
    })
  }

  const handleSaveEscalationRules = (patch) => {
    setEscalationRules((prev) => {
      const next = { ...prev, ...patch }
      try {
        localStorage.setItem(ESCALATION_RULES_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }

  // Enrich incidents with deterministic priority scores
  const scoredIncidents = useMemo(() => {
    return incidents.map((inc) => ({
      ...inc,
      priority: computeIncidentPriority(inc),
    }))
  }, [incidents])

  const preSubmitDuplicates = useMemo(() => {
    if (!reportOpen || String(reportForm.location || '').trim().length < 3) return []
    const draftCandidate = {
      incidentId: 'DRAFT-PREVIEW',
      category: reportForm.category,
      location: reportForm.location,
      description: reportForm.description,
      latitude:
        reportForm.latitude !== '' && Number.isFinite(Number(reportForm.latitude))
          ? Number(reportForm.latitude)
          : null,
      longitude:
        reportForm.longitude !== '' && Number.isFinite(Number(reportForm.longitude))
          ? Number(reportForm.longitude)
          : null,
      createdAtMs: reportDraftOpenedAt || null,
    }
    return detectDuplicateIncidents([draftCandidate, ...incidents]).filter(
      (p) =>
        p?.primaryIncident?.incidentId === 'DRAFT-PREVIEW' ||
        p?.duplicateCandidate?.incidentId === 'DRAFT-PREVIEW'
    )
  }, [
    reportOpen,
    reportDraftOpenedAt,
    reportForm.category,
    reportForm.location,
    reportForm.description,
    reportForm.latitude,
    reportForm.longitude,
    incidents,
  ])

  const filteredIncidents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return scoredIncidents.filter((inc) => {
      const mCat = categoryFilter === 'all' || inc.category === categoryFilter
      const mSev = severityFilter === 'all' || inc.severity === severityFilter
      const mSt = statusFilter === 'all' || inc.status === statusFilter
      const mQ =
        !q ||
        inc.incidentId.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q) ||
        inc.description.toLowerCase().includes(q) ||
        inc.reporterName.toLowerCase().includes(q)
      return mCat && mSev && mSt && mQ
    })
  }, [scoredIncidents, search, categoryFilter, severityFilter, statusFilter])

  const resolutionMetrics = useMemo(
    () => computeIncidentResolutionMetrics(incidents),
    [incidents]
  )

  const duplicateSuggestions = useMemo(() => {
    if (!isAdmin) return []
    return detectDuplicateIncidents(incidents).filter(
      (s) => !dismissedDuplicatePairs.includes(s.pairId)
    )
  }, [isAdmin, incidents, dismissedDuplicatePairs])

  const escalationAlerts = useMemo(() => {
    if (!isAdmin) return []
    return evaluateEscalations(incidents, emergencies, escalationRules)
  }, [isAdmin, incidents, emergencies, escalationRules])

  const workloadSummary = useMemo(() => {
    if (!isAdmin) return []
    return computeOfficerWorkloadSummary(enrichedOfficers, incidents, violations)
  }, [isAdmin, enrichedOfficers, incidents, violations])

  const officerRecommendations = useMemo(() => {
    if (!isAdmin || !selectedIncident) return []
    return recommendOfficersForIncident(
      selectedIncident,
      enrichedOfficers,
      incidents,
      violations
    )
  }, [isAdmin, selectedIncident, enrichedOfficers, incidents, violations])

  const topRecommendedOfficerId = useMemo(() => {
    const firstEligible = officerRecommendations.find((r) => r.eligible)
    return firstEligible?.officerId || ''
  }, [officerRecommendations])

  const selectedRecommendation = useMemo(() => {
    if (!assignOfficerId) return null
    return (
      officerRecommendations.find((r) => r.officerId === assignOfficerId) || null
    )
  }, [officerRecommendations, assignOfficerId])

  const isOverridingTopRecommendation = Boolean(
    assignOfficerId &&
      topRecommendedOfficerId &&
      assignOfficerId !== topRecommendedOfficerId
  )

  const selectedTimeline = useMemo(() => {
    if (!selectedIncident) return []
    return buildIncidentTimeline(selectedIncident, auditLogs)
  }, [selectedIncident, auditLogs])

  const openInspector = (inc) => {
    setSelectedIncident(inc)
    setAssignOfficerId(inc.assignedOfficerId || '')
    setOverrideReason('')
    setNextStatus(inc.status)
    setResolutionNotes(inc.resolutionNotes || '')
    setPublishAdvisory(Boolean(inc.isPublicAdvisory))
    setUpdateError('')
  }

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocation is unavailable in this browser.')
      return
    }
    setGpsStatus('Requesting GPS permission...')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setReportForm((p) => ({
          ...p,
          latitude: String(Number(pos.coords.latitude).toFixed(6)),
          longitude: String(Number(pos.coords.longitude).toFixed(6)),
        }))
        setGpsStatus('Device GPS coordinates captured cleanly.')
      },
      (err) => {
        setGpsStatus(
          `GPS unavailable (${err.message || 'permission declined'}). Enter coordinates manually if known.`
        )
      },
      { enableHighAccuracy: true, timeout: 6000 }
    )
  }

  const handleEvidenceSelect = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const sha = await computeFileSha256(file)
      setReportForm((p) => ({
        ...p,
        evidenceHash: sha,
        evidenceFileName: file.name,
      }))
    } catch {
      setReportForm((p) => ({
        ...p,
        evidenceHash: '',
        evidenceFileName: file.name,
      }))
    }
  }

  const handleReportSubmit = async (e) => {
    e.preventDefault()
    setReportError('')
    setSubmitting(true)
    const result = await dashboardDataService.reportIncident(reportForm, currentUser)
    setSubmitting(false)
    if (!result.success) {
      setReportError(result.error || 'Could not submit incident report.')
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Incident Logged',
      message: result.message,
    })
    setReportForm(INITIAL_REPORT)
    setGpsStatus('')
    setReportOpen(false)
    onChanged?.()
  }

  const handleAssignOfficer = async () => {
    if (!selectedIncident || !assignOfficerId) return
    const officer = enrichedOfficers.find((o) => o.id === assignOfficerId)
    if (!officer) return
    if (selectedRecommendation?.conflictOfInterest) {
      setUpdateError(
        'Conflict-of-interest block: the submitting officer cannot be assigned to triage their own incident.'
      )
      return
    }
    if (isOverridingTopRecommendation && overrideReason.trim().length < 5) {
      setUpdateError(
        'Please enter a brief override rationale (at least 5 characters) when selecting a non-top recommended officer.'
      )
      return
    }
    setUpdating(true)
    setUpdateError('')
    const res = await dashboardDataService.assignIncident(
      selectedIncident.incidentId,
      officer,
      currentUser,
      {
        overrideReason: isOverridingTopRecommendation ? overrideReason.trim() : '',
      }
    )
    setUpdating(false)
    if (!res.success) {
      setUpdateError(res.error)
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Dispatch Confirmed',
      message: res.message,
    })
    setSelectedIncident(null)
    onChanged?.()
  }

  const handleSaveStatusUpdate = async () => {
    if (!selectedIncident) return
    setUpdating(true)
    setUpdateError('')
    const res = await dashboardDataService.updateIncidentStatus(
      selectedIncident.incidentId,
      {
        status: nextStatus,
        resolutionNotes,
        isPublicAdvisory: isAdmin ? publishAdvisory : undefined,
      },
      currentUser
    )
    setUpdating(false)
    if (!res.success) {
      setUpdateError(res.error)
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Incident Updated',
      message: res.message,
    })
    setSelectedIncident(null)
    onChanged?.()
  }

  const handleMarkDuplicateRejected = async (suggestion) => {
    const dup = suggestion.duplicateCandidate
    const primary = suggestion.primaryIncident
    setUpdating(true)
    const res = await dashboardDataService.updateIncidentStatus(
      dup.incidentId,
      {
        status: 'Rejected',
        resolutionNotes: `Confirmed duplicate of primary incident ${primary.incidentId} after administrator review.`,
        isPublicAdvisory: false,
      },
      currentUser
    )
    setUpdating(false)
    if (!res.success) {
      onNotify?.({
        variant: 'error',
        title: 'Action Failed',
        message: res.error,
      })
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Duplicate Confirmed',
      message: `${dup.incidentId} closed as duplicate of ${primary.incidentId}.`,
    })
    onChanged?.()
  }

  const myOfficerAvailability = availabilityMap[currentUid] || 'Available'

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={
          isAdmin
            ? 'Admin Incident Intelligence & Dispatch'
            : isOfficer
              ? 'Field Incident Operations'
              : 'Civic Safety Reporting'
        }
        title="Smart Incident Management & Dispatch"
        description={
          isAdmin
            ? 'Deterministic priority scoring, duplicate detection, ranked officer dispatch recommendations, workload balancing, and SLA escalations.'
            : isOfficer
              ? 'Log field road hazards with GPS tagging, manage your duty availability, and update assigned incidents.'
              : 'Report road accidents, signal outages, congestion, or safety hazards directly to Traffic Operations and track lifecycle updates.'
        }
        badges={<Badge variant="green">LIVE FIRESTORE</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isOfficer && (
              <div className="flex items-center gap-1.5 rounded-lg border border-[#DDE5F0] bg-white px-2.5 py-1.5 text-xs">
                <span className="font-medium text-slate-600">Duty Status:</span>
                <select
                  aria-label="Officer availability status"
                  value={myOfficerAvailability}
                  onChange={(e) =>
                    handleSetAvailability(currentUid, e.target.value)
                  }
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-[#101B2D]"
                >
                  {OFFICER_AVAILABILITY_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setReportForm(INITIAL_REPORT)
                setReportError('')
                setReportDraftOpenedAt(Date.now())
                setReportOpen(true)
              }}
            >
              <FilePlus2 className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
              {tLabel('Report Incident')}
            </Button>
          </div>
        }
      />

      {/* Resolution & Operational Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Total Logged ({resolutionMetrics.reportingPeriod})
          </p>
          <p className="mt-1 text-xl font-bold text-[#101B2D]">
            {resolutionMetrics.total}
          </p>
          <p className="text-[11px] text-[#74839A]">
            {resolutionMetrics.unresolvedCount} unresolved • {resolutionMetrics.resolvedCount} resolved
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Avg. Resolution Time
          </p>
          <p className="mt-1 text-xl font-bold text-[#101B2D]">
            {resolutionMetrics.avgResolutionLabel}
          </p>
          <p className="text-[11px] text-[#74839A]">
            Derived from Firestore creation &amp; closure timestamps
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Top Category
          </p>
          <p className="mt-1 truncate text-base font-bold text-[#101B2D]">
            {resolutionMetrics.categoryTrends[0]?.category || 'None'}
          </p>
          <p className="text-[11px] text-[#74839A]">
            {resolutionMetrics.categoryTrends[0]
              ? `${resolutionMetrics.categoryTrends[0].total} total (${resolutionMetrics.categoryTrends[0].unresolved} open)`
              : 'No category volume yet'}
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            {isAdmin ? 'Escalations & Duplicates' : 'Active Priority Queue'}
          </p>
          <p className="mt-1 text-xl font-bold text-[#101B2D]">
            {isAdmin
              ? `${escalationAlerts.length} / ${duplicateSuggestions.length}`
              : scoredIncidents.filter((i) => i.priority.level === 'Critical').length}
          </p>
          <p className="text-[11px] text-[#74839A]">
            {isAdmin
              ? 'Active SLA alerts / suggested duplicate pairs'
              : 'Critical priority incidents in view'}
          </p>
        </div>
      </div>

      {/* Admin Escalation Alerts & Configurable Thresholds */}
      {isAdmin && (
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing
                className={`h-4 w-4 ${escalationAlerts.length > 0 ? 'text-red-600' : 'text-emerald-600'}`}
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[#101B2D]">
                Escalation Monitor ({escalationAlerts.length} Active)
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowEscalationConfig((v) => !v)}
            >
              {showEscalationConfig ? 'Hide Rule Thresholds' : 'Configure Rules'}
            </Button>
          </div>

          {showEscalationConfig && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 sm:grid-cols-3 text-xs">
              <label className="space-y-1">
                <span className="font-medium text-slate-700">
                  Critical Unassigned Alert (min)
                </span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={escalationRules.criticalUnassignedMinutes}
                  onChange={(e) =>
                    handleSaveEscalationRules({
                      criticalUnassignedMinutes: Math.max(1, Number(e.target.value) || 15),
                    })
                  }
                  className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">
                  High-Priority Waiting Alert (min)
                </span>
                <input
                  type="number"
                  min={5}
                  max={720}
                  value={escalationRules.highWaitingMinutes}
                  onChange={(e) =>
                    handleSaveEscalationRules({
                      highWaitingMinutes: Math.max(5, Number(e.target.value) || 60),
                    })
                  }
                  className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-slate-700">
                  Emergency Active Alert (min)
                </span>
                <input
                  type="number"
                  min={5}
                  max={360}
                  value={escalationRules.emergencyActiveMinutes}
                  onChange={(e) =>
                    handleSaveEscalationRules({
                      emergencyActiveMinutes: Math.max(5, Number(e.target.value) || 45),
                    })
                  }
                  className="h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs"
                />
              </label>
            </div>
          )}

          {escalationAlerts.length === 0 ? (
            <p className="text-xs text-slate-500">
              No active SLA escalations under current thresholds (Critical &gt;{' '}
              {escalationRules.criticalUnassignedMinutes}m unassigned, High &gt;{' '}
              {escalationRules.highWaitingMinutes}m waiting).
            </p>
          ) : (
            <div className="space-y-2">
              {escalationAlerts.slice(0, 5).map((al) => (
                <div
                  key={al.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-red-900">
                      [{al.level}] {al.rule} — {al.targetId}
                    </p>
                    <p className="text-red-800">{al.message}</p>
                  </div>
                  {al.targetType === 'Incident' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const match = scoredIncidents.find(
                          (i) => i.incidentId === al.targetId
                        )
                        if (match) openInspector(match)
                      }}
                    >
                      Review &amp; Dispatch
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin Duplicate Detection Suggestions (Manual Confirmation Only) */}
      {isAdmin && duplicateSuggestions.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Copy className="h-4 w-4 text-amber-700" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-amber-950">
                Potential Duplicate Incident Suggestions ({duplicateSuggestions.length})
              </h2>
            </div>
            <Badge variant="amber">Manual Review Required — No Auto-Merge</Badge>
          </div>
          <div className="space-y-2">
            {duplicateSuggestions.slice(0, 4).map((sug) => (
              <div
                key={sug.pairId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white p-3 text-xs"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-[#101B2D]">
                    <span className="font-mono">{sug.primaryIncident.incidentId}</span>{' '}
                    ↔{' '}
                    <span className="font-mono">{sug.duplicateCandidate.incidentId}</span>{' '}
                    <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                      {sug.confidenceScore}% match
                    </span>
                  </p>
                  <p className="text-slate-600">
                    {sug.primaryIncident.category} • {sug.primaryIncident.location} vs.{' '}
                    {sug.duplicateCandidate.location}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Factors: {sug.reasons.join(' • ')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={updating}
                    onClick={() => handleMarkDuplicateRejected(sug)}
                  >
                    Close {sug.duplicateCandidate.incidentId} as Duplicate
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setDismissedDuplicatePairs((prev) => [...prev, sug.pairId])
                    }
                  >
                    Keep Separate
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Admin View Tabs: Incident Queue vs. Officer Workload Balancing */}
      {isAdmin && (
        <div className="flex items-center gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('incidents')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'incidents'
                ? 'border-[#101B2D] text-[#101B2D]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Incident Queue ({filteredIncidents.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('workload')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'workload'
                ? 'border-[#101B2D] text-[#101B2D]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            Officer Workload Balancing ({workloadSummary.length})
          </button>
        </div>
      )}

      {isAdmin && activeTab === 'workload' ? (
        <div className="space-y-4">
          <Alert variant="info" title="Context-Aware Workload Balancing">
            Workload comparison evaluates pending incidents, active violation reviews,
            and severity-weighted case complexity—not just total completed cases.
            Availability updates below apply to the active command session; officer GPS
            is never invented or continuously tracked without permission.
          </Alert>
          <DataTable
            loading={loading}
            rows={workloadSummary}
            rowKey="officerId"
            emptyTitle="No traffic officers found"
            emptyDescription="Provision Traffic Officers in Officer Management to balance incident dispatch."
            columns={[
              {
                key: 'name',
                label: 'Officer',
                render: (w) => (
                  <div>
                    <p className="font-semibold text-[#101B2D]">{w.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {w.assignedZone} {w.badgeNumber ? `• ${w.badgeNumber}` : ''}
                    </p>
                  </div>
                ),
              },
              {
                key: 'availability',
                label: 'Availability',
                render: (w) => (
                  <select
                    aria-label={`Availability for ${w.name}`}
                    value={w.availability}
                    onChange={(e) =>
                      handleSetAvailability(w.officerId, e.target.value)
                    }
                    className="h-8 rounded border border-slate-300 bg-white px-2 text-xs font-medium text-[#101B2D]"
                  >
                    {OFFICER_AVAILABILITY_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                ),
              },
              {
                key: 'assignedCases',
                label: 'Assigned',
                render: (w) => <span className="font-mono text-xs">{w.assignedCases}</span>,
              },
              {
                key: 'pendingTasks',
                label: 'Pending',
                render: (w) => (
                  <span className="font-mono text-xs font-semibold text-amber-700">
                    {w.pendingTasks}
                  </span>
                ),
              },
              {
                key: 'completedTasks',
                label: 'Completed',
                render: (w) => (
                  <span className="font-mono text-xs text-emerald-700">
                    {w.completedTasks}
                  </span>
                ),
              },
              {
                key: 'complexityScore',
                label: 'Complexity Index',
                render: (w) => (
                  <span className="font-mono text-xs font-semibold text-[#101B2D]">
                    {w.complexityScore} pts
                  </span>
                ),
              },
              {
                key: 'loadStatus',
                label: 'Workload Balance',
                render: (w) => (
                  <Badge
                    variant={
                      w.loadStatus === 'Overloaded'
                        ? 'red'
                        : w.loadStatus === 'Elevated'
                          ? 'amber'
                          : 'emerald'
                    }
                  >
                    {w.loadStatus}
                  </Badge>
                ),
              },
            ]}
          />
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#DDE5F0] bg-white p-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <InputField
                id="incident-search-input"
                placeholder="Search Incident ID, location, or description..."
                leftIcon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="sm:col-span-3">
              <select
                id="incident-category-filter"
                name="categoryFilter"
                aria-label="Filter incidents by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="all">All Categories</option>
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <select
                id="incident-severity-filter"
                name="severityFilter"
                aria-label="Filter incidents by severity"
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="all">All Severities</option>
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <select
                id="incident-status-filter"
                name="statusFilter"
                aria-label="Filter incidents by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="all">All Statuses</option>
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DataTable
            loading={loading}
            error={error}
            onRetry={onRetry}
            rows={filteredIncidents}
            rowKey="incidentId"
            emptyTitle="No matching incident reports"
            emptyDescription="Use Report Incident to log a road safety hazard or adjust filters."
            columns={[
              {
                key: 'incidentId',
                label: 'Reference ID',
                render: (i) => (
                  <span className="font-mono text-xs font-semibold text-[#101B32]">
                    {i.incidentId}
                  </span>
                ),
              },
              {
                key: 'priority',
                label: 'Priority Score',
                render: (i) => (
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={i.priority.level} />
                    <span className="font-mono text-[11px] font-semibold text-slate-600">
                      {i.priority.score}
                    </span>
                  </div>
                ),
              },
              {
                key: 'category',
                label: 'Category',
                render: (i) => (
                  <div>
                    <p className="font-medium text-[#17243A]">{i.category}</p>
                    {i.isPublicAdvisory && (
                      <span className="text-[10px] font-semibold uppercase text-[#20C6D7]">
                        Public Advisory
                      </span>
                    )}
                  </div>
                ),
              },
              {
                key: 'location',
                label: 'Location',
                render: (i) => (
                  <div className="max-w-xs">
                    <p className="truncate font-medium text-[#17243A]">{i.location}</p>
                    {i.latitude != null && (
                      <p className="font-mono text-[11px] text-[#74839A]">
                        {Number(i.latitude).toFixed(4)}, {Number(i.longitude).toFixed(4)}
                      </p>
                    )}
                  </div>
                ),
              },
              {
                key: 'status',
                label: 'Status',
                render: (i) => <StatusBadge status={i.status} />,
              },
              {
                key: 'assignedOfficerName',
                label: 'Assigned Unit',
                render: (i) => (
                  <span className="text-xs text-slate-600">
                    {i.assignedOfficerName || 'Pending Triage'}
                  </span>
                ),
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (i) => (
                  <Button variant="secondary" size="sm" onClick={() => openInspector(i)}>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    {isAdmin ? 'Dispatch / Inspect' : 'Inspect'}
                  </Button>
                ),
              },
            ]}
          />
        </>
      )}

      {/* Submit Incident Modal */}
      <Modal
        open={reportOpen}
        onClose={() => !submitting && setReportOpen(false)}
        title="Report Traffic Incident or Road Hazard"
        size="lg"
      >
        <form onSubmit={handleReportSubmit} className="space-y-4">
          {reportError && (
            <Alert variant="error" title="Submission Failed">
              {reportError}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="inc-cat"
                className="block text-sm font-medium text-slate-800"
              >
                {tLabel('Incident Category *')}
              </label>
              <select
                id="inc-cat"
                value={reportForm.category}
                onChange={(e) =>
                  setReportForm((p) => ({ ...p, category: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {INCIDENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="inc-sev"
                className="block text-sm font-medium text-slate-800"
              >
                {tLabel('Severity Level *')}
              </label>
              <select
                id="inc-sev"
                value={reportForm.severity}
                onChange={(e) =>
                  setReportForm((p) => ({ ...p, severity: e.target.value }))
                }
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {INCIDENT_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <InputField
            id="inc-loc"
            label="Location / Intersection *"
            placeholder="e.g. Park Street Crossing near Metro Gate 2"
            required
            value={reportForm.location}
            onChange={(e) => setReportForm((p) => ({ ...p, location: e.target.value }))}
          />

          {preSubmitDuplicates.length > 0 && (
            <Alert variant="warning" title="Possible Existing Incident Nearby">
              {preSubmitDuplicates.map((match) => {
                const other =
                  match?.primaryIncident?.incidentId === 'DRAFT-PREVIEW'
                    ? match.duplicateCandidate
                    : match.primaryIncident
                if (!other) return null
                return (
                  <span key={other.incidentId || match.pairId} className="block">
                    Existing active report{' '}
                    <strong className="font-mono">{other.incidentId}</strong> ({other.category} at{' '}
                    {other.location} — {other.status}). {match.reasons?.[0] || ''}
                  </span>
                )
              })}
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 items-end">
            <InputField
              id="inc-lat"
              label="Latitude (Optional)"
              type="number"
              step="any"
              placeholder="22.5535"
              value={reportForm.latitude}
              onChange={(e) => setReportForm((p) => ({ ...p, latitude: e.target.value }))}
            />
            <InputField
              id="inc-lng"
              label="Longitude (Optional)"
              type="number"
              step="any"
              placeholder="88.3526"
              value={reportForm.longitude}
              onChange={(e) => setReportForm((p) => ({ ...p, longitude: e.target.value }))}
            />
            <Button type="button" variant="secondary" size="sm" onClick={handleCaptureGps}>
              <Crosshair className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
              {tLabel('Use Device GPS')}
            </Button>
          </div>
          {gpsStatus && <p className="text-xs text-[#74839A]">{gpsStatus}</p>}

          <div className="space-y-1.5">
            <label
              htmlFor="inc-desc"
              className="block text-sm font-medium text-slate-800"
            >
              {tLabel('Description *')}
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              required
              placeholder="Describe blocked lanes, damaged signal hardware, or hazard urgency..."
              value={reportForm.description}
              onChange={(e) =>
                setReportForm((p) => ({ ...p, description: e.target.value }))
              }
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="rounded-md border border-dashed border-slate-300 bg-[#F5F7FB] p-3.5 space-y-1.5">
            <label
              htmlFor="inc-evidence"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#17243A] cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
              Optional Evidence Checksum (Computes SHA-256 metadata; Spark Storage disabled)
            </label>
            <input
              id="inc-evidence"
              type="file"
              accept="image/*"
              onChange={handleEvidenceSelect}
              className="block w-full text-xs text-slate-600"
            />
            {reportForm.evidenceHash && (
              <p className="font-mono text-[11px] text-emerald-700 break-all">
                SHA-256 ({reportForm.evidenceFileName}): {reportForm.evidenceHash}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setReportOpen(false)}
              disabled={submitting}
            >
              {tLabel('Cancel')}
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? tLabel('Submitting...') : tLabel('Submit Incident Report')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Incident Detail, Intelligent Dispatch & Lifecycle Timeline Drawer */}
      <Drawer
        open={Boolean(selectedIncident)}
        onClose={() => !updating && setSelectedIncident(null)}
        title={
          selectedIncident
            ? `Incident ${selectedIncident.incidentId}`
            : 'Incident Details'
        }
        subtitle={selectedIncident?.category}
      >
        {selectedIncident && (
          <div className="space-y-4">
            {updateError && (
              <Alert variant="error" title="Update Failed">
                {updateError}
              </Alert>
            )}

            {/* Core Incident Summary */}
            <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={selectedIncident.status} />
                  <StatusBadge status={selectedIncident.severity} />
                </div>
                <Badge variant="navy">
                  Priority: {selectedIncident.priority?.level} ({selectedIncident.priority?.score}/100)
                </Badge>
              </div>
              <p>
                <strong>Location:</strong> {selectedIncident.location}
              </p>
              <p>
                <strong>Reporter:</strong> {selectedIncident.reporterName} (
                {selectedIncident.reporterRole})
              </p>
              <p>
                <strong>Assigned Unit:</strong>{' '}
                {selectedIncident.assignedOfficerName || 'Unassigned'}
              </p>
              {selectedIncident.evidenceHash && (
                <p className="font-mono text-[11px] break-all">
                  <strong>SHA-256 Ref:</strong> {selectedIncident.evidenceHash}
                </p>
              )}
              <p className="pt-1 text-[#17243A] leading-relaxed">
                {selectedIncident.description}
              </p>
            </div>

            {/* Deterministic Priority Factors */}
            {selectedIncident.priority?.factors?.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
                  Deterministic Priority Factors (Rule-Based)
                </p>
                <ul className="space-y-1 text-xs text-slate-700">
                  {selectedIncident.priority.factors.map((f) => (
                    <li key={f.label} className="flex items-center justify-between gap-2">
                      <span>{f.detail}</span>
                      <span className="font-mono text-[11px] font-semibold text-[#101B2D]">
                        +{f.points}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Admin Intelligent Dispatch & Ranked Officer Recommendations */}
            {isAdmin && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
                    Intelligent Officer Recommendations
                  </p>
                  <Badge variant="neutral">Human Confirmation Required</Badge>
                </div>

                {officerRecommendations.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No active Traffic Officers available in Firestore.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {officerRecommendations.map((rec) => {
                      const isPicked = assignOfficerId === rec.officerId
                      const isTop = topRecommendedOfficerId === rec.officerId
                      return (
                        <button
                          key={rec.officerId}
                          type="button"
                          disabled={rec.conflictOfInterest}
                          onClick={() => setAssignOfficerId(rec.officerId)}
                          className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                            rec.conflictOfInterest
                              ? 'border-red-200 bg-red-50/50 opacity-70 cursor-not-allowed'
                              : isPicked
                                ? 'border-[#101B2D] bg-[#101B2D]/5 ring-1 ring-[#101B2D] cursor-pointer'
                                : 'border-slate-200 bg-white hover:border-slate-400 cursor-pointer'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#101B2D]">
                              {rec.name}{' '}
                              {isTop && (
                                <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                  Top Match
                                </span>
                              )}
                            </span>
                            <Badge
                              variant={
                                rec.conflictOfInterest
                                  ? 'red'
                                  : rec.recommendation === 'Highly Suitable'
                                    ? 'emerald'
                                    : rec.recommendation === 'Suitable'
                                      ? 'navy'
                                      : 'amber'
                              }
                            >
                              {rec.recommendation} ({rec.score})
                            </Badge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                            <span>Availability: {rec.availability}</span>
                            <span>
                              Distance:{' '}
                              {rec.distanceKm != null
                                ? `${rec.distanceKm} km (~${rec.estimatedResponseMin}m)`
                                : 'GPS not shared'}
                            </span>
                            <span>Active Tasks: {rec.currentAssignments}</span>
                          </div>
                          <p className="mt-1 text-[10px] text-slate-500">
                            {rec.reasons.join(' • ')}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                )}

                {isOverridingTopRecommendation && (
                  <div className="space-y-1">
                    <label
                      htmlFor="dispatch-override-reason"
                      className="block text-xs font-medium text-amber-800"
                    >
                      Override Reason Required (Non-top officer selected) *
                    </label>
                    <input
                      id="dispatch-override-reason"
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="e.g. Officer already patrolling adjacent corridor..."
                      className="h-9 w-full rounded-md border border-amber-300 bg-amber-50/40 px-3 text-xs"
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={
                      !assignOfficerId ||
                      updating ||
                      Boolean(selectedRecommendation?.conflictOfInterest)
                    }
                    onClick={handleAssignOfficer}
                  >
                    <UserCheck className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
                    {selectedIncident.assignedOfficerId
                      ? 'Confirm Reassignment'
                      : 'Confirm Dispatch Assignment'}
                  </Button>
                </div>
              </div>
            )}

            {/* Status & Resolution Update */}
            {(isAdmin || isOfficer) && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A]">
                  Status &amp; Resolution Update
                </p>
                <div className="space-y-1.5">
                  <label
                    htmlFor="inc-next-status"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Next Status
                  </label>
                  <select
                    id="inc-next-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    className="h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-xs"
                  >
                    {(isAdmin
                      ? INCIDENT_STATUSES
                      : ['In Progress', 'Resolved']
                    ).map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inc-res-notes"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Resolution / Field Notes
                  </label>
                  <textarea
                    id="inc-res-notes"
                    rows={3}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Add dispatch, repair, or closure summary..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                {isAdmin && (
                  <label
                    htmlFor="inc-public-advisory"
                    className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      id="inc-public-advisory"
                      name="isPublicAdvisory"
                      type="checkbox"
                      checked={publishAdvisory}
                      onChange={(e) => setPublishAdvisory(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    <span>
                      Publish anonymized notice on Public Transparency Portal (no PII)
                    </span>
                  </label>
                )}

                <Button
                  variant="primary"
                  size="sm"
                  disabled={updating}
                  onClick={handleSaveStatusUpdate}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {updating ? tLabel('Saving...') : tLabel('Update Incident Status')}
                </Button>
              </div>
            )}

            {/* Auditable Incident Lifecycle Timeline */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#17243A] flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
                Incident Lifecycle Timeline
              </p>
              <ol className="relative border-l border-slate-200 pl-4 space-y-3">
                {selectedTimeline.map((evt, idx) => (
                  <li key={`${evt.stage}-${idx}`} className="text-xs">
                    <span className="absolute -left-1.5 mt-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#101B2D]" />
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-[#101B2D]">
                        {evt.stage} — {evt.status}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {evt.timestamp}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{evt.detail}</p>
                    <p className="text-[10px] text-slate-400">Actor: {evt.actor}</p>
                  </li>
                ))}
              </ol>
            </div>

            {selectedIncident.resolutionNotes && !isAdmin && !isOfficer && (
              <Alert variant="info" title="Official Resolution Update">
                {selectedIncident.resolutionNotes}
              </Alert>
            )}

            {selectedIncident.category === 'Broken Traffic Signal' && (
              <Alert variant="warning" title="Hardware Report Notice">
                Reported signal hardware outages are logged for manual dispatch and field
                inspection.
              </Alert>
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
