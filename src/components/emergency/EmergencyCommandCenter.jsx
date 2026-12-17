import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  ClipboardList,
  Clock,
  ExternalLink,
  Eye,
  GitMerge,
  History,
  Inbox,
  LayoutDashboard,
  Map as MapIcon,
  MapPin,
  Radio,
  RefreshCw,
  Siren,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  ACTIVE_EMERGENCY_STATUSES,
  ASSIGNMENT_STATUS,
  DUPLICATE_MATCH_STATUS,
  EMERGENCY_COMMAND_SECTIONS,
  EMERGENCY_DUPLICATE_REVIEW_SECTION,
  EMERGENCY_LIFECYCLE_STAGES,
  EMERGENCY_OVERVIEW_METRIC_SPECS,
  EMERGENCY_PRIORITY_LEVELS,
  EMERGENCY_STATUS,
  EMERGENCY_STATUS_LABELS,
  OFFICER_AVAILABILITY_STATUS,
} from '../../constants/emergencyConstants'
import { normalizeOfficerAvailability } from '../../services/emergencyDispatchEngine'
import { adminGovernanceService } from '../../services/providers/firebase/adminGovernanceService'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { buildGoogleMapsUrl, hasExactCoordinates } from '../../utils/mapLinks'
import { StatCard } from '../dashboard/StatCard'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { GeminiTrafficAssistantCard } from '../common/GeminiTrafficAssistantCard'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'
import { DuplicateReviewQueuePanel } from './DuplicateReviewQueuePanel'
import { EmergencyDispatchCenterPanel } from './EmergencyDispatchCenterPanel'
import { EmergencyLiveMapPanel } from './EmergencyLiveMapPanel'
import { EmergencyPriorityBadge } from './EmergencyPriorityBadge'
import { EmergencyResponseHistoryPanel } from './EmergencyResponseHistoryPanel'
import { MasterIncidentDetailsModal } from './MasterIncidentDetailsModal'
import { OfficerAvailabilityPanel } from './OfficerAvailabilityPanel'

const SECTION_ICONS = {
  overview: LayoutDashboard,
  incoming: Inbox,
  'duplicate-review': GitMerge,
  active: Siren,
  incidents: ClipboardList,
  dispatch: Radio,
  officers: Users,
  map: MapIcon,
  history: History,
}

const METRIC_ICONS = {
  totalActiveIncidents: Activity,
  incomingReports: Inbox,
  criticalEmergencies: AlertOctagon,
  pendingAssignments: Clock,
  availableOfficers: UserCheck,
  resolvedIncidents: CheckCircle2,
}

function formatTs(ts) {
  if (!ts) return '—'
  if (typeof ts?.toDate === 'function') return ts.toDate().toLocaleString()
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? String(ts) : d.toLocaleString()
}

/**
 * Dedicated Admin Module C: Emergency Management — Emergency Command Center.
 *
 * Step 4 Integration:
 * - Connects live Firestore Master Incidents (`emergencyIncidents`) and
 *   individual Citizen Reports (`emergencyReports`).
 * - Displays consolidated Master Incidents with linked report counts (`totalReports`)
 *   instead of raw duplicate dispatch rows.
 * - Integrates the Admin "Duplicate Review Queue" for medium-confidence matches,
 *   plus Master Incident inspection, manual merges, and incorrect link correction.
 * - Preserves strict Manual Dispatch Only policy (zero automatic officer dispatch).
 */
