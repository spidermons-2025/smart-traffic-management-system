import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCheck2,
  Filter,
  History,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import {
  buildCitizenResponseTimeline,
  canApproveOrCloseIncident,
  RESOLUTION_APPROVAL_STATUS,
  toEpochMs,
} from '../../services/emergencyTrackingEngine'
import { Badge } from '../ui/Badge'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

const PAGE_SIZE = 10

function formatTs(ts) {
  const ms = toEpochMs(ts)
  return ms ? new Date(ms).toLocaleString() : '—'
}

export function EmergencyResponseHistoryPanel({
  incidents = [],
  reports = [],
  assignments = [],
  currentUser = null,
  onRefresh,
  onNotify,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [officerFilter, setOfficerFilter] = useState('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const [selectedIncidentId, setSelectedIncidentId] = useState('')
  const [auditLogs, setAuditLogs] = useState([])
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [reviewNotes, setReviewNotes] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)

  const canApprove = canApproveOrCloseIncident(
    currentUser?.staffRole || currentUser?.role
  )

  const categories = useMemo(
    () => [...new Set(incidents.map((i) => i.category).filter(Boolean))],
    [incidents]
  )
  const officers = useMemo(
    () =>
      [
        ...new Set(
          assignments.map((a) => a.officerName || a.officerId).filter(Boolean)
        ),
      ],
    [assignments]
  )

  const reportsByIncidentId = useMemo(() => {
    const map = {}
    reports.forEach((r) => {
      if (!r.masterIncidentId) return
      if (!map[r.masterIncidentId]) map[r.masterIncidentId] = []
      map[r.masterIncidentId].push(r)
    })
    return map
  }, [reports])

  const assignmentsByIncidentId = useMemo(() => {
    const map = {}
    assignments.forEach((a) => {
      if (!a.incidentId) return
      if (!map[a.incidentId]) map[a.incidentId] = []
      map[a.incidentId].push(a)
    })
    return map
  }, [assignments])

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const fromMs = dateFrom ? Date.parse(dateFrom) : null
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59`) : null

    return incidents.filter((inc) => {
      const incReports = reportsByIncidentId[inc.id] || []
      const incAssignments = assignmentsByIncidentId[inc.id] || []

      if (q) {
        const matchesInc = String(inc.id || '').toLowerCase().includes(q)
        const matchesReport = incReports.some((r) =>
          String(r.id || '').toLowerCase().includes(q)
        )
        if (!matchesInc && !matchesReport) return false
      }

      if (categoryFilter !== 'ALL' && inc.category !== categoryFilter) return false
      if (
        priorityFilter !== 'ALL' &&
        String(inc.priority || '').toLowerCase() !== priorityFilter.toLowerCase()
      ) {
        return false
      }
      if (
        statusFilter !== 'ALL' &&
        String(inc.status || '').toUpperCase() !== statusFilter
      ) {
        return false
      }
      if (officerFilter !== 'ALL') {
        const hasOfficer =
          (inc.assignedOfficerName || inc.assignedOfficerId) === officerFilter ||
          incAssignments.some((a) => (a.officerName || a.officerId) === officerFilter)
        if (!hasOfficer) return false
      }

      const createdMs = toEpochMs(inc.createdAt)
      if (fromMs && createdMs && createdMs < fromMs) return false
      if (toMs && createdMs && createdMs > toMs) return false

      return true
    })
  }, [
    incidents,
    reportsByIncidentId,
    assignmentsByIncidentId,
    searchQuery,
    categoryFilter,
    priorityFilter,
    statusFilter,
    officerFilter,
    dateFrom,
    dateTo,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedIncidents = filteredIncidents.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )

  const selectedIncident = useMemo(
    () =>
      filteredIncidents.find((i) => i.id === selectedIncidentId) ||
      paginatedIncidents[0] ||
      null,
    [filteredIncidents, paginatedIncidents, selectedIncidentId]
  )

  const handleSelectIncident = async (incId) => {
    setSelectedIncidentId(incId)
    setLoadingLogs(true)
    try {
      const logs = await emergencyDataService.getAuditLogsForIncident(
        incId,
        currentUser
      )
      setAuditLogs(
        [...logs].sort((a, b) => (toEpochMs(a.timestamp) || 0) - (toEpochMs(b.timestamp) || 0))
      )
    } catch {
      setAuditLogs([])
    } finally {
      setLoadingLogs(false)
    }
  }

  const handleReviewDecision = async (decision) => {
    if (!selectedIncident) return
    setSubmittingReview(true)
    try {
      const res = await emergencyDataService.reviewIncidentResolution(
        {
          incidentId: selectedIncident.id,
          decision,
          reviewNotes,
        },
        currentUser
      )
      if (!res.success) {
        onNotify?.({ type: 'error', title: 'Review Failed', message: res.error })
      } else {
        onNotify?.({
          type: 'success',
          title: 'Resolution Reviewed',
          message: `Incident ${selectedIncident.id} updated (${decision}).`,
        })
        setReviewNotes('')
        onRefresh?.()
        await handleSelectIncident(selectedIncident.id)
      }
    } finally {
      setSubmittingReview(false)
    }
  }

  const selectedReports = selectedIncident
    ? reportsByIncidentId[selectedIncident.id] || []
    : []
  const selectedAssignments = selectedIncident
    ? assignmentsByIncidentId[selectedIncident.id] || []
    : []
  const selectedTimeline = selectedIncident
    ? buildCitizenResponseTimeline(
        selectedIncident,
        selectedReports[0] || null,
        selectedAssignments
      )
    : []

  return (
    <div className="space-y-4">
      {/* Header & Filters */}
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#101B2D]" />
            <h2 className="text-base font-semibold text-[#101B2D]">
              Response History & Incident Timeline
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {filteredIncidents.length} matching incident record(s)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              placeholder="Search Incident ID or Report ID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value)
              setPage(1)
            }}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value)
              setPage(1)
            }}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Final/Current Statuses</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="ON_SCENE">On Scene</option>
            <option value="RESPONDING">Responding</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={officerFilter}
            onChange={(e) => {
              setOfficerFilter(e.target.value)
              setPage(1)
            }}
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">All Officers</option>
            {officers.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value)
              setPage(1)
            }}
            aria-label="Date from"
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value)
              setPage(1)
            }}
            aria-label="Date to"
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5"
          />
        </div>
      </div>

      {/* Split List + Timeline Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Paginated Incident List */}
        <div className="rounded-xl border border-[#DDE5F0] bg-white overflow-hidden flex flex-col">
          <div className="divide-y divide-slate-100 flex-1 max-h-[520px] overflow-y-auto">
            {paginatedIncidents.map((inc) => (
              <button
                key={inc.id}
                type="button"
                onClick={() => handleSelectIncident(inc.id)}
                className={`w-full text-left p-3.5 transition-colors ${
                  selectedIncident?.id === inc.id
                    ? 'bg-blue-50/70 border-l-4 border-l-[#101B2D]'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#101B2D]">
                    {inc.id}
                  </span>
                  <EmergencyPriorityBadge priority={inc.priority} />
                </div>
                <p className="text-xs font-medium text-slate-800 mt-1">
                  {inc.title || inc.category}
                </p>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500">
                  <span>{inc.status}</span>
                  <span>{formatTs(inc.createdAt)}</span>
                </div>
              </button>
            ))}
            {paginatedIncidents.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">
                No incident history matches your filters.
              </p>
            )}
          </div>

          {/* Pagination */}
          <div className="px-3 py-2 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Page {safePage} of {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded border border-slate-200 bg-white disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded border border-slate-200 bg-white disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Chronological Timeline & Resolution Review */}
        <div className="lg:col-span-2 rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-5">
          {!selectedIncident ? (
            <p className="text-xs text-slate-500 py-12 text-center">
              Select an incident to view its full chronological response history.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#101B2D]">
                      {selectedIncident.id}
                    </span>
                    <Badge variant="navy">{selectedIncident.status}</Badge>
                    <EmergencyPriorityBadge priority={selectedIncident.priority} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Linked Citizen Reports:{' '}
                    <span className="font-mono">
                      {selectedReports.map((r) => r.id).join(', ') || '—'}
                    </span>
                  </p>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <p>Created: {formatTs(selectedIncident.createdAt)}</p>
                  {selectedIncident.verifiedAt && (
                    <p>Verified: {formatTs(selectedIncident.verifiedAt)}</p>
                  )}
                  {selectedIncident.closedAt && (
                    <p>Closed: {formatTs(selectedIncident.closedAt)}</p>
                  )}
                </div>
              </div>

              {/* Resolution Submission & Supervisor Approval */}
              {selectedIncident.resolutionSubmittedAt && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#101B2D] flex items-center gap-1.5">
                      <FileCheck2 className="w-4 h-4 text-emerald-600" />
                      Submitted Resolution Details
                    </span>
                    <Badge
                      variant={
                        selectedIncident.resolutionApprovalStatus ===
                        RESOLUTION_APPROVAL_STATUS.APPROVED
                          ? 'emerald'
                          : selectedIncident.resolutionApprovalStatus ===
                              RESOLUTION_APPROVAL_STATUS.REJECTED
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {selectedIncident.resolutionApprovalStatus || 'PENDING_REVIEW'}
                    </Badge>
                  </div>
                  <p>
                    <strong>Category:</strong> {selectedIncident.resolutionCategory || '—'}
                  </p>
                  <p>
                    <strong>Work Performed:</strong>{' '}
                    {selectedIncident.resolutionWorkPerformed || '—'}
                  </p>
                  <p>
                    <strong>Action Taken:</strong>{' '}
                    {selectedIncident.resolutionActionTaken || '—'}
                  </p>
                  {selectedIncident.resolutionNotes && (
                    <p>
                      <strong>Notes:</strong> {selectedIncident.resolutionNotes}
                    </p>
                  )}

                  {canApprove && selectedIncident.status !== 'CLOSED' && (
                    <div className="pt-2 border-t border-slate-200 space-y-2">
                      <textarea
                        rows={2}
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="Supervisor review notes..."
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submittingReview}
                          onClick={() => handleReviewDecision('APPROVE_AND_CLOSE')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Approve & Close Incident
                        </button>
                        <button
                          type="button"
                          disabled={submittingReview}
                          onClick={() => handleReviewDecision('REQUEST_INFO')}
                          className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 font-medium hover:bg-amber-100"
                        >
                          Request Info
                        </button>
                        <button
                          type="button"
                          disabled={submittingReview}
                          onClick={() => handleReviewDecision('REJECT_COMPLETION')}
                          className="px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 text-red-700 font-medium hover:bg-red-100 flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject Completion
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Chronological Response Milestones */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Chronological Response Milestones
                </h4>
                <div className="space-y-2">
                  {selectedTimeline.map((m) => (
                    <div
                      key={m.key}
                      className="flex items-start gap-2.5 text-xs p-2.5 rounded-lg border border-slate-100 bg-slate-50/50"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{m.title}</span>
                          <span className="text-[11px] text-slate-400">
                            {formatTs(m.timestamp)}
                          </span>
                        </div>
                        <p className="text-slate-600 mt-0.5">{m.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Immutable Audit Trail */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Audit Trail ({auditLogs.length})
                </h4>
                {loadingLogs ? (
                  <p className="text-xs text-slate-400">Loading audit events...</p>
                ) : auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Select an incident row to load its append-only audit history.
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
                    {auditLogs.map((log) => (
                      <div key={log.id} className="px-3 py-2 text-xs flex justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-800">{log.action}</span>
                          {log.newValue && (
                            <span className="text-slate-500 ml-1.5">
                              ({log.previousValue || '—'} → {log.newValue})
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {formatTs(log.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
