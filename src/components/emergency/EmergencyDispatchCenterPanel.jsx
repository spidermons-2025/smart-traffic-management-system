import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  History,
  MapPin,
  Radio,
  Search,
  Send,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react'
import {
  ACTIVE_EMERGENCY_STATUSES,
  ASSIGNMENT_STATUS,
  ASSIGNMENT_STATUS_LABELS,
  EMERGENCY_PRIORITY_LEVELS,
  EMERGENCY_PRIORITY_RANK,
  EMERGENCY_RESPONSE_ROLES,
  EMERGENCY_STATUS,
  EMERGENCY_STATUS_LABELS,
  OFFICER_AVAILABILITY_BADGE_VARIANTS,
  OFFICER_AVAILABILITY_LABELS,
  OFFICER_AVAILABILITY_STATUS,
} from '../../constants/emergencyConstants'
import {
  computeOfficerWorkloadSnapshot,
  normalizeOfficerAvailability,
  recommendOfficersForEmergency,
} from '../../services/emergencyDispatchEngine'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'

const ASSIGNMENT_BADGE_VARIANT = {
  [ASSIGNMENT_STATUS.PENDING]: 'neutral',
  [ASSIGNMENT_STATUS.OFFERED]: 'amber',
  [ASSIGNMENT_STATUS.ACCEPTED]: 'emerald',
  [ASSIGNMENT_STATUS.REJECTED]: 'red',
  [ASSIGNMENT_STATUS.CANCELLED]: 'neutral',
  [ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED]: 'red',
  [ASSIGNMENT_STATUS.COMPLETED]: 'navy',
}

function formatTs(ts) {
  if (!ts) return '—'
  if (typeof ts?.toDate === 'function') return ts.toDate().toLocaleString()
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? String(ts) : d.toLocaleString()
}

/**
 * Step 5: Emergency Dispatch Center inside Admin Emergency Command Center.
 *
 * Features:
 * - Real Firestore Master Incidents, real Official Management officers, and
 *   real `emergencyAssignments` records (zero fake/mock data).
 * - Queue views: Verified/Awaiting Assignment, Critical & High Priority,
 *   Assigned/Pending Response, Reassignment Required, and full Assignment History.
 * - Search, priority/category filters, priority sorting, and pagination.
 * - Officer Eligibility & Recommendation panel with transparent reasons,
 *   advisory disclaimer, role selection (Lead / Supporting / Senior Supervisor /
 *   Additional Personnel), and supervisor workload-limit override with mandatory reason.
 */