export function EmergencyCommandCenter({
  activeTab = 'overview',
  onSelectTab,
  currentUser = null,
  onNotify,
}) {
  const allNavSections = useMemo(
    () => [
      EMERGENCY_COMMAND_SECTIONS[0],
      EMERGENCY_COMMAND_SECTIONS[1],
      EMERGENCY_DUPLICATE_REVIEW_SECTION,
      ...EMERGENCY_COMMAND_SECTIONS.slice(2),
    ],
    []
  )

  const safeTab = allNavSections.some((s) => s.key === activeTab)
    ? activeTab
    : 'overview'

  const [priorityFilter, setPriorityFilter] = useState('all')
  const [incidents, setIncidents] = useState([])
  const [reports, setReports] = useState([])
  const [officers, setOfficers] = useState([])
  const [assignments, setAssignments] = useState([])
  const [officerLocations, setOfficerLocations] = useState([])
  const [connectionState, setConnectionState] = useState('live')
  const [lastUpdatedAt, setLastUpdatedAt] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [selectedIncidentId, setSelectedIncidentId] = useState('')
  const [refreshTick, setRefreshTick] = useState(0)

  const loadEmergencyData = useCallback(() => {
    setLoading(true)
    setRefreshTick((t) => t + 1)
  }, [])

  useEffect(() => {
    if (!currentUser?.uid) return
    let active = true
    Promise.all([
      emergencyDataService.getAllEmergencyReports(currentUser),
      adminGovernanceService.getStaffDirectory({ includeAdmins: false }).catch(() => []),
    ])
      .then(([fetchedReports, fetchedOfficers]) => {
        if (!active) return
        setReports(fetchedReports)
        setOfficers(fetchedOfficers)
        setLoadError('')
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setLoadError(err?.message || 'Unable to load emergency records from Firestore.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [currentUser, refreshTick])

  useEffect(() => {
    if (!currentUser?.uid) return () => {}
    const unsubCmd = emergencyDataService.subscribeToEmergencyCommandCenter(currentUser, {
      onData: ({ incidents: liveInc, assignments: liveAsn, lastUpdatedAt: ts, connectionState: conn }) => {
        if (Array.isArray(liveInc)) setIncidents(liveInc)
        if (Array.isArray(liveAsn)) setAssignments(liveAsn)
        setConnectionState(conn || 'live')
        setLastUpdatedAt(ts || new Date().toISOString())
      },
      onError: () => {
        setConnectionState('unavailable')
      },
    })
    const unsubLoc = emergencyDataService.subscribeToOfficerOperationalLocations(currentUser, {
      onData: (locs) => setOfficerLocations(locs),
    })
    return () => {
      if (typeof unsubCmd === 'function') unsubCmd()
      if (typeof unsubLoc === 'function') unsubLoc()
    }
  }, [currentUser])

  // Canonical (non-merged) Master Incidents
  const canonicalIncidents = useMemo(
    () => incidents.filter((inc) => !inc.mergedInto),
    [incidents]
  )

  const activeIncidents = useMemo(
    () =>
      canonicalIncidents.filter((inc) =>
        ACTIVE_EMERGENCY_STATUSES.includes(inc.status)
      ),
    [canonicalIncidents]
  )

  const incomingIncidents = useMemo(
    () =>
      canonicalIncidents.filter((inc) =>
        [EMERGENCY_STATUS.REPORTED, EMERGENCY_STATUS.UNDER_REVIEW].includes(
          inc.status
        )
      ),
    [canonicalIncidents]
  )

  const duplicateReviewQueue = useMemo(
    () =>
      reports.filter(
        (r) => r.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE
      ),
    [reports]
  )

  const filterByPriority = useCallback(
    (list) => {
      if (priorityFilter === 'all') return list
      return list.filter((item) => item.priority === priorityFilter)
    },
    [priorityFilter]
  )

  const incidentsById = useMemo(
    () =>
      Object.fromEntries(
        incidents.map((inc) => [inc.incidentId || inc.id, inc])
      ),
    [incidents]
  )

  const metrics = useMemo(() => {
    const criticalActive = activeIncidents.filter((i) => i.priority === 'critical').length
    const pendingAssign = activeIncidents.filter((i) =>
      [EMERGENCY_STATUS.VERIFIED, EMERGENCY_STATUS.PENDING_ASSIGNMENT].includes(
        i.status
      )
    ).length
    const pendingOffers = assignments.filter(
      (a) => a.status === ASSIGNMENT_STATUS.OFFERED
    ).length
    const availableCount = officers.filter(
      (o) =>
        normalizeOfficerAvailability(o) === OFFICER_AVAILABILITY_STATUS.AVAILABLE &&
        String(o.accountStatus || 'active').toLowerCase() === 'active'
    ).length
    const resolvedCount = canonicalIncidents.filter((i) =>
      [EMERGENCY_STATUS.RESOLVED, EMERGENCY_STATUS.CLOSED].includes(i.status)
    ).length
    return {
      totalActiveIncidents: activeIncidents.length,
      incomingReports: reports.length,
      criticalEmergencies: criticalActive,
      pendingAssignments: pendingAssign + pendingOffers,
      availableOfficers: availableCount,
      resolvedIncidents: resolvedCount,
    }
  }, [activeIncidents, canonicalIncidents, reports.length, assignments, officers])

  const selectedIncident = useMemo(
    () =>
      incidents.find(
        (i) => (i.incidentId || i.id) === selectedIncidentId
      ) || null,
    [incidents, selectedIncidentId]
  )

  const handleReviewDecision = async (decisionPayload) => {
    const res = await emergencyDataService.reviewDuplicateReport(
      decisionPayload,
      currentUser
    )
    if (res.success) {
      onNotify?.('success', res.message)
      await loadEmergencyData()
    } else {
      onNotify?.('error', res.error || 'Failed to apply duplicate review decision.')
    }
  }

  const handleScanDuplicates = async () => {
    const res = await emergencyDataService.scanActiveReportsForDuplicates(currentUser)
    if (res.success) {
      onNotify?.('info', res.message)
      await loadEmergencyData()
    } else {
      onNotify?.('error', res.error || 'Duplicate scan failed.')
    }
  }

  const activeSectionMeta =
    allNavSections.find((s) => s.key === safeTab) || allNavSections[0]

  const renderPriorityFilterBar = (ariaLabel) => (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-[#DDE5F0] bg-white px-4 py-3"
      role="group"
      aria-label={ariaLabel}
    >
      <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mr-1">
        Priority Filter:
      </span>
      <button
        type="button"
        onClick={() => setPriorityFilter('all')}
        className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
          priorityFilter === 'all'
            ? 'border-[#101B32] bg-[#101B32] text-white'
            : 'border-slate-200 bg-[#F5F7FB] text-[#17243A] hover:bg-slate-200/70'
        }`}
      >
        All Priorities
      </button>
      {EMERGENCY_PRIORITY_LEVELS.map((level) => {
        const selected = priorityFilter === level.key
        return (
          <button
            key={level.key}
            type="button"
            onClick={() => setPriorityFilter(level.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all cursor-pointer ${
              selected
                ? 'ring-2 ring-[#101B32]/25 ' + level.badgeClass
                : 'border-slate-200 bg-white text-[#17243A] hover:bg-slate-50'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${level.dotClass}`}
              aria-hidden="true"
            />
            {level.label}
          </button>
        )
      })}
    </div>
  )

  const renderIncidentList = (list, emptyTitle, emptyDescription) => {
    if (list.length === 0) {
      return (
        <EmptyState
          icon={Siren}
          title={emptyTitle}
          description={emptyDescription}
        />
      )
    }

    return (
      <div className="space-y-3">
        {list.map((inc) => {
          const incId = inc.incidentId || inc.id
          const hasReviewPending = duplicateReviewQueue.some(
            (r) =>
              r.incidentId === incId ||
              (Array.isArray(r.candidateIncidentIds) &&
                r.candidateIncidentIds.includes(incId))
          )
          return (
            <article
              key={incId}
              className="rounded-xl border border-[#DDE5F0] bg-white p-4 shadow-2xs transition-colors hover:border-[#101B32]/30"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#101B2D]">
                      {incId}
                    </span>
                    <EmergencyPriorityBadge priority={inc.priority} showLevel />
                    <Badge variant="navy">
                      {EMERGENCY_STATUS_LABELS[inc.status] || inc.status}
                    </Badge>
                    <Badge variant="emerald">
                      {inc.totalReports || 0}{' '}
                      {(inc.totalReports || 0) === 1 ? 'Report' : 'Reports'}
                    </Badge>
                    {inc.mergedInto && (
                      <Badge variant="amber">Merged into {inc.mergedInto}</Badge>
                    )}
                    {hasReviewPending && (
                      <Badge variant="amber">Possible Duplicate Flagged</Badge>
                    )}
                  </div>

                  <h3 className="text-sm font-semibold text-[#101B2D]">
                    {inc.title || inc.incidentType}
                  </h3>
                  <p className="text-xs leading-relaxed text-[#475569] line-clamp-2">
                    {inc.description}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {inc.address}
                    </span>
                    {(() => {
                      const incMapUrl = buildGoogleMapsUrl({
                        record: inc,
                        address: inc.address,
                      })
                      if (!incMapUrl) return null
                      const exactGps = hasExactCoordinates({
                        record: inc,
                        text: inc.address,
                      })
                      return (
                        <a
                          href={incMapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          {exactGps ? 'Open GPS in Map' : 'Open in Map'}
                        </a>
                      )
                    })()}
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {formatTs(inc.firstReportedAt || inc.createdAt)}
                    </span>
                    <span>Category: {inc.incidentType}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedIncidentId(incId)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#101B32] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D2D4F] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
                    Inspect &amp; Manage
                  </button>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Module C • Emergency Management"
        title="Emergency Command Center"
        description="Consolidated Master Incident command workspace with Smart Duplicate Detection, Admin Duplicate Review Queue, manual incident merging, and linked Citizen Report inspection."
        badges={
          <>
            <Badge variant="navy">
              <Siren className="h-3 w-3 text-[#FFB547]" aria-hidden="true" />
              Command Center
            </Badge>
            {loading && !lastUpdatedAt ? (
              <Badge variant="neutral">Checking Firestore Sync...</Badge>
            ) : loadError || connectionState === 'unavailable' ? (
              <Badge variant="red">Firestore Sync Failed</Badge>
            ) : connectionState === 'delayed' ? (
              <Badge variant="amber">Firestore Sync Delayed</Badge>
            ) : (
              <Badge variant="emerald">Firestore Live • Smart Deduplication</Badge>
            )}
            <Badge variant="neutral">Manual Dispatch Only</Badge>
          </>
        }
        actions={
          currentUser?.uid ? (
            <button
              type="button"
              onClick={loadEmergencyData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE5F0] bg-white px-3 py-2 text-xs font-semibold text-[#101B2D] hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {loading ? 'Refreshing...' : 'Refresh Live Feed'}
            </button>
          ) : null
        }
      />

      {loadError && (
        <Alert variant="error" title="Firestore Sync Warning">
          {loadError}
        </Alert>
      )}

      {/* Command Center Navigation (8 Core Sections + Step 4 Duplicate Review Queue) */}
      <nav
        aria-label="Emergency Command Center sections"
        className="rounded-xl border border-[#DDE5F0] bg-white p-2.5 shadow-2xs"
      >
        <div className="flex flex-wrap gap-1.5">
          {allNavSections.map((section) => {
            const Icon = SECTION_ICONS[section.key] || LayoutDashboard
            const active = safeTab === section.key
            const showQueueCount =
              section.key === 'duplicate-review' && duplicateReviewQueue.length > 0
            return (
              <button
                key={section.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab?.(section.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#101B32] text-white shadow-xs'
                    : 'bg-[#F5F7FB] text-[#17243A] hover:bg-slate-200/70'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    active ? 'text-[#FFB547]' : 'text-[#182A46]'
                  }`}
                  aria-hidden="true"
                />
                <span>{section.label}</span>
                {showQueueCount && (
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {duplicateReviewQueue.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </nav>

      {/* 1. Emergency Overview */}
      {safeTab === 'overview' && (
        <div className="space-y-6">
          {duplicateReviewQueue.length > 0 && (
            <Alert
              variant="warning"
              title={`${duplicateReviewQueue.length} Possible Duplicate Report(s) Awaiting Admin Review`}
            >
              Medium-confidence duplicate matches remain visible in Active
              Incidents and require your confirmation in the{' '}
              <button
                type="button"
                onClick={() => onSelectTab?.('duplicate-review')}
                className="font-semibold underline cursor-pointer"
              >
                Duplicate Review Queue
              </button>
              .
            </Alert>
          )}

          {/* 6 Required Emergency Overview Summary Cards */}
          <section aria-label="Emergency Overview Summary Cards">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {EMERGENCY_OVERVIEW_METRIC_SPECS.map((metric) => {
                const Icon = METRIC_ICONS[metric.key] || Activity
                const value = metrics[metric.key] ?? 0
                const subtext =
                  metric.key === 'availableOfficers'
                    ? `${officers.length} total official(s) in roster`
                    : value > 0
                      ? 'Live Firestore count'
                      : 'No matching records in Firestore'
                return (
                  <StatCard
                    key={metric.key}
                    label={metric.label}
                    value={value}
                    subtext={subtext}
                    icon={Icon}
                    accent={metric.accent}
                    onClick={() => onSelectTab?.(metric.targetTab)}
                  />
                )
              })}
            </div>
          </section>

          <GeminiTrafficAssistantCard
            contextSummary={`Active Incidents: ${metrics.totalActiveIncidents || 0}, Critical: ${metrics.criticalEmergencies || 0}, Pending Assignments: ${metrics.pendingAssignments || 0}, Available Officers: ${metrics.availableOfficers || 0}.`}
          />

          {/* Priority Classification System Legend */}
          <section className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#101B2D]">
                  Emergency Priority Classification Indicators
                </h2>
                <p className="text-xs text-[#64748B]">
                  Live active Master Incident counts by severity tier. Linked
                  duplicate reports never downgrade an incident&apos;s priority.
                </p>
              </div>
              <Badge variant="neutral">4 Severity Tiers</Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {EMERGENCY_PRIORITY_LEVELS.map((tier) => {
                const tierCount = activeIncidents.filter(
                  (i) => i.priority === tier.key
                ).length
                return (
                  <div
                    key={tier.key}
                    className={`rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2 ${tier.cardBorderClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <EmergencyPriorityBadge priority={tier.key} showLevel />
                      <span className="font-mono text-xs font-semibold text-[#64748B]">
                        {tierCount} active
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#475569]">
                      {tier.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </section>

          {/* Operational Panels Directory */}
          <section className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#101B2D]">
                  Command Center Workspaces
                </h2>
                <p className="text-xs text-[#64748B]">
                  Select any section below to inspect Master Incidents, review
                  possible duplicates, or manage incident lifecycles.
                </p>
              </div>
              <Badge variant="neutral">{allNavSections.length} Workspaces</Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {allNavSections
                .filter((s) => s.key !== 'overview')
                .map((section) => {
                  const Icon = SECTION_ICONS[section.key] || Activity
                  let badgeLabel = 'Ready'
                  let badgeVariant = 'neutral'
                  if (section.key === 'duplicate-review') {
                    badgeLabel = `${duplicateReviewQueue.length} Pending`
                    badgeVariant = duplicateReviewQueue.length > 0 ? 'amber' : 'neutral'
                  } else if (section.key === 'active') {
                    badgeLabel = `${activeIncidents.length} Active`
                    badgeVariant = activeIncidents.length > 0 ? 'navy' : 'neutral'
                  } else if (section.key === 'incoming') {
                    badgeLabel = `${incomingIncidents.length} Incoming`
                    badgeVariant = incomingIncidents.length > 0 ? 'amber' : 'neutral'
                  }
                  return (
                    <button
                      key={section.key}
                      type="button"
                      onClick={() => onSelectTab?.(section.key)}
                      className="group rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-left transition-all hover:border-[#101B32]/40 hover:bg-white cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#101B32] text-white">
                            <Icon className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
                          </span>
                          <span className="text-xs font-semibold text-[#101B2D] truncate">
                            {section.label}
                          </span>
                        </div>
                        <Badge variant={badgeVariant}>{badgeLabel}</Badge>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#64748B]">
                        {section.description}
                      </p>
                    </button>
                  )
                })}
            </div>
          </section>
        </div>
      )}

      {/* 2. Incoming Emergency Requests */}
      {safeTab === 'incoming' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE5F0] bg-white px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#101B2D]">
                {activeSectionMeta.label}
              </h2>
              <p className="text-xs text-[#64748B]">
                Consolidated Master Incidents in Reported / Under Review status
                with aggregated Citizen Report counts.
              </p>
            </div>
            <Badge variant="amber">
              {incomingIncidents.length} Incoming Master Incident(s)
            </Badge>
          </div>

          {renderPriorityFilterBar('Filter incoming emergency requests by priority')}

          {renderIncidentList(
            filterByPriority(incomingIncidents),
            'No incoming emergency requests awaiting triage',
            'Newly reported Citizen Emergency SOS alerts will appear here grouped under Master Incidents once submitted.'
          )}
        </div>
      )}

      {/* Step 4: Duplicate Review Queue */}
      {safeTab === 'duplicate-review' && (
        <DuplicateReviewQueuePanel
          queueReports={duplicateReviewQueue}
          activeIncidents={activeIncidents}
          loading={loading}
          onReviewDecision={handleReviewDecision}
          onScanDuplicates={handleScanDuplicates}
          onInspectIncident={(incId) => setSelectedIncidentId(incId)}
        />
      )}

      {/* 3. Active Incidents */}
      {safeTab === 'active' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDE5F0] bg-white px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-[#101B2D]">
                {activeSectionMeta.label}
              </h2>
              <p className="text-xs text-[#64748B]">
                Canonical active Master Incidents (duplicate citizen reports are
                consolidated under one Master Incident ID).
              </p>
            </div>
            <Badge variant="navy">{activeIncidents.length} Active Master Incident(s)</Badge>
          </div>

          {renderPriorityFilterBar('Filter active emergency incidents by priority')}

          {renderIncidentList(
            filterByPriority(activeIncidents),
            'No active emergency incidents on record',
            'Active Master Incidents from Cloud Firestore will appear here with linked citizen report counts and inspection controls.'
          )}
        </div>
      )}

      {/* 4. Incident Management */}
      {safeTab === 'incidents' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#101B2D]">
                  {activeSectionMeta.label}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Inspect any Master Incident to view linked Citizen Reports,
                  perform manual merges, or correct an incorrect report link.
                </p>
              </div>
              <Badge variant="neutral">{incidents.length} Total Record(s)</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Workflow Stages:
              </span>
              {EMERGENCY_LIFECYCLE_STAGES.map((stage, idx) => (
                <span
                  key={stage}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-[#F5F7FB] px-2.5 py-1 text-xs font-medium text-[#17243A]"
                >
                  <span className="font-mono text-[10px] text-[#64748B]">
                    {idx + 1}.
                  </span>
                  {stage}
                </span>
              ))}
            </div>
          </div>

          {renderPriorityFilterBar('Filter managed incidents by priority')}

          {renderIncidentList(
            filterByPriority(incidents),
            'No Master Emergency Incidents recorded yet',
            'Master Incidents created via Citizen SOS or Admin intake will appear here for full lifecycle and merge management.'
          )}
        </div>
      )}

      {/* 5. Emergency Dispatch Center */}
      {safeTab === 'dispatch' && (
        <EmergencyDispatchCenterPanel
          incidents={incidents}
          officers={officers}
          assignments={assignments}
          currentUser={currentUser}
          onRefresh={loadEmergencyData}
          onNotify={onNotify}
          onInspectIncident={(incId) => setSelectedIncidentId(incId)}
        />
      )}

      {/* 6. Officer Availability */}
      {safeTab === 'officers' && (
        <OfficerAvailabilityPanel
          officers={officers}
          assignments={assignments}
          incidentsById={incidentsById}
          currentUser={currentUser}
          loading={loading}
          onRefresh={loadEmergencyData}
          onNotify={onNotify}
        />
      )}

      {/* 7. Emergency Map */}
      {safeTab === 'map' && (
        <EmergencyLiveMapPanel
          incidents={canonicalIncidents}
          assignments={assignments}
          officerLocations={officerLocations}
          connectionState={connectionState}
          lastUpdatedAt={lastUpdatedAt}
          onInspectIncident={(incId) => setSelectedIncidentId(incId)}
        />
      )}

      {/* 8. Response History */}
      {safeTab === 'history' && (
        <EmergencyResponseHistoryPanel
          incidents={canonicalIncidents}
          reports={reports}
          assignments={assignments}
          currentUser={currentUser}
          onRefresh={loadEmergencyData}
          onNotify={onNotify}
        />
      )}

      {/* Master Incident Inspection, Merge & Relink Modal */}
      {selectedIncident && (
        <MasterIncidentDetailsModal
          incident={selectedIncident}
          allIncidents={incidents}
          currentUser={currentUser}
          onClose={() => setSelectedIncidentId('')}
          onRefresh={loadEmergencyData}
          onNotify={onNotify}
        />
      )}
    </div>
  )
}
