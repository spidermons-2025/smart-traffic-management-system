/**
 * Officer Dispatch, Eligibility, Workload & Recommendation Engine (Step 5).
 *
 * Pure, deterministic, role-aware dispatch engine that:
 * - Evaluates officer availability freshness (distinguishing recently updated
 *   officers from stale/offline sessions; never assuming AVAILABLE merely
 *   because a browser tab is open).
 * - Computes live workload capacity against configurable per-officer limits.
 * - Recommends eligible internal officers using:
 *     1. Authorized account & role/capability restrictions
 *     2. Availability status & freshness
 *     3. Department compatibility for the emergency category
 *     4. Traffic zone / service area match
 *     5. Haversine geographic proximity ONLY when valid coordinates exist
 *        (never invents coordinates; falls back to department + zone)
 *     6. Current active workload & priority load
 * - Returns transparent recommendation reasons and an explicit advisory notice.
 */

import {
  ASSIGNMENT_STATUS,
  DEFAULT_OFFICER_WORKLOAD_LIMIT,
  EMERGENCY_RESPONSE_ROLE_MAP,
  isValidGeoCoordinates,
  MAX_OFFICER_WORKLOAD_LIMIT,
  MIN_OFFICER_WORKLOAD_LIMIT,
  OFFICER_AVAILABILITY_STALE_MINUTES,
  OFFICER_AVAILABILITY_STATUS,
  OFFICER_AVAILABILITY_STATUS_LIST,
} from '../constants/emergencyConstants.js'
import { resolveStaffRole } from '../constants/rbacConstants.js'
import {
  calculateHaversineDistanceMeters,
  resolveTimestampMillis,
} from './emergencyDuplicateEngine.js'

export const RECOMMENDATION_ADVISORY_NOTICE =
  'Recommendations are advisory ranking signals based on Firestore roster metadata, availability updates, workload, and zone/distance. They do not guarantee physical presence or real-world field readiness—human confirmation is required before dispatch.'

/**
 * Department eligibility rules per emergency category.
 * Internal traffic departments only; Compliance & Public Grievances and
 * Command Administration are excluded from routine field tactical response.
 */
export const CATEGORY_DEPARTMENT_AFFINITY = {
  'Road Accident': ['Emergency & Incident Response', 'Traffic Enforcement', 'Road Safety & Signals'],
  'Multi-Vehicle Collision': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Medical Emergency': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Ambulance Required': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Fire Emergency': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Fire Hazard': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Flood / Waterlogging': ['Road Safety & Signals', 'Emergency & Incident Response', 'Traffic Enforcement'],
  'Road Blockage': ['Traffic Enforcement', 'Road Safety & Signals', 'Emergency & Incident Response'],
  'Vehicle Breakdown': ['Traffic Enforcement', 'Road Safety & Signals'],
  'Dangerous Driving / Road Rage': ['Traffic Enforcement', 'Emergency & Incident Response'],
  'Signal Failure Hazard': ['Road Safety & Signals', 'Traffic Enforcement'],
  'Hazardous Spill': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Public Safety Emergency': ['Emergency & Incident Response', 'Traffic Enforcement'],
  'Other Emergency': ['Emergency & Incident Response', 'Traffic Enforcement', 'Road Safety & Signals'],
  Other: ['Emergency & Incident Response', 'Traffic Enforcement', 'Road Safety & Signals'],
}

export const FIELD_DISPATCH_DEPARTMENTS = new Set([
  'Emergency & Incident Response',
  'Traffic Enforcement',
  'Road Safety & Signals',
])

export function normalizeOfficerAvailability(officer = {}) {
  const raw = String(officer.availabilityStatus || '').trim().toUpperCase()
  if (OFFICER_AVAILABILITY_STATUS_LIST.includes(raw)) {
    return raw
  }
  // Never default an unreported officer to AVAILABLE merely because a session exists.
  const att = String(officer.attendanceStatus || '').trim().toLowerCase()
  if (att === 'on duty' || att === 'present') {
    return OFFICER_AVAILABILITY_STATUS.ON_DUTY
  }
  if (att === 'off duty' || att === 'on leave' || att === 'absent') {
    return OFFICER_AVAILABILITY_STATUS.OFF_DUTY
  }
  return OFFICER_AVAILABILITY_STATUS.UNAVAILABLE
}

export function resolveOfficerMaxWorkload(officer = {}) {
  const raw = Number(officer.maxEmergencyWorkload)
  if (Number.isInteger(raw) && raw >= MIN_OFFICER_WORKLOAD_LIMIT && raw <= MAX_OFFICER_WORKLOAD_LIMIT) {
    return raw
  }
  return DEFAULT_OFFICER_WORKLOAD_LIMIT
}