export function EmergencyDispatchCenterPanel({
  incidents = [],
  officers = [],
  assignments = [],
  currentUser = null,
  onRefresh,
  onNotify,
  onInspectIncident,
}) {
  const [queueTab, setQueueTab] = useState('awaiting')
  const [search, setSearch] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sortBy, setSortBy] = useState('priority')
  const [page, setPage] = useState(1)
  const pageSize = 6

  const [selectedIncidentId, setSelectedIncidentId] = useState('')
  const [selectedRole, setSelectedRole] = useState('Lead Traffic Officer')
  const [allowWorkloadOverride, setAllowWorkloadOverride] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')
  const [submittingOfficerId, setSubmittingOfficerId] = useState('')
  const [mutatingAssignmentId, setMutatingAssignmentId] = useState('')

  const canonicalActiveIncidents = useMemo(
    () =>
      incidents.filter(
        (inc) => !inc.mergedInto && ACTIVE_EMERGENCY_STATUSES.includes(inc.status)
      ),
    [incidents]
  )

  const incidentsById = useMemo(
    () =>
      Object.fromEntries(
        incidents.map((inc) => [inc.incidentId || inc.id, inc])
      ),
    [incidents]
  )

  const assignmentsByIncident = useMemo(() => {
    const map = {}
    for (const asn of assignments) {
      if (!map[asn.incidentId]) map[asn.incidentId] = []
      map[asn.incidentId].push(asn)
    }
    return map
  }, [assignments])

  const kpis = useMemo(() => {
    const awaiting = canonicalActiveIncidents.filter((i) =>
      [EMERGENCY_STATUS.VERIFIED, EMERGENCY_STATUS.PENDING_ASSIGNMENT].includes(
        i.status
      )
    ).length
    const critHigh = canonicalActiveIncidents.filter(
      (i) => i.priority === 'critical' || i.priority === 'high'
    ).length
    const pendingOffers = assignments.filter(
      (a) => a.status === ASSIGNMENT_STATUS.OFFERED
    ).length
    const reassignmentNeeded = assignments.filter(
      (a) => a.status === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED
    ).length
    const availableCount = officers.filter(
      (o) =>
        normalizeOfficerAvailability(o) === OFFICER_AVAILABILITY_STATUS.AVAILABLE &&
        String(o.accountStatus || 'active').toLowerCase() === 'active'
    ).length
    const handlingCount = officers.filter(
      (o) =>
        computeOfficerWorkloadSnapshot(o, assignments, incidentsById).activeCount > 0
    ).length

    return {
      awaiting,
      critHigh,
      pendingOffers,
      reassignmentNeeded,
      availableCount,
      handlingCount,
    }
  }, [canonicalActiveIncidents, assignments, officers, incidentsById])

  const categories = useMemo(() => {
    const set = new Set()
    for (const i of canonicalActiveIncidents) {
      if (i.incidentType) set.add(i.incidentType)
    }
    return Array.from(set).sort()
  }, [canonicalActiveIncidents])

  const filteredQueueIncidents = useMemo(() => {
    let base = canonicalActiveIncidents
    if (queueTab === 'awaiting') {
      base = canonicalActiveIncidents.filter((i) =>
        [EMERGENCY_STATUS.VERIFIED, EMERGENCY_STATUS.PENDING_ASSIGNMENT].includes(
          i.status
        )
      )
    } else if (queueTab === 'critical-high') {
      base = canonicalActiveIncidents.filter(
        (i) => i.priority === 'critical' || i.priority === 'high'
      )
    } else if (queueTab === 'assigned') {
      base = canonicalActiveIncidents.filter((i) => {
        const incId = i.incidentId || i.id
        const asns = assignmentsByIncident[incId] || []
        return (
          asns.some((a) =>
            [ASSIGNMENT_STATUS.OFFERED, ASSIGNMENT_STATUS.ACCEPTED].includes(
              a.status
            )
          ) ||
          [
            EMERGENCY_STATUS.ASSIGNED,
            EMERGENCY_STATUS.ACCEPTED,
            EMERGENCY_STATUS.RESPONDING,
            EMERGENCY_STATUS.ON_SCENE,
          ].includes(i.status)
        )
      })
    } else if (queueTab === 'reassignment') {
      base = canonicalActiveIncidents.filter((i) => {
        const incId = i.incidentId || i.id
        const asns = assignmentsByIncident[incId] || []
        return (
          Boolean(i.reassignmentRequired) ||
          asns.some((a) => a.status === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED)
        )
      })
    }

    const q = search.trim().toLowerCase()
    const filtered = base.filter((inc) => {
      if (priorityFilter !== 'all' && inc.priority !== priorityFilter) return false
      if (categoryFilter !== 'all' && inc.incidentType !== categoryFilter) return false
      if (!q) return true
      return (
        String(inc.incidentId || inc.id || '').toLowerCase().includes(q) ||
        String(inc.title || '').toLowerCase().includes(q) ||
        String(inc.address || '').toLowerCase().includes(q) ||
        String(inc.incidentType || '').toLowerCase().includes(q)
      )
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority') {
        const rankDiff =
          (EMERGENCY_PRIORITY_RANK[b.priority] || 0) -
          (EMERGENCY_PRIORITY_RANK[a.priority] || 0)
        if (rankDiff !== 0) return rankDiff
      } else if (sortBy === 'reports') {
        const repDiff = (b.totalReports || 0) - (a.totalReports || 0)
        if (repDiff !== 0) return repDiff
      }
      const aMs = a.createdAt?.toMillis ? a.createdAt.toMillis() : Date.parse(a.createdAt || 0) || 0
      const bMs = b.createdAt?.toMillis ? b.createdAt.toMillis() : Date.parse(b.createdAt || 0) || 0
      return bMs - aMs
    })
  }, [
    canonicalActiveIncidents,
    queueTab,
    assignmentsByIncident,
    search,
    priorityFilter,
    categoryFilter,
    sortBy,
  ])

  const totalPages = Math.max(1, Math.ceil(filteredQueueIncidents.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageIncidents = filteredQueueIncidents.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  )

  const selectedIncident = useMemo(
    () =>
      incidents.find((i) => (i.incidentId || i.id) === selectedIncidentId) ||
      null,
    [incidents, selectedIncidentId]
  )

  const selectedIncidentAssignments = useMemo(() => {
    if (!selectedIncident) return []
    const incId = selectedIncident.incidentId || selectedIncident.id
    return assignmentsByIncident[incId] || []
  }, [selectedIncident, assignmentsByIncident])

  const recommendations = useMemo(() => {
    if (!selectedIncident) return null
    return recommendOfficersForEmergency(selectedIncident, officers, assignments, {
      requiredRole: selectedRole,
      incidentsById,
      allowWorkloadOverride,
    })
  }, [
    selectedIncident,
    officers,
    assignments,
    selectedRole,
    incidentsById,
    allowWorkloadOverride,
  ])

  const handleAssignOfficer = async (officerId) => {
    if (!selectedIncident) return
    const incId = selectedIncident.incidentId || selectedIncident.id
    if (allowWorkloadOverride && overrideReason.trim().length < 5) {
      onNotify?.(
        'error',
        'Please enter a supervisor override reason (at least 5 characters) before assigning an officer at capacity.'
      )
      return
    }
    setSubmittingOfficerId(officerId)
    const idempotencyKey = `${incId}-${officerId}-${selectedRole}-${Date.now()}`
    const res = await emergencyDataService.createEmergencyAssignment(
      {
        incidentId: incId,
        officerId,
        assignedRole: selectedRole,
        overrideWorkloadLimit: allowWorkloadOverride,
        overrideReason: overrideReason.trim(),
        idempotencyKey,
      },
      currentUser
    )
    setSubmittingOfficerId('')
    if (res.success) {
      onNotify?.('success', res.message)
      setOverrideReason('')
      onRefresh?.()
    } else {
      onNotify?.('error', res.error || 'Unable to create assignment offer.')
    }
  }

  const handleLifecycleChange = async (assignmentId, nextStatus, defaultReason) => {
    setMutatingAssignmentId(assignmentId)
    const res = await emergencyDataService.updateAssignmentLifecycle(
      assignmentId,
      nextStatus,
      defaultReason,
      currentUser
    )
    setMutatingAssignmentId('')
    if (res.success) {
      onNotify?.('success', res.message)
      onRefresh?.()
    } else {
      onNotify?.('error', res.error || 'Failed to update assignment status.')
    }
  }

  const canDispatchSelected =
    selectedIncident &&
    ![
      EMERGENCY_STATUS.REPORTED,
      EMERGENCY_STATUS.UNDER_REVIEW,
      EMERGENCY_STATUS.RESOLVED,
      EMERGENCY_STATUS.CLOSED,
      EMERGENCY_STATUS.CANCELLED,
    ].includes(selectedIncident.status) &&
    !selectedIncident.mergedInto

  return (
    <div className="space-y-4">
      <Alert
        variant="warning"
        title="Human-Confirmed Internal Dispatch Only"
      >
        Officers are manually offered assignments by authorized Administrators
        or Department Managers. This console manages internal traffic officers
        and response teams only—it does not dispatch external ambulances, fire
        brigades, or police units.
      </Alert>

      {/* Dispatch KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">
            Verified Awaiting
          </p>
          <p className="mt-1 text-xl font-bold text-[#101B2D]">{kpis.awaiting}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/40 p-3.5">
          <p className="text-[11px] font-semibold uppercase text-red-800">
            Critical &amp; High
          </p>
          <p className="mt-1 text-xl font-bold text-red-700">{kpis.critHigh}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5">
          <p className="text-[11px] font-semibold uppercase text-amber-900">
            Pending Responses
          </p>
          <p className="mt-1 text-xl font-bold text-amber-800">
            {kpis.pendingOffers}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <p className="text-[11px] font-semibold uppercase text-emerald-900">
            Available Officers
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-700">
            {kpis.availableCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">
            Handling Emergencies
          </p>
          <p className="mt-1 text-xl font-bold text-[#101B2D]">
            {kpis.handlingCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5">
          <p className="text-[11px] font-semibold uppercase text-[#64748B]">
            Reassignment Flagged
          </p>
          <p className="mt-1 text-xl font-bold text-red-700">
            {kpis.reassignmentNeeded}
          </p>
        </div>
      </div>

      {/* Queue Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DDE5F0] bg-white p-2.5">
        {[
          { key: 'awaiting', label: 'Verified / Awaiting Assignment', count: kpis.awaiting },
          { key: 'critical-high', label: 'Critical & High Priority', count: kpis.critHigh },
          { key: 'assigned', label: 'Assigned & Pending Response' },
          { key: 'reassignment', label: 'Reassignment Required', count: kpis.reassignmentNeeded },
          { key: 'history', label: 'Assignment History', count: assignments.length },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setQueueTab(tab.key)
              setPage(1)
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              queueTab === tab.key
                ? 'bg-[#101B32] text-white'
                : 'bg-[#F5F7FB] text-[#17243A] hover:bg-slate-200/70'
            }`}
          >
            {tab.label}
            {typeof tab.count === 'number' && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  queueTab === tab.key
                    ? 'bg-[#FFB547] text-[#101B32]'
                    : 'bg-slate-200 text-[#101B2D]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Full Assignment History Tab */}
      {queueTab === 'history' ? (
        <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#101B2D] flex items-center gap-1.5">
                <History className="h-4 w-4 text-[#101B32]" aria-hidden="true" />
                Complete Officer Assignment History (Immutable Audit Trail)
              </h3>
              <p className="text-xs text-[#64748B]">
                Every offer, acceptance, rejection, cancellation, reassignment,
                and completion is preserved permanently in Firestore.
              </p>
            </div>
            <Badge variant="neutral">{assignments.length} Record(s)</Badge>
          </div>

          {assignments.length === 0 ? (
            <EmptyState
              icon={History}
              title="No assignment records yet"
              description="Manual officer assignment offers and responses will appear here once dispatched."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-[#F8FAFC] text-left text-[11px] font-semibold uppercase text-[#64748B]">
                  <tr>
                    <th className="px-3 py-2">Assignment ID</th>
                    <th className="px-3 py-2">Incident</th>
                    <th className="px-3 py-2">Officer</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Offered / Responded</th>
                    <th className="px-3 py-2">Notes / Reasons</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((asn) => (
                    <tr key={asn.assignmentId || asn.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-semibold text-[#101B2D]">
                        {asn.assignmentId || asn.id}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-mono font-semibold text-[#101B2D]">
                          {asn.incidentId}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {asn.incidentType}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[#101B2D]">
                          {asn.officerName}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {asn.officerEmployeeId || asn.officerId} •{' '}
                          {asn.officerDepartment}
                        </p>
                      </td>
                      <td className="px-3 py-2">{asn.assignedRole}</td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={ASSIGNMENT_BADGE_VARIANT[asn.status] || 'neutral'}
                        >
                          {ASSIGNMENT_STATUS_LABELS[asn.status] || asn.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[#475569]">
                        <p>Offered: {formatTs(asn.offeredAt)}</p>
                        {asn.respondedAt && (
                          <p>Responded: {formatTs(asn.respondedAt)}</p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[#475569] max-w-xs">
                        {asn.rejectionReason && (
                          <p className="text-red-700">
                            Rejected: {asn.rejectionReason}
                          </p>
                        )}
                        {asn.reassignmentReason && (
                          <p className="text-amber-800">
                            Reassign: {asn.reassignmentReason}
                          </p>
                        )}
                        {asn.cancellationReason && (
                          <p>Cancelled: {asn.cancellationReason}</p>
                        )}
                        {(asn.overrideWorkloadLimit || asn.workloadOverrideUsed) && (
                          <p className="text-amber-800 font-medium">
                            Workload Override: {asn.overrideReason || asn.workloadOverrideReason}
                          </p>
                        )}
                        {!asn.rejectionReason &&
                          !asn.reassignmentReason &&
                          !asn.cancellationReason &&
                          !(asn.overrideWorkloadLimit || asn.workloadOverrideUsed) &&
                          '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Split Dispatch Workspace: Incident Queue (Left) + Officer Recommendation & Team Console (Right) */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Column: Searchable, Filterable, Paginated Master Incident Queue */}
          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-xl border border-[#DDE5F0] bg-white p-3.5 space-y-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Search incidents by ID, title, category, or address..."
                  className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  aria-label="Filter dispatch queue by priority"
                  value={priorityFilter}
                  onChange={(e) => {
                    setPriorityFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="all">All Priorities</option>
                  {EMERGENCY_PRIORITY_LEVELS.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.label} ({p.level})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter dispatch queue by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value)
                    setPage(1)
                  }}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="all">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Sort dispatch queue"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs"
                >
                  <option value="priority">Sort: Priority (High → Low)</option>
                  <option value="newest">Sort: Newest First</option>
                  <option value="reports">Sort: Most Reports</option>
                </select>
              </div>
            </div>

            {pageIncidents.length === 0 ? (
              <EmptyState
                icon={Radio}
                title="No incidents in this dispatch view"
                description="Verify incoming Master Incidents in Incident Management or adjust your filters to inspect dispatchable emergencies."
              />
            ) : (
              <div className="space-y-2.5">
                {pageIncidents.map((inc) => {
                  const incId = inc.incidentId || inc.id
                  const selected = selectedIncidentId === incId
                  const incAsns = assignmentsByIncident[incId] || []
                  const acceptedCount = incAsns.filter(
                    (a) => a.status === ASSIGNMENT_STATUS.ACCEPTED
                  ).length
                  const offeredCount = incAsns.filter(
                    (a) => a.status === ASSIGNMENT_STATUS.OFFERED
                  ).length
                  const needsReassign =
                    inc.reassignmentRequired ||
                    incAsns.some(
                      (a) => a.status === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED
                    )

                  return (
                    <article
                      key={incId}
                      onClick={() => setSelectedIncidentId(incId)}
                      className={`rounded-xl border p-4 transition-all cursor-pointer ${
                        selected
                          ? 'border-[#101B32] bg-[#F8FAFC] ring-2 ring-[#101B32]/15'
                          : 'border-[#DDE5F0] bg-white hover:border-[#101B32]/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-[#101B2D]">
                            {incId}
                          </span>
                          <EmergencyPriorityBadge
                            priority={inc.priority}
                            showLevel
                          />
                          <Badge variant="navy">
                            {EMERGENCY_STATUS_LABELS[inc.status] || inc.status}
                          </Badge>
                          {needsReassign && (
                            <Badge variant="red">Reassignment Required</Badge>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-emerald-700">
                          {inc.totalReports || 0} report(s)
                        </span>
                      </div>

                      <h4 className="mt-2 text-sm font-semibold text-[#101B2D]">
                        {inc.title || inc.incidentType}
                      </h4>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {inc.address}
                        </span>
                        <span>Category: {inc.incidentType}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                        <span className="text-[#475569]">
                          Team: <strong>{acceptedCount}</strong> accepted •{' '}
                          <strong>{offeredCount}</strong> pending offer(s)
                          {inc.leadOfficerId ? ' • Lead Assigned' : ' • No Lead Yet'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onInspectIncident?.(incId)
                          }}
                          className="font-semibold text-[#101B32] underline cursor-pointer"
                        >
                          Incident Details
                        </button>
                      </div>
                    </article>
                  )
                })}

                {totalPages > 1 && (
                  <div className="flex items-center justify-between rounded-xl border border-[#DDE5F0] bg-white px-4 py-2 text-xs">
                    <span>
                      Page {safePage} of {totalPages} ({filteredQueueIncidents.length})
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-45 cursor-pointer"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded border border-slate-300 px-2.5 py-1 font-semibold disabled:opacity-45 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Officer Recommendation & Manual Assignment Console */}
          <div className="lg:col-span-6 space-y-3">
            {!selectedIncident ? (
              <EmptyState
                icon={UserPlus}
                title="Select a Master Incident to Dispatch"
                description="Click any incident on the left to inspect eligible officers, review workload and proximity recommendations, and send manual assignment offers."
              />
            ) : (
              <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
                <div className="border-b border-slate-100 pb-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#101B2D]">
                        {selectedIncident.incidentId || selectedIncident.id}
                      </span>
                      <EmergencyPriorityBadge
                        priority={selectedIncident.priority}
                        showLevel
                      />
                      <Badge variant="navy">
                        {EMERGENCY_STATUS_LABELS[selectedIncident.status] ||
                          selectedIncident.status}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-[#64748B]">
                      {selectedIncident.totalReports || 0} linked citizen report(s)
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#101B2D]">
                    {selectedIncident.title || selectedIncident.incidentType}
                  </h3>
                  <p className="text-xs text-[#475569]">
                    {selectedIncident.address}
                  </p>
                </div>

                {!canDispatchSelected && (
                  <Alert
                    variant="warning"
                    title="Incident Must Be Verified Before Dispatch"
                  >
                    Only active <strong>Verified</strong> Master Incidents can
                    receive officer assignment offers. Open Incident Details to
                    verify this incident first.
                  </Alert>
                )}

                {/* Role & Workload Override Controls */}
                <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="dispatch-role-select"
                        className="block text-xs font-semibold text-[#101B2D]"
                      >
                        Response Team Role
                      </label>
                      <select
                        id="dispatch-role-select"
                        value={selectedRole}
                        onChange={(e) => setSelectedRole(e.target.value)}
                        className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900"
                      >
                        {EMERGENCY_RESPONSE_ROLES.map((r) => (
                          <option key={r.key} value={r.key}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-end">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#101B2D] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={allowWorkloadOverride}
                          onChange={(e) =>
                            setAllowWorkloadOverride(e.target.checked)
                          }
                          className="h-4 w-4 rounded border-slate-300"
                        />
                        Supervisor Workload-Limit Override
                      </label>
                    </div>
                  </div>

                  {allowWorkloadOverride && (
                    <div className="space-y-1">
                      <label
                        htmlFor="dispatch-override-reason"
                        className="block text-[11px] font-semibold text-amber-900"
                      >
                        Mandatory Override Reason (Logged in Audit Trail)
                      </label>
                      <input
                        id="dispatch-override-reason"
                        type="text"
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                        placeholder="e.g., Critical multi-vehicle collision; all other zone officers busy"
                        className="h-8 w-full rounded-md border border-amber-300 bg-white px-2.5 text-xs text-slate-900"
                      />
                    </div>
                  )}
                </div>

                {/* Advisory Disclaimer */}
                {recommendations && (
                  <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] leading-relaxed text-sky-900">
                    <strong>Advisory Notice:</strong>{' '}
                    {recommendations.advisoryNotice}
                  </p>
                )}

                {/* Recommended Eligible Officers */}
                {recommendations && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#101B2D]">
                        Recommended Eligible Officers (
                        {recommendations.eligibleOfficers.length})
                      </h4>
                      <span className="text-[11px] text-[#64748B]">
                        {recommendations.ineligibleOfficers.length} ineligible
                      </span>
                    </div>

                    {recommendations.allBusyOrUnavailable && (
                      <Alert
                        variant="error"
                        title="No Eligible Officers Currently Available"
                      >
                        All qualified officers are currently busy, off-duty, or
                        at their configured workload limit. This incident remains
                        visible in the queue; enable Supervisor Workload-Limit
                        Override above if urgent intervention is required.
                      </Alert>
                    )}

                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {recommendations.eligibleOfficers.map((cand) => {
                        const isSending = submittingOfficerId === cand.officerId
                        return (
                          <div
                            key={cand.officerId}
                            className="rounded-lg border border-slate-200 bg-white p-3 space-y-2"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-[#101B2D]">
                                    {cand.name}
                                  </span>
                                  {cand.employeeId && (
                                    <span className="font-mono text-[10px] rounded bg-slate-100 px-1.5 py-0.5 text-[#101B2D]">
                                      {cand.employeeId}
                                    </span>
                                  )}
                                  <Badge
                                    variant={
                                      OFFICER_AVAILABILITY_BADGE_VARIANTS[
                                        cand.availabilityStatus
                                      ] || 'neutral'
                                    }
                                  >
                                    {OFFICER_AVAILABILITY_LABELS[
                                      cand.availabilityStatus
                                    ] || cand.availabilityStatus}
                                  </Badge>
                                  <Badge variant="navy">
                                    Score: {cand.score}/100
                                  </Badge>
                                </div>
                                <p className="mt-0.5 text-[11px] text-[#475569]">
                                  {cand.designation} • {cand.department} • Zone:{' '}
                                  {cand.assignedZone || 'Unassigned'}
                                </p>
                              </div>

                              <button
                                type="button"
                                disabled={!canDispatchSelected || isSending}
                                onClick={() => handleAssignOfficer(cand.officerId)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B32] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D2D4F] disabled:opacity-45 cursor-pointer"
                              >
                                <Send
                                  className="h-3 w-3 text-[#FFB547]"
                                  aria-hidden="true"
                                />
                                {isSending ? 'Sending...' : 'Offer Assignment'}
                              </button>
                            </div>

                            <ul className="space-y-0.5 text-[11px] text-[#475569] list-disc pl-4">
                              {cand.reasons.map((r, i) => (
                                <li key={i}>{r}</li>
                              ))}
                            </ul>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Existing Response Team & Assignment History for Selected Incident */}
                <div className="border-t border-slate-100 pt-3 space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#101B2D] flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Incident Response Team &amp; Offers (
                    {selectedIncidentAssignments.length})
                  </h4>

                  {selectedIncidentAssignments.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No assignment offers sent for this incident yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedIncidentAssignments.map((asn) => {
                        const asnId = asn.assignmentId || asn.id
                        const busy = mutatingAssignmentId === asnId
                        return (
                          <div
                            key={asnId}
                            className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#101B2D]">
                                  {asn.officerName}
                                </span>
                                <Badge variant="neutral">{asn.assignedRole}</Badge>
                                <Badge
                                  variant={
                                    ASSIGNMENT_BADGE_VARIANT[asn.status] ||
                                    'neutral'
                                  }
                                >
                                  {ASSIGNMENT_STATUS_LABELS[asn.status] ||
                                    asn.status}
                                </Badge>
                              </div>
                              <span className="font-mono text-[10px] text-[#64748B]">
                                {asnId}
                              </span>
                            </div>

                            {asn.rejectionReason && (
                              <p className="text-[11px] text-red-700">
                                Rejection Reason: {asn.rejectionReason}
                              </p>
                            )}
                            {asn.reassignmentReason && (
                              <p className="text-[11px] text-amber-800">
                                Reassignment Note: {asn.reassignmentReason}
                              </p>
                            )}

                            {/* Supervisor Lifecycle Actions */}
                            {(asn.status === ASSIGNMENT_STATUS.OFFERED ||
                              asn.status === ASSIGNMENT_STATUS.ACCEPTED) && (
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleLifecycleChange(
                                      asnId,
                                      ASSIGNMENT_STATUS.CANCELLED,
                                      'Cancelled by Dispatch Supervisor'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  <XCircle className="h-3 w-3" aria-hidden="true" />
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    handleLifecycleChange(
                                      asnId,
                                      ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
                                      'Supervisor requested officer reassignment'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                                >
                                  <AlertTriangle
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  Flag Reassignment
                                </button>
                                {asn.status === ASSIGNMENT_STATUS.ACCEPTED && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      handleLifecycleChange(
                                        asnId,
                                        ASSIGNMENT_STATUS.COMPLETED,
                                        'Field assignment completed'
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                                  >
                                    <CheckCircle2
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                    Mark Completed
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
