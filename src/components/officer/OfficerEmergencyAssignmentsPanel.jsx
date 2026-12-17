import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  History,
  Lock,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react'
import {
  ASSIGNMENT_STATUS,
  ASSIGNMENT_STATUS_LABELS,
  OFFICER_AVAILABILITY_BADGE_VARIANTS,
  OFFICER_AVAILABILITY_LABELS,
  OFFICER_AVAILABILITY_STATUS_LIST,
} from '../../constants/emergencyConstants'
import {
  classifyOfficerFreshness,
  computeOfficerWorkloadSnapshot,
  normalizeOfficerAvailability,
} from '../../services/emergencyDispatchEngine'
import { emergencyDataService } from '../../services/providers/firebase/emergencyDataService'
import { buildGoogleMapsUrl, hasExactCoordinates } from '../../utils/mapLinks'
import {
  RESOLUTION_CATEGORIES,
  validateOfficerLocationUpdate,
} from '../../services/emergencyTrackingEngine'
import { EmergencyPriorityBadge } from '../emergency/EmergencyPriorityBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { EmptyState } from '../ui/EmptyState'
import { PageHeader } from '../ui/PageHeader'

const STATUS_BADGE_VARIANT = {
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
 * Step 5: Officer Dashboard — Emergency Availability & Incoming Assignment Requests.
 *
 * Allows authenticated Traffic Officials to:
 * - Explicitly update their own availability status (AVAILABLE, ON_DUTY, BUSY,
 *   OFF_DUTY, UNAVAILABLE) without modifying protected Employee ID / role / workload limit.
 * - Inspect incoming OFFERED emergency assignments and click ACCEPT ASSIGNMENT
 *   (transactional lead-lock; never marks incident RESOLVED) or REJECT ASSIGNMENT
 *   (mandatory rejection reason >= 5 characters).
 * - View active accepted assignments and full personal assignment history.
 */
export function OfficerEmergencyAssignmentsPanel({
  currentUser = null,
  assignments = [],
  loading = false,
  onRefresh,
  onNotify,
}) {
  const [savedOverride, setSavedOverride] = useState(null)
  const effectiveUser = useMemo(
    () => (savedOverride ? { ...(currentUser || {}), ...savedOverride } : currentUser || {}),
    [currentUser, savedOverride]
  )
  const currentAvailability = normalizeOfficerAvailability(effectiveUser)
  const freshness = classifyOfficerFreshness(effectiveUser)
  const workload = useMemo(
    () => computeOfficerWorkloadSnapshot(effectiveUser, assignments),
    [effectiveUser, assignments]
  )

  const [selectedAvailability, setSelectedAvailability] =
    useState(currentAvailability)
  const [availabilityNote, setAvailabilityNote] = useState(
    currentUser?.availabilityNote || ''
  )

  useEffect(() => {
    setSelectedAvailability(currentAvailability)
  }, [currentAvailability])

  useEffect(() => {
    setAvailabilityNote(currentUser?.availabilityNote || '')
  }, [currentUser?.availabilityNote])
  const [savingAvailability, setSavingAvailability] = useState(false)
  const [activeActionId, setActiveActionId] = useState('')
  const [rejectingId, setRejectingId] = useState('')
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [statusFeedback, setStatusFeedback] = useState(null)

  // Step 7: Response progress, resolution submission & optional location sharing (off by default)
  const [resolvingAssignment, setResolvingAssignment] = useState(null)
  const [resolutionForm, setResolutionForm] = useState({
    resolutionCategory: RESOLUTION_CATEGORIES[0],
    workPerformed: '',
    actionTaken: '',
    resolutionNotes: '',
  })
  const [submittingResolution, setSubmittingResolution] = useState(false)
  const [locationSharingEnabled, setLocationSharingEnabled] = useState(false)
  const [locationStatusMsg, setLocationStatusMsg] = useState('')
  const [lastLocationSentAt, setLastLocationSentAt] = useState('')
  const lastLocationWriteMsRef = useRef(0)
  const geoWatchIdRef = useRef(null)

  const incomingOffers = useMemo(
    () =>
      assignments.filter((a) => a.status === ASSIGNMENT_STATUS.OFFERED),
    [assignments]
  )

  const acceptedAssignments = useMemo(
    () =>
      assignments.filter((a) => a.status === ASSIGNMENT_STATUS.ACCEPTED),
    [assignments]
  )

  const handleSaveAvailability = async () => {
    setSavingAvailability(true)
    setStatusFeedback(null)
    const res = await emergencyDataService.updateOfficerAvailability(
      {
        officerId: currentUser?.uid || currentUser?.id,
        availabilityStatus: selectedAvailability,
        availabilityNote,
      },
      currentUser
    )
    setSavingAvailability(false)
    if (res.success) {
      setSavedOverride({
        availabilityStatus: selectedAvailability,
        availabilityUpdatedAt: new Date().toISOString(),
        availabilityNote: String(availabilityNote || '').trim(),
      })
      setStatusFeedback({ type: 'success', title: 'Availability Updated', message: res.message })
      onNotify?.({ type: 'success', title: 'Availability Updated', message: res.message })
      onRefresh?.()
    } else {
      setStatusFeedback({ type: 'error', title: 'Update Failed', message: res.error })
      onNotify?.({ type: 'error', title: 'Update Failed', message: res.error })
    }
  }

  const handleAccept = async (assignmentId) => {
    setActiveActionId(assignmentId)
    setStatusFeedback(null)
    const res = await emergencyDataService.acceptEmergencyAssignment(
      assignmentId,
      currentUser
    )
    setActiveActionId('')
    if (res.success) {
      setStatusFeedback({
        type: 'success',
        title: 'Assignment Accepted',
        message: `${res.message} Acceptance commits your response role—it does not mark the incident Resolved.`,
      })
      onNotify?.({ type: 'success', title: 'Assignment Accepted', message: res.message })
      onRefresh?.()
    } else {
      setStatusFeedback({
        type: 'error',
        title:
          res.code === 'ASSIGNMENT_ALREADY_TAKEN'
            ? 'Assignment Already Claimed'
            : 'Acceptance Blocked',
        message: res.error,
      })
      onNotify?.({ type: 'error', title: 'Acceptance Blocked', message: res.error })
      onRefresh?.()
    }
  }

  const handleRejectSubmit = async (assignmentId) => {
    const reason = String(rejectionReasons[assignmentId] || '').trim()
    if (reason.length < 5) {
      setStatusFeedback({
        type: 'error',
        title: 'Rejection Reason Required',
        message: 'Please provide at least 5 characters explaining why you cannot accept this assignment.',
      })
      return
    }
    setActiveActionId(assignmentId)
    setStatusFeedback(null)
    const res = await emergencyDataService.rejectEmergencyAssignment(
      assignmentId,
      reason,
      currentUser
    )
    setActiveActionId('')
    if (res.success) {
      setRejectingId('')
      setStatusFeedback({ type: 'info', title: 'Assignment Rejected', message: res.message })
      onNotify?.({ type: 'info', title: 'Assignment Rejected', message: res.message })
      onRefresh?.()
    } else {
      setStatusFeedback({ type: 'error', title: 'Rejection Failed', message: res.error })
      onNotify?.({ type: 'error', title: 'Rejection Failed', message: res.error })
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Emergency Response Desk"
        title="Emergency Dispatch & Availability"
        description="Manage your explicit field availability status, respond to incoming emergency assignment offers, and track your active emergency workload."
        badges={
          <>
            <Badge
              variant={
                OFFICER_AVAILABILITY_BADGE_VARIANTS[currentAvailability] ||
                'neutral'
              }
            >
              <UserCheck className="h-3 w-3" aria-hidden="true" />
              {OFFICER_AVAILABILITY_LABELS[currentAvailability] ||
                currentAvailability}
            </Badge>
            <Badge variant={freshness.isFresh ? 'emerald' : 'amber'}>
              <Clock className="h-3 w-3" aria-hidden="true" />
              {freshness.label}
            </Badge>
            <Badge variant={workload.atCapacity ? 'red' : 'navy'}>
              Workload: {workload.activeCount}/{workload.maxWorkload}
            </Badge>
          </>
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Refresh Assignments
          </Button>
        }
      />

      {statusFeedback && (
        <Alert variant={statusFeedback.type} title={statusFeedback.title}>
          {statusFeedback.message}
        </Alert>
      )}

      {/* Explicit Officer Availability Self-Control */}
      <section className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-[#101B2D]">
              My Emergency Availability Status
            </h2>
            <p className="text-xs text-[#64748B]">
              Opening this dashboard never marks you AVAILABLE automatically.
              Update your status explicitly below. Switching to{' '}
              <strong>OFF_DUTY</strong> or <strong>UNAVAILABLE</strong> flags
              any active emergency assignments for supervisor reassignment.
            </p>
          </div>
          <div className="text-right text-[11px] text-[#64748B]">
            <p>
              Employee ID:{' '}
              <strong className="font-mono text-[#101B2D]">
                {currentUser?.employeeId || currentUser?.badgeNumber || '—'}
              </strong>
            </p>
            <p>
              {currentUser?.department || 'Traffic Enforcement'} •{' '}
              {currentUser?.assignedZone || 'Unassigned Zone'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {OFFICER_AVAILABILITY_STATUS_LIST.map((st) => {
            const active = selectedAvailability === st
            return (
              <button
                key={st}
                type="button"
                onClick={() => setSelectedAvailability(st)}
                className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'border-[#101B32] bg-[#101B32] text-white'
                    : 'border-slate-200 bg-[#F8FAFC] text-[#17243A] hover:bg-slate-100'
                }`}
              >
                {OFFICER_AVAILABILITY_LABELS[st]}
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px] space-y-1">
            <label
              htmlFor="officer-self-availability-note"
              className="block text-xs font-medium text-[#475569]"
            >
              Status Note (Optional)
            </label>
            <input
              id="officer-self-availability-note"
              type="text"
              value={availabilityNote}
              onChange={(e) => setAvailabilityNote(e.target.value)}
              placeholder="e.g., Patrolling Sector V corridor, ready for dispatch"
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:border-[#101B2D] focus:outline-none"
            />
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={savingAvailability}
            onClick={handleSaveAvailability}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
            {savingAvailability ? 'Saving...' : 'Confirm Availability Status'}
          </Button>
        </div>
      </section>

      {/* Incoming Assignment Requests (OFFERED) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
            <Radio className="h-4 w-4 text-amber-600" aria-hidden="true" />
            Incoming Assignment Offers ({incomingOffers.length})
          </h2>
          {incomingOffers.length > 0 && (
            <Badge variant="amber">Action Required</Badge>
          )}
        </div>

        {incomingOffers.length === 0 ? (
          <EmptyState
            icon={Radio}
            title="No pending emergency assignment offers"
            description="When Dispatch Command assigns you to a verified Master Incident, the offer card will appear here for your acceptance or rejection."
          />
        ) : (
          <div className="space-y-3">
            {incomingOffers.map((asn) => {
              const asnId = asn.assignmentId || asn.id
              const busy = activeActionId === asnId
              const isRejectOpen = rejectingId === asnId
              return (
                <article
                  key={asnId}
                  className="rounded-xl border-2 border-amber-300 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#101B2D]">
                          {asn.incidentId}
                        </span>
                        <EmergencyPriorityBadge
                          priority={asn.incidentPriority}
                          showLevel
                        />
                        <Badge variant="navy">{asn.assignedRole}</Badge>
                        <Badge variant="emerald">
                          {asn.incidentTotalReports ?? asn.linkedReportCount ?? 0} Citizen Report(s)
                        </Badge>
                      </div>
                      <h3 className="text-sm font-bold text-[#101B2D]">
                        {asn.incidentTitle || asn.incidentType}
                      </h3>
                      <p className="text-xs text-[#475569]">
                        {asn.incidentDescription || 'Verified emergency incident awaiting response.'}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {asn.incidentAddress}
                        </span>
                        {(() => {
                          const offerMapUrl = buildGoogleMapsUrl({
                            record: asn,
                            address: asn.incidentAddress,
                          })
                          if (!offerMapUrl) return null
                          const exactGps = hasExactCoordinates({
                            record: asn,
                            text: asn.incidentAddress,
                          })
                          return (
                            <a
                              href={offerMapUrl}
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
                          Offered: {formatTs(asn.offeredAt)}
                        </span>
                        <span>Category: {asn.incidentType}</span>
                      </div>
                    </div>
                  </div>

                  {isRejectOpen && (
                    <div className="rounded-lg border border-red-200 bg-red-50/50 p-3 space-y-2">
                      <label
                        htmlFor={`reject-reason-${asnId}`}
                        className="block text-xs font-semibold text-red-900"
                      >
                        Mandatory Rejection Reason (min. 5 characters)
                      </label>
                      <textarea
                        id={`reject-reason-${asnId}`}
                        rows={2}
                        value={rejectionReasons[asnId] || ''}
                        onChange={(e) =>
                          setRejectionReasons((prev) => ({
                            ...prev,
                            [asnId]: e.target.value,
                          }))
                        }
                        placeholder="e.g., Currently securing another road accident scene 4 km away"
                        className="w-full rounded-md border border-red-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => handleRejectSubmit(asnId)}
                          className="border-red-400 text-red-800 hover:bg-red-100"
                        >
                          Confirm Rejection
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setRejectingId('')}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="text-[11px] text-[#64748B]">
                      Offer ID: <code className="font-mono">{asnId}</code> • Offered by{' '}
                      {asn.assignedByName || 'Dispatch Command'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() =>
                          setRejectingId(isRejectOpen ? '' : asnId)
                        }
                        className="border-red-300 text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        REJECT ASSIGNMENT
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleAccept(asnId)}
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-[#F5A623]"
                          aria-hidden="true"
                        />
                        {busy ? 'Processing...' : 'ACCEPT ASSIGNMENT'}
                      </Button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Active Accepted Assignments */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[#101B2D] flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          My Active Emergency Assignments ({acceptedAssignments.length} /{' '}
          {workload.maxWorkload})
        </h2>

        {acceptedAssignments.length === 0 ? (
          <p className="rounded-xl border border-[#DDE5F0] bg-white p-4 text-xs text-[#64748B]">
            You currently have no active accepted emergency assignments.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {acceptedAssignments.map((asn) => (
              <div
                key={asn.assignmentId || asn.id}
                className="rounded-xl border border-emerald-200 bg-white p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#101B2D]">
                    {asn.incidentId}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <EmergencyPriorityBadge
                      priority={asn.incidentPriority}
                      showLevel
                    />
                    <Badge variant="emerald">{asn.assignedRole}</Badge>
                  </div>
                </div>
                <p className="text-sm font-semibold text-[#101B2D]">
                  {asn.incidentTitle || asn.incidentType}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
                    {asn.incidentAddress}
                  </span>
                  {(() => {
                    const activeMapUrl = buildGoogleMapsUrl({
                      record: asn,
                      address: asn.incidentAddress,
                    })
                    if (!activeMapUrl) return null
                    const exactGps = hasExactCoordinates({
                      record: asn,
                      text: asn.incidentAddress,
                    })
                    return (
                      <a
                        href={activeMapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[#101B2D] hover:bg-slate-100"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        {exactGps ? 'Open GPS in Map' : 'Open in Map'}
                      </a>
                    )
                  })()}
                </div>
                <p className="text-[11px] text-[#64748B]">
                  Accepted: {formatTs(asn.respondedAt)} • Incident remains open
                  until formally resolved through field lifecycle updates.
                </p>

                {/* Step 7: Authorized Response Progress Controls */}
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={Boolean(asn.respondingAt) || activeActionId === (asn.assignmentId || asn.id)}
                    onClick={async () => {
                      const id = asn.assignmentId || asn.id
                      setActiveActionId(id)
                      const res = await emergencyDataService.updateOfficerResponseProgress(
                        { incidentId: asn.incidentId, assignmentId: id, stage: 'RESPONDING' },
                        currentUser
                      )
                      setActiveActionId('')
                      if (!res.success) {
                        setStatusFeedback({ type: 'error', title: 'Response Update Failed', message: res.error })
                      } else {
                        setStatusFeedback({ type: 'success', title: 'Response Updated', message: `Started responding to ${asn.incidentId}.` })
                        onRefresh?.()
                      }
                    }}
                  >
                    <Navigation className="h-3 w-3" />
                    {asn.respondingAt ? 'Responding ✓' : 'Start Responding'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={Boolean(asn.onSceneAt) || activeActionId === (asn.assignmentId || asn.id)}
                    onClick={async () => {
                      const id = asn.assignmentId || asn.id
                      setActiveActionId(id)
                      const res = await emergencyDataService.updateOfficerResponseProgress(
                        { incidentId: asn.incidentId, assignmentId: id, stage: 'ON_SCENE' },
                        currentUser
                      )
                      setActiveActionId('')
                      if (!res.success) {
                        setStatusFeedback({ type: 'error', title: 'Response Update Failed', message: res.error })
                      } else {
                        setStatusFeedback({ type: 'success', title: 'Response Updated', message: `Marked on scene at ${asn.incidentId}.` })
                        onRefresh?.()
                      }
                    }}
                  >
                    <MapPin className="h-3 w-3" />
                    {asn.onSceneAt ? 'On Scene ✓' : 'Reached Location'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={Boolean(asn.handlingStartedAt) || activeActionId === (asn.assignmentId || asn.id)}
                    onClick={async () => {
                      const id = asn.assignmentId || asn.id
                      setActiveActionId(id)
                      const res = await emergencyDataService.updateOfficerResponseProgress(
                        { incidentId: asn.incidentId, assignmentId: id, stage: 'HANDLING' },
                        currentUser
                      )
                      setActiveActionId('')
                      if (!res.success) {
                        setStatusFeedback({ type: 'error', title: 'Response Update Failed', message: res.error })
                      } else {
                        setStatusFeedback({ type: 'success', title: 'Response Updated', message: `Handling started for ${asn.incidentId}.` })
                        onRefresh?.()
                      }
                    }}
                  >
                    {asn.handlingStartedAt ? 'Handling ✓' : 'Start Handling'}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={activeActionId === (asn.assignmentId || asn.id)}
                    onClick={async () => {
                      const id = asn.assignmentId || asn.id
                      setActiveActionId(id)
                      const res = await emergencyDataService.updateOfficerResponseProgress(
                        {
                          incidentId: asn.incidentId,
                          assignmentId: id,
                          stage: 'REQUEST_ASSISTANCE',
                          note: 'Officer requested additional unit support.',
                        },
                        currentUser
                      )
                      setActiveActionId('')
                      if (!res.success) {
                        setStatusFeedback({ type: 'error', title: 'Assistance Request Failed', message: res.error })
                      } else {
                        setStatusFeedback({ type: 'success', title: 'Assistance Requested', message: `Assistance requested for ${asn.incidentId}.` })
                        onRefresh?.()
                      }
                    }}
                  >
                    Request Assistance
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => setResolvingAssignment(asn)}
                  >
                    <FileCheck2 className="h-3 w-3" />
                    Submit Resolution
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Step 7: Resolution Submission Form */}
        {resolvingAssignment && (
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setSubmittingResolution(true)
              const res = await emergencyDataService.submitIncidentResolution(
                {
                  incidentId: resolvingAssignment.incidentId,
                  assignmentId: resolvingAssignment.assignmentId || resolvingAssignment.id,
                  ...resolutionForm,
                },
                currentUser
              )
              setSubmittingResolution(false)
              if (!res.success) {
                setStatusFeedback({ type: 'error', title: 'Resolution Failed', message: res.error })
              } else {
                setStatusFeedback({
                  type: 'success',
                  title: 'Resolution Submitted',
                  message: `Resolution submitted for ${resolvingAssignment.incidentId} (pending Supervisor/Admin approval).`,
                })
                setResolvingAssignment(null)
                setResolutionForm({
                  resolutionCategory: RESOLUTION_CATEGORIES[0],
                  workPerformed: '',
                  actionTaken: '',
                  resolutionNotes: '',
                })
                onRefresh?.()
              }
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#101B2D]">
                Submit Resolution Details — {resolvingAssignment.incidentId}
              </h3>
              <button
                type="button"
                onClick={() => setResolvingAssignment(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Cancel
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="font-medium text-slate-700">Resolution Category *</span>
                <select
                  value={resolutionForm.resolutionCategory}
                  onChange={(e) =>
                    setResolutionForm({ ...resolutionForm, resolutionCategory: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                >
                  {RESOLUTION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-medium text-slate-700">Work Performed *</span>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={resolutionForm.workPerformed}
                  onChange={(e) =>
                    setResolutionForm({ ...resolutionForm, workPerformed: e.target.value })
                  }
                  placeholder="e.g. Cleared stalled vehicle and restored lane flow"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700">Action Taken *</span>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={resolutionForm.actionTaken}
                  onChange={(e) =>
                    setResolutionForm({ ...resolutionForm, actionTaken: e.target.value })
                  }
                  placeholder="e.g. Coordinated towing and verified junction safety"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </label>
              <label className="block">
                <span className="font-medium text-slate-700">Resolution Notes</span>
                <input
                  type="text"
                  value={resolutionForm.resolutionNotes}
                  onChange={(e) =>
                    setResolutionForm({ ...resolutionForm, resolutionNotes: e.target.value })
                  }
                  placeholder="Optional additional remarks"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                />
              </label>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" variant="primary" disabled={submittingResolution}>
                {submittingResolution ? 'Submitting...' : 'Submit Resolution for Review'}
              </Button>
            </div>
          </form>
        )}

        {/* Step 7: Optional Privacy-Conscious Officer Location Sharing (OFF by default) */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-[#101B2D] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-600" />
                Optional Operational Location Sharing (Off by Default)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Shared only during an active accepted assignment with authorized Dispatchers, Supervisors, and Admins. Stops automatically when ended or off-duty.
              </p>
            </div>
            <Button
              size="sm"
              variant={locationSharingEnabled ? 'secondary' : 'primary'}
              disabled={!locationSharingEnabled && acceptedAssignments.length === 0}
              onClick={async () => {
                if (locationSharingEnabled) {
                  if (geoWatchIdRef.current !== null && navigator?.geolocation?.clearWatch) {
                    navigator.geolocation.clearWatch(geoWatchIdRef.current)
                    geoWatchIdRef.current = null
                  }
                  setLocationSharingEnabled(false)
                  setLocationStatusMsg('Location sharing stopped.')
                  await emergencyDataService.updateOfficerOperationalLocation(
                    { sharingEnabled: false },
                    currentUser
                  )
                  return
                }
                if (typeof navigator === 'undefined' || !navigator.geolocation) {
                  setLocationStatusMsg('Browser Geolocation API is unavailable on this device.')
                  return
                }
                const activeAsn = acceptedAssignments[0]
                setLocationStatusMsg('Requesting GPS permission...')
                const watchId = navigator.geolocation.watchPosition(
                  async (pos) => {
                    const check = validateOfficerLocationUpdate({
                      lat: pos.coords.latitude,
                      lng: pos.coords.longitude,
                      accuracyMeters: pos.coords.accuracy,
                      sharingEnabled: true,
                      activeAssignment: activeAsn,
                      lastWriteMs: lastLocationWriteMsRef.current,
                    })
                    if (!check.valid) {
                      if (!check.rateLimited) setLocationStatusMsg(check.error)
                      return
                    }
                    lastLocationWriteMsRef.current = Date.now()
                    const res = await emergencyDataService.updateOfficerOperationalLocation(
                      {
                        sharingEnabled: true,
                        activeIncidentId: activeAsn.incidentId,
                        activeAssignmentId: activeAsn.assignmentId || activeAsn.id,
                        lat: check.payload.lat,
                        lng: check.payload.lng,
                        accuracyMeters: check.payload.accuracyMeters,
                      },
                      currentUser
                    )
                    if (res.success) {
                      setLocationSharingEnabled(true)
                      setLastLocationSentAt(new Date().toLocaleTimeString())
                      setLocationStatusMsg('Sharing occasional GPS updates with authorized dispatch.')
                    } else {
                      setLocationStatusMsg(res.error || 'Unable to share location.')
                    }
                  },
                  (err) => {
                    setLocationStatusMsg(
                      err?.code === 1
                        ? 'Location permission denied by browser. Assignment status remains active.'
                        : 'GPS signal unavailable. Assignment status remains active.'
                    )
                  },
                  { enableHighAccuracy: false, timeout: 10000, maximumAge: 15000 }
                )
                geoWatchIdRef.current = watchId
              }}
            >
              {locationSharingEnabled ? 'Stop Sharing Location' : 'Start Sharing Location'}
            </Button>
          </div>
          {(locationStatusMsg || lastLocationSentAt) && (
            <p className="text-[11px] text-slate-600">
              {locationStatusMsg}{' '}
              {lastLocationSentAt && `(Last sent: ${lastLocationSentAt})`}
            </p>
          )}
        </div>
      </section>

      {/* Personal Assignment History */}
      <section className="rounded-xl border border-[#DDE5F0] bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#101B2D] flex items-center gap-1.5">
          <History className="h-4 w-4" aria-hidden="true" />
          My Assignment History ({assignments.length})
        </h2>
        {assignments.length === 0 ? (
          <p className="text-xs text-[#64748B]">No assignment history recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead className="bg-[#F8FAFC] text-left text-[11px] font-semibold uppercase text-[#64748B]">
                <tr>
                  <th className="px-3 py-2">Incident</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Offered</th>
                  <th className="px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((asn) => (
                  <tr key={asn.assignmentId || asn.id}>
                    <td className="px-3 py-2">
                      <span className="font-mono font-semibold text-[#101B2D]">
                        {asn.incidentId}
                      </span>{' '}
                      — {asn.incidentType}
                    </td>
                    <td className="px-3 py-2">{asn.assignedRole}</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={STATUS_BADGE_VARIANT[asn.status] || 'neutral'}
                      >
                        {ASSIGNMENT_STATUS_LABELS[asn.status] || asn.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[#64748B]">
                      {formatTs(asn.offeredAt)}
                    </td>
                    <td className="px-3 py-2 text-[11px] text-[#475569]">
                      {asn.rejectionReason ||
                        asn.reassignmentReason ||
                        asn.cancellationReason ||
                        '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