/**
 * Classifies whether an officer's availability status is recently updated
 * (FRESH), outdated/potentially offline (STALE), or never explicitly updated (UNREPORTED).
 */
export function classifyOfficerFreshness(
  officer = {},
  nowMs = Date.now(),
  staleMinutes = OFFICER_AVAILABILITY_STALE_MINUTES
) {
  const updatedMs = resolveTimestampMillis(officer.availabilityUpdatedAt)
  if (updatedMs === null) {
    return {
      state: 'UNREPORTED',
      isFresh: false,
      isStale: true,
      minutesSinceUpdate: null,
      label: 'No explicit availability check-in recorded',
    }
  }
  const diffMin = Math.max(0, Math.round((nowMs - updatedMs) / 60000))
  const isStale = diffMin > staleMinutes
  return {
    state: isStale ? 'STALE' : 'FRESH',
    isFresh: !isStale,
    isStale,
    minutesSinceUpdate: diffMin,
    label: isStale
      ? `Stale (${diffMin}m since last update)`
      : diffMin === 0
        ? 'Updated just now'
        : `Active (${diffMin}m ago)`,
  }
}

/**
 * Computes an officer's live emergency workload snapshot from active ACCEPTED
 * (and optionally OFFERED) assignments.
 */
export function computeOfficerWorkloadSnapshot(
  officer = {},
  allAssignments = [],
  incidentsById = {}
) {
  const officerId = String(officer.uid || officer.id || '').trim()
  const maxWorkload = resolveOfficerMaxWorkload(officer)

  const officerAssignments = allAssignments.filter(
    (a) => String(a.officerId || '').trim() === officerId
  )
  const acceptedAssignments = officerAssignments.filter(
    (a) => a.status === ASSIGNMENT_STATUS.ACCEPTED
  )
  const pendingOffers = officerAssignments.filter(
    (a) => a.status === ASSIGNMENT_STATUS.OFFERED || a.status === ASSIGNMENT_STATUS.PENDING
  )
  const reassignmentFlagged = officerAssignments.filter(
    (a) => a.status === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED
  )

  const leadAssignments = acceptedAssignments.filter(
    (a) => a.isLeadRole || a.assignedRole === 'Lead Traffic Officer'
  )
  const supportingAssignments = acceptedAssignments.filter(
    (a) => !(a.isLeadRole || a.assignedRole === 'Lead Traffic Officer')
  )

  const activePriorities = { critical: 0, high: 0, medium: 0, low: 0 }
  for (const asn of acceptedAssignments) {
    const inc = incidentsById[asn.incidentId]
    const p = String(inc?.priority || asn.incidentPriority || 'medium').toLowerCase()
    if (p in activePriorities) activePriorities[p] += 1
  }

  const activeCount = acceptedAssignments.length
  const availableCapacity = Math.max(0, maxWorkload - activeCount)
  const atCapacity = activeCount >= maxWorkload
  const overCapacity = activeCount > maxWorkload

  return {
    officerId,
    activeCount,
    pendingOfferCount: pendingOffers.length,
    reassignmentFlaggedCount: reassignmentFlagged.length,
    maxWorkload,
    availableCapacity,
    atCapacity,
    overCapacity,
    leadCount: leadAssignments.length,
    supportingCount: supportingAssignments.length,
    leadAssignmentIds: leadAssignments.map((a) => a.assignmentId || a.id),
    supportingAssignmentIds: supportingAssignments.map((a) => a.assignmentId || a.id),
    activePriorities,
  }
}

function tokenizeZoneText(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !['zone', 'road', 'corridor', 'and', 'the', 'near'].includes(t))
  )
}

function evaluateZoneMatch(officerZone, incidentAddress, incidentZone = '') {
  const oZone = String(officerZone || '').trim().toLowerCase()
  const iAddr = `${String(incidentAddress || '')} ${String(incidentZone || '')}`.trim().toLowerCase()
  if (!oZone || !iAddr) return { matched: false, score: 0, reason: null }

  // Direct zone letter match (e.g., "zone a", "zone b")
  const oZoneCode = oZone.match(/zone\s+[a-z0-9]+/i)?.[0]?.toLowerCase()
  const iZoneCode = iAddr.match(/zone\s+[a-z0-9]+/i)?.[0]?.toLowerCase()
  if (oZoneCode && iZoneCode && oZoneCode === iZoneCode) {
    return { matched: true, score: 1, reason: `Assigned to matching traffic zone (${officerZone})` }
  }

  const oTokens = tokenizeZoneText(oZone)
  const iTokens = tokenizeZoneText(iAddr)
  let overlap = 0
  for (const t of oTokens) {
    if (iTokens.has(t)) overlap += 1
  }
  if (overlap > 0) {
    return {
      matched: true,
      score: Math.min(1, 0.65 + overlap * 0.15),
      reason: `Service area matches incident corridor (${officerZone})`,
    }
  }
  return { matched: false, score: 0, reason: null }
}

