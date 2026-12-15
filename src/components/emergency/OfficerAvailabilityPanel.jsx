import { useMemo, useState } from 'react'
import {
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  MAX_OFFICER_WORKLOAD_LIMIT,
  MIN_OFFICER_WORKLOAD_LIMIT,
  OFFICER_AVAILABILITY_BADGE_VARIANTS,
  OFFICER_AVAILABILITY_LABELS,
  OFFICER_AVAILABILITY_STATUS,
  OFFICER_AVAILABILITY_STATUS_LIST,
} from '../../constants/emergencyConstants'
import {
  classifyOfficerFreshness,
  computeOfficerWorkloadSnapshot,
  normalizeOfficerAvailability,
  resolveOfficerMaxWorkload,
} from '../../services/emergencyDispatchEngine'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'

function formatTimestamp(ts) {
  if (!ts) return 'Never updated'
  if (typeof ts?.toDate === 'function') return ts.toDate().toLocaleString()
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? String(ts) : d.toLocaleString()
}

/**
 * Step 5: Officer Availability & Workload Panel integrated with Official Management.
 * Reads live official profiles from `users/office/users` and live emergency
 * assignments from `emergencyAssignments` — zero duplicate directories or mock officers.
 */
export function OfficerAvailabilityPanel({
  officers = [],
  assignments = [],
  incidentsById = {},
  currentUser = null,
  loading = false,
  onRefresh,
  onNotify,
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const [savingOfficerId, setSavingOfficerId] = useState('')
  const [draftEdits, setDraftEdits] = useState({})
  const pageSize = 8

  const departments = useMemo(() => {
    const set = new Set()
    for (const o of officers) {
      if (o.department) set.add(o.department)
    }
    return Array.from(set).sort()
  }, [officers])

  const enrichedOfficers = useMemo(() => {
    return officers.map((officer) => {
      const uid = officer.uid || officer.id
      const availabilityStatus = normalizeOfficerAvailability(officer)
      const freshness = classifyOfficerFreshness(officer)
      const workload = computeOfficerWorkloadSnapshot(officer, assignments, incidentsById)
      const maxWorkload = resolveOfficerMaxWorkload(officer)
      return {
        ...officer,
        uid,
        availabilityStatus,
        freshness,
        workload,
        maxWorkload,
      }
    })
  }, [officers, assignments, incidentsById])

  const statusCounts = useMemo(() => {
    const counts = Object.fromEntries(
      OFFICER_AVAILABILITY_STATUS_LIST.map((st) => [st, 0])
    )
    for (const o of enrichedOfficers) {
      if (o.availabilityStatus in counts) {
        counts[o.availabilityStatus] += 1
      }
    }
    return counts
  }, [enrichedOfficers])

  const filteredOfficers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return enrichedOfficers.filter((o) => {
      if (statusFilter !== 'ALL' && o.availabilityStatus !== statusFilter) return false
      if (departmentFilter !== 'ALL' && o.department !== departmentFilter) return false
      if (!q) return true
      return (
        String(o.fullName || o.name || '').toLowerCase().includes(q) ||
        String(o.employeeId || o.badgeNumber || '').toLowerCase().includes(q) ||
        String(o.designation || '').toLowerCase().includes(q) ||
        String(o.department || '').toLowerCase().includes(q) ||
        String(o.assignedZone || '').toLowerCase().includes(q)
      )
    })
  }, [enrichedOfficers, search, statusFilter, departmentFilter])

  const totalPages = Math.max(1, Math.ceil(filteredOfficers.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageItems = filteredOfficers.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  )

  const getDraft = (officer) =>
    draftEdits[officer.uid] || {
      availabilityStatus: officer.availabilityStatus,
      maxEmergencyWorkload: officer.maxWorkload,
      availabilityNote: officer.availabilityNote || '',
    }

  const updateDraft = (officer, patch) => {
    setDraftEdits((prev) => ({
      ...prev,
      [officer.uid]: {
        ...getDraft(officer),
        ...patch,
      },
    }))
  }

  const handleSaveOfficerConfig = async (officer) => {
    const draft = getDraft(officer)
    setSavingOfficerId(officer.uid)
    const res = await emergencyDataService.updateOfficerAvailability(
      {
        officerId: officer.uid,
        availabilityStatus: draft.availabilityStatus,
        availabilityNote: draft.availabilityNote,
        maxEmergencyWorkload: Number(draft.maxEmergencyWorkload),
      },
      currentUser
    )
    setSavingOfficerId('')
    if (res.success) {
      onNotify?.('success', res.message)
      setDraftEdits((prev) => {
        const next = { ...prev }
        delete next[officer.uid]
        return next
      })
      onRefresh?.()
    } else {
      onNotify?.('error', res.error || 'Failed to update officer availability.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#101B2D]">
              Officer Availability &amp; Workload Roster
            </h2>
            <p className="text-xs text-[#64748B]">
              Synced directly with Official Management records. Officers are never
              assumed AVAILABLE merely because a browser tab is open—explicit
              availability updates and freshness timestamps are tracked below.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="emerald">
              <UserCheck className="h-3 w-3" aria-hidden="true" />
              {statusCounts[OFFICER_AVAILABILITY_STATUS.AVAILABLE] || 0} Available
            </Badge>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE5F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
          </div>
        </div>

        {/* Status Summary Chips */}
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => {
              setStatusFilter('ALL')
              setPage(1)
            }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
              statusFilter === 'ALL'
                ? 'border-[#101B32] bg-[#101B32] text-white'
                : 'border-slate-200 bg-[#F5F7FB] text-[#17243A]'
            }`}
          >
            All Officials ({enrichedOfficers.length})
          </button>
          {OFFICER_AVAILABILITY_STATUS_LIST.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st)
                setPage(1)
              }}
              className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
                statusFilter === st
                  ? 'border-[#101B32] bg-[#101B32] text-white'
                  : 'border-slate-200 bg-white text-[#17243A] hover:bg-slate-50'
              }`}
            >
              {OFFICER_AVAILABILITY_LABELS[st]}: {statusCounts[st] || 0}
            </button>
          ))}
        </div>

        {/* Search & Department Filter */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-7 relative">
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
              placeholder="Search by Officer Name, Employee ID, Designation, or Traffic Zone..."
              className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-5">
            <select
              aria-label="Filter officers by department"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value)
                setPage(1)
              }}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
            >
              <option value="ALL">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <Alert variant="info" title="Freshness &amp; Reassignment Policy">
        Officers who have not explicitly updated their availability within 45
        minutes are flagged as <strong>Stale</strong>. Switching an assigned
        officer to <strong>OFF_DUTY</strong> or <strong>UNAVAILABLE</strong>{' '}
        automatically flags their active assignments for supervisor reassignment
        while preserving full audit history.
      </Alert>

      {pageItems.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching traffic officials found"
          description="Create or activate official accounts in Official Management, or adjust your search and availability filters."
        />
      ) : (
        <div className="space-y-3">
          {pageItems.map((officer) => {
            const draft = getDraft(officer)
            const isSaving = savingOfficerId === officer.uid
            const hasChanges =
              draft.availabilityStatus !== officer.availabilityStatus ||
              Number(draft.maxEmergencyWorkload) !== officer.maxWorkload ||
              draft.availabilityNote !== (officer.availabilityNote || '')

            return (
              <article
                key={officer.uid}
                className="rounded-xl border border-[#DDE5F0] bg-white p-4 shadow-2xs space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[#101B2D]">
                        {officer.fullName || officer.name}
                      </h3>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#101B2D]">
                        {officer.employeeId || officer.badgeNumber || 'NO-EMP-ID'}
                      </span>
                      <Badge
                        variant={
                          OFFICER_AVAILABILITY_BADGE_VARIANTS[
                            officer.availabilityStatus
                          ] || 'neutral'
                        }
                      >
                        {OFFICER_AVAILABILITY_LABELS[officer.availabilityStatus] ||
                          officer.availabilityStatus}
                      </Badge>
                      <Badge
                        variant={
                          officer.freshness.state === 'FRESH'
                            ? 'emerald'
                            : officer.freshness.state === 'STALE'
                              ? 'amber'
                              : 'neutral'
                        }
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {officer.freshness.label}
                      </Badge>
                      {officer.accountStatus && officer.accountStatus !== 'active' && (
                        <Badge variant="red">Account: {officer.accountStatus}</Badge>
                      )}
                    </div>

                    <p className="text-xs text-[#475569]">
                      <strong>{officer.designation || 'Traffic Official'}</strong> •{' '}
                      {officer.department || 'Traffic Enforcement'} • Zone:{' '}
                      <strong>{officer.assignedZone || 'Unassigned'}</strong>
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Last availability check-in:{' '}
                      {formatTimestamp(officer.availabilityUpdatedAt)}
                      {officer.availabilityNote
                        ? ` • Note: "${officer.availabilityNote}"`
                        : ''}
                    </p>
                  </div>

                  {/* Live Workload Meter */}
                  <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs min-w-[210px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#101B2D]">
                        Active Workload
                      </span>
                      <span
                        className={`font-mono font-bold ${
                          officer.workload.atCapacity
                            ? 'text-red-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {officer.workload.activeCount} / {officer.workload.maxWorkload}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          officer.workload.atCapacity
                            ? 'bg-red-600'
                            : 'bg-emerald-600'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (officer.workload.activeCount /
                                Math.max(1, officer.workload.maxWorkload)) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#64748B]">
                      Lead: <strong>{officer.workload.leadCount}</strong> • Support:{' '}
                      <strong>{officer.workload.supportingCount}</strong> • Offers:{' '}
                      <strong>{officer.workload.pendingOfferCount}</strong>
                    </p>
                    {(officer.workload.activePriorities.critical > 0 ||
                      officer.workload.activePriorities.high > 0) && (
                      <p className="mt-0.5 text-[11px] text-red-700 font-medium">
                        Active P1/P2: {officer.workload.activePriorities.critical}{' '}
                        Critical, {officer.workload.activePriorities.high} High
                      </p>
                    )}
                  </div>
                </div>

                {/* Supervisor Availability & Workload Limit Controls */}
                <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`avail-${officer.uid}`}
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Supervisor Status Update
                    </label>
                    <select
                      id={`avail-${officer.uid}`}
                      value={draft.availabilityStatus}
                      onChange={(e) =>
                        updateDraft(officer, { availabilityStatus: e.target.value })
                      }
                      className="h-8 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                    >
                      {OFFICER_AVAILABILITY_STATUS_LIST.map((st) => (
                        <option key={st} value={st}>
                          {OFFICER_AVAILABILITY_LABELS[st]} ({st})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`limit-${officer.uid}`}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475569]"
                    >
                      <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                      Max Workload ({MIN_OFFICER_WORKLOAD_LIMIT}–
                      {MAX_OFFICER_WORKLOAD_LIMIT})
                    </label>
                    <input
                      id={`limit-${officer.uid}`}
                      type="number"
                      min={MIN_OFFICER_WORKLOAD_LIMIT}
                      max={MAX_OFFICER_WORKLOAD_LIMIT}
                      value={draft.maxEmergencyWorkload}
                      onChange={(e) =>
                        updateDraft(officer, {
                          maxEmergencyWorkload: Number(e.target.value),
                        })
                      }
                      className="h-8 w-24 rounded-md border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
                    />
                  </div>

                  <div className="flex-1 min-w-[180px] space-y-1">
                    <label
                      htmlFor={`note-${officer.uid}`}
                      className="block text-[11px] font-semibold text-[#475569]"
                    >
                      Operational Note (Optional)
                    </label>
                    <input
                      id={`note-${officer.uid}`}
                      type="text"
                      value={draft.availabilityNote}
                      onChange={(e) =>
                        updateDraft(officer, { availabilityNote: e.target.value })
                      }
                      placeholder="Shift handover, corridor assignment, etc."
                      className="h-8 w-full rounded-md border border-slate-300 px-2.5 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={isSaving || !hasChanges}
                    onClick={() => handleSaveOfficerConfig(officer)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#101B32] px-3 text-xs font-semibold text-white hover:bg-[#1D2D4F] disabled:opacity-45 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
                    {isSaving ? 'Saving...' : 'Save Update'}
                  </button>
                </div>
              </article>
            )
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-[#DDE5F0] bg-white px-4 py-2.5 text-xs text-[#475569]">
              <span>
                Page {safePage} of {totalPages} ({filteredOfficers.length}{' '}
                officials)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