/**
 * Evaluates a single officer's authorization, eligibility, and recommendation score
 * for a given Master Incident and target response role.
 */
export function evaluateOfficerEligibility(
  officer,
  incident,
  allAssignments = [],
  {
    requiredRole = 'Lead Traffic Officer',
    incidentsById = {},
    nowMs = Date.now(),
    allowWorkloadOverride = false,
    requireZoneMatch = false,
  } = {}
) {
  const officerId = String(officer?.uid || officer?.id || '').trim()
  const roleKey = String(officer?.roleKey || officer?.role || '').trim().toLowerCase()
  const staffRole = resolveStaffRole(officer)
  const accountStatus = String(officer?.accountStatus || 'active').trim().toLowerCase()
  const department = String(officer?.department || 'Traffic Enforcement').trim()
  const assignedZone = String(officer?.assignedZone || '').trim()
  const availabilityStatus = normalizeOfficerAvailability(officer)
  const freshness = classifyOfficerFreshness(officer, nowMs)
  const workload = computeOfficerWorkloadSnapshot(officer, allAssignments, incidentsById)
  const roleSpec =
    EMERGENCY_RESPONSE_ROLE_MAP[requiredRole] ||
    EMERGENCY_RESPONSE_ROLE_MAP['Lead Traffic Officer']

  const blockingReasons = []
  const reasons = []

  // 1. Authorization & account status checks (never recommend unauthorized officers)
  if (!officerId || (roleKey !== 'office' && roleKey !== 'official' && roleKey !== 'traffic official')) {
    blockingReasons.push('Not an authorized Traffic Official account.')
  }
  if (accountStatus !== 'active') {
    blockingReasons.push(`Account is ${accountStatus} (must be active).`)
  }
  if (!roleSpec.requiredStaffRoles.includes(staffRole)) {
    blockingReasons.push(
      `Role "${staffRole}" is not authorized for "${requiredRole}" (requires ${roleSpec.requiredStaffRoles.join(', ')}).`
    )
  }

  // 2. Department authorization check
  const allowedDepts =
    CATEGORY_DEPARTMENT_AFFINITY[incident?.incidentType] ||
    Array.from(FIELD_DISPATCH_DEPARTMENTS)
  const deptRank = allowedDepts.indexOf(department)
  if (!FIELD_DISPATCH_DEPARTMENTS.has(department) && deptRank === -1) {
    blockingReasons.push(
      `Department "${department}" is not authorized for field emergency dispatch.`
    )
  }

  // 3. Duplicate active assignment on the same incident check
  const alreadyAssignedSameIncident = allAssignments.some(
    (a) =>
      String(a.officerId || '').trim() === officerId &&
      String(a.incidentId || '').trim() === String(incident?.incidentId || incident?.id || '').trim() &&
      [ASSIGNMENT_STATUS.OFFERED, ASSIGNMENT_STATUS.PENDING, ASSIGNMENT_STATUS.ACCEPTED].includes(
        a.status
      )
  )
  if (alreadyAssignedSameIncident) {
    blockingReasons.push('Officer already has an active offer or assignment on this incident.')
  }

  // 4. Availability check
  const isAvailableOrOnDuty =
    availabilityStatus === OFFICER_AVAILABILITY_STATUS.AVAILABLE ||
    availabilityStatus === OFFICER_AVAILABILITY_STATUS.ON_DUTY
  if (!isAvailableOrOnDuty) {
    blockingReasons.push(`Current availability status is ${availabilityStatus}.`)
  }

  // 5. Workload limit enforcement
  if (workload.atCapacity && !allowWorkloadOverride) {
    blockingReasons.push(
      `Reached configured workload limit (${workload.activeCount}/${workload.maxWorkload} active assignments).`
    )
  }

  // 6. Traffic zone / service area evaluation
  const zoneResult = evaluateZoneMatch(
    assignedZone,
    incident?.address,
    incident?.zone
  )
  if (requireZoneMatch && !zoneResult.matched) {
    blockingReasons.push(`Assigned zone "${assignedZone}" does not match incident area.`)
  }

  // 7. Geographic proximity ONLY when valid coordinates exist on both officer and incident
  let distanceMeters = null
  const officerLat =
    officer?.currentLatitude === null || officer?.currentLatitude === undefined
      ? NaN
      : Number(officer.currentLatitude)
  const officerLng =
    officer?.currentLongitude === null || officer?.currentLongitude === undefined
      ? NaN
      : Number(officer.currentLongitude)
  const incLat = Number(incident?.latitude)
  const incLng = Number(incident?.longitude)

  if (
    isValidGeoCoordinates(officerLat, officerLng) &&
    isValidGeoCoordinates(incLat, incLng)
  ) {
    distanceMeters = Math.round(
      calculateHaversineDistanceMeters(officerLat, officerLng, incLat, incLng)
    )
  }

  // Compute transparent score [0..100]
  let score = 0
  if (availabilityStatus === OFFICER_AVAILABILITY_STATUS.AVAILABLE) {
    score += 32
    reasons.push('Status is AVAILABLE')
  } else if (availabilityStatus === OFFICER_AVAILABILITY_STATUS.ON_DUTY) {
    score += 22
    reasons.push('Status is ON_DUTY (verify immediate readiness)')
  }

  if (freshness.isFresh) {
    score += 10
    reasons.push(`Recently active (${freshness.label})`)
  } else {
    reasons.push(`Availability freshness: ${freshness.label}`)
  }

  if (deptRank === 0) {
    score += 20
    reasons.push(`Primary department match (${department})`)
  } else if (deptRank > 0) {
    score += 14
    reasons.push(`Eligible department (${department})`)
  }

  if (distanceMeters !== null) {
    const proximityScore = Math.max(0, Math.round(22 * Math.max(0, 1 - distanceMeters / 15000)))
    score += proximityScore
    const distLabel =
      distanceMeters >= 1000
        ? `${(distanceMeters / 1000).toFixed(2)} km away`
        : `${distanceMeters} m away`
    reasons.push(`Geographic proximity: ${distLabel} (Haversine)`)
  } else if (zoneResult.matched) {
    score += Math.round(20 * zoneResult.score)
    reasons.push(zoneResult.reason)
  } else {
    reasons.push(`No verified officer GPS; evaluated via department & zone (${assignedZone || 'Unassigned'})`)
  }

  const capacityRatio =
    workload.maxWorkload > 0 ? workload.availableCapacity / workload.maxWorkload : 0
  score += Math.round(16 * capacityRatio)
  reasons.push(
    `Workload: ${workload.activeCount}/${workload.maxWorkload} active (${workload.availableCapacity} slot${workload.availableCapacity === 1 ? '' : 's'} free)`
  )

  if (workload.atCapacity && allowWorkloadOverride) {
    reasons.push('Requires supervisor workload-limit override with mandatory reason')
  }

  const eligible = blockingReasons.length === 0

  return {
    officerId,
    name: officer?.fullName || officer?.name || 'Traffic Official',
    employeeId: officer?.employeeId || officer?.badgeNumber || '',
    designation: officer?.designation || 'Traffic Police Officer',
    department,
    assignedZone,
    staffRole,
    availabilityStatus,
    freshness,
    workload,
    distanceMeters,
    zoneMatched: zoneResult.matched,
    eligible,
    score: eligible ? Math.min(100, score) : 0,
    reasons,
    blockingReasons,
    requiresWorkloadOverride: workload.atCapacity,
  }
}

/**
 * Recommends eligible internal officers for a Master Emergency Incident.
 * Never invents coordinates, never recommends unauthorized officers, and
 * always preserves incident visibility even when zero officers are eligible.
 */
export function recommendOfficersForEmergency(
  incident,
  officers = [],
  allAssignments = [],
  options = {}
) {
  const evaluated = (Array.isArray(officers) ? officers : []).map((officer) =>
    evaluateOfficerEligibility(officer, incident, allAssignments, options)
  )

  const eligibleOfficers = evaluated
    .filter((item) => item.eligible)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      if (a.workload.activeCount !== b.workload.activeCount) {
        return a.workload.activeCount - b.workload.activeCount
      }
      const distA = a.distanceMeters ?? Infinity
      const distB = b.distanceMeters ?? Infinity
      if (distA !== distB) return distA - distB
      return a.name.localeCompare(b.name)
    })

  const ineligibleOfficers = evaluated
    .filter((item) => !item.eligible)
    .sort((a, b) => a.name.localeCompare(b.name))

  return {
    incidentId: incident?.incidentId || incident?.id || '',
    requiredRole: options.requiredRole || 'Lead Traffic Officer',
    eligibleOfficers,
    ineligibleOfficers,
    allBusyOrUnavailable: eligibleOfficers.length === 0,
    advisoryNotice: RECOMMENDATION_ADVISORY_NOTICE,
  }
}
