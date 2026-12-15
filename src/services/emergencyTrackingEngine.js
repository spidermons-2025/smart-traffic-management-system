/**
 * Step 7: Emergency Live Map, Citizen Tracking, Officer Location Sharing & Response History Engine.
 * Pure, deterministic helpers shared by UI components, Firebase services, and unit tests.
 */

import {
  ASSIGNMENT_STATUS,
  EMERGENCY_STATUS,
} from '../constants/emergencyConstants.js'

export const LOCATION_STALE_THRESHOLD_MS = 3 * 60 * 1000 // 3 minutes
export const LOCATION_RATE_LIMIT_MS = 15 * 1000 // 15 seconds minimum between GPS writes

export const RESOLUTION_CATEGORIES = [
  'Traffic Cleared',
  'Medical Assistance Handed Over',
  'Vehicle Breakdown Cleared',
  'Hazard Removed',
  'Signal Restored',
  'False Alarm Verified',
  'Other Authorized Action',
]

export const RESOLUTION_APPROVAL_STATUS = {
  PENDING_REVIEW: 'PENDING',
  INFO_REQUESTED: 'INFO_REQUESTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
}

/**
 * Validates geographic coordinates. Rejects null, NaN, out-of-range, or (0, 0) placeholder coordinates.
 */
export function isValidGeoCoordinate(lat, lng) {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return false
  const numLat = Number(lat)
  const numLng = Number(lng)
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return false
  if (numLat === 0 && numLng === 0) return false
  if (numLat < -90 || numLat > 90 || numLng < -180 || numLng > 180) return false
  return true
}

export function extractIncidentCoordinates(incident) {
  if (!incident || typeof incident !== 'object') return null
  const lat =
    incident.lat ??
    incident.latitude ??
    incident.location?.lat ??
    incident.coordinates?.lat
  const lng =
    incident.lng ??
    incident.longitude ??
    incident.location?.lng ??
    incident.coordinates?.lng
  if (!isValidGeoCoordinate(lat, lng)) return null
  return { lat: Number(lat), lng: Number(lng) }
}

export function resolveMarkerVisualState(incident) {
  const priority = String(incident?.priority || 'medium').toLowerCase()
  const status = String(incident?.status || EMERGENCY_STATUS.REPORTED).toUpperCase()

  let assignmentState = 'unassigned'
  if (
    status === EMERGENCY_STATUS.RESOLVED ||
    status === EMERGENCY_STATUS.CLOSED
  ) {
    assignmentState = 'resolved'
  } else if (
    status === EMERGENCY_STATUS.RESPONDING ||
    status === EMERGENCY_STATUS.ON_SCENE
  ) {
    assignmentState = 'responding'
  } else if (
    incident?.leadOfficerId ||
    incident?.assignedOfficerId ||
    status === EMERGENCY_STATUS.ASSIGNED ||
    status === EMERGENCY_STATUS.ACCEPTED
  ) {
    assignmentState = 'assigned'
  }

  const priorityColorMap = {
    critical: '#DC2626',
    high: '#EA580C',
    medium: '#D97706',
    low: '#0284C7',
  }

  return {
    priority,
    assignmentState,
    color: priorityColorMap[priority] || '#0284C7',
  }
}

/**
 * Splits Master Incidents into valid map markers and incidents without valid coordinates.
 * Never fabricates coordinates.
 */
export function buildEmergencyMapMarkers(incidents = []) {
  const markers = []
  const missingCoordinates = []

  for (const inc of incidents) {
    if (!inc || !inc.id) continue
    const coords = extractIncidentCoordinates(inc)
    if (!coords) {
      missingCoordinates.push(inc)
      continue
    }
    const visual = resolveMarkerVisualState(inc)
    markers.push({
      id: inc.id,
      incidentId: inc.id,
      lat: coords.lat,
      lng: coords.lng,
      title: inc.title || inc.incidentType || inc.category || 'Emergency Incident',
      category: inc.incidentType || inc.category || 'Emergency',
      priority: visual.priority,
      assignmentState: visual.assignmentState,
      color: visual.color,
      status: inc.status || EMERGENCY_STATUS.REPORTED,
      totalReports: Number(inc.totalReports || 1),
      address: inc.address || inc.locationName || inc.assignedZone || inc.zone || 'Address not provided',
      zone: inc.assignedZone || inc.zone || inc.trafficZone || 'Unassigned Zone',
      assignedOfficerId: inc.leadOfficerId || inc.assignedOfficerId || null,
      assignedOfficerName: inc.assignedOfficerName || null,
      updatedAt: inc.updatedAt || inc.createdAt || null,
    })
  }

  return { markers, missingCoordinates }
}

export function toEpochMs(ts) {
  if (!ts) return null
  if (typeof ts?.toDate === 'function') return ts.toDate().getTime()
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000
  if (ts instanceof Date) return ts.getTime()
  const parsed = Date.parse(String(ts))
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Generates an honest, chronological Citizen Response Timeline strictly from trusted backend milestones.
 * Never marks an officer as responding merely because an assignment exists,
 * and never marks on-scene without explicit confirmation.
 */
export function buildCitizenResponseTimeline(
  incident = null,
  citizenReport = null,
  assignments = []
) {
  const milestones = []
  const acceptedOrActiveAsn = (assignments || []).find((a) =>
    [
      ASSIGNMENT_STATUS.ACCEPTED,
      ASSIGNMENT_STATUS.COMPLETED,
    ].includes(a.status)
  )
  const anyOfferedAsn = (assignments || []).find((a) =>
    [
      ASSIGNMENT_STATUS.OFFERED,
      ASSIGNMENT_STATUS.ACCEPTED,
      ASSIGNMENT_STATUS.COMPLETED,
    ].includes(a.status)
  )

  // 1. Emergency Report Submitted
  if (citizenReport?.createdAt || incident?.createdAt) {
    milestones.push({
      key: 'REPORT_SUBMITTED',
      title: 'Emergency Report Submitted',
      timestamp: citizenReport?.createdAt || incident?.createdAt,
      status: 'completed',
      description: `Your report (${citizenReport?.id || 'Submitted'}) was recorded in Firestore.`,
      role: 'Citizen',
    })
  }

  // 2. Report Under Review
  const status = String(incident?.status || '').toUpperCase()
  if (
    incident &&
    [
      EMERGENCY_STATUS.UNDER_REVIEW,
      EMERGENCY_STATUS.VERIFIED,
      EMERGENCY_STATUS.PENDING_ASSIGNMENT,
      EMERGENCY_STATUS.ASSIGNED,
      EMERGENCY_STATUS.ACCEPTED,
      EMERGENCY_STATUS.RESPONDING,
      EMERGENCY_STATUS.ON_SCENE,
      EMERGENCY_STATUS.RESOLVED,
      EMERGENCY_STATUS.CLOSED,
    ].includes(status)
  ) {
    milestones.push({
      key: 'UNDER_REVIEW',
      title: 'Report Under Review',
      timestamp: incident.reviewedAt || incident.updatedAt || incident.createdAt,
      status: 'completed',
      description: 'Traffic Command is reviewing the emergency intake.',
      role: 'Traffic Command',
    })
  }

  // 3. Incident Verified
  if (
    incident?.verifiedAt ||
    [
      EMERGENCY_STATUS.VERIFIED,
      EMERGENCY_STATUS.PENDING_ASSIGNMENT,
      EMERGENCY_STATUS.ASSIGNED,
      EMERGENCY_STATUS.ACCEPTED,
      EMERGENCY_STATUS.RESPONDING,
      EMERGENCY_STATUS.ON_SCENE,
      EMERGENCY_STATUS.RESOLVED,
      EMERGENCY_STATUS.CLOSED,
    ].includes(status)
  ) {
    milestones.push({
      key: 'INCIDENT_VERIFIED',
      title: 'Incident Verified',
      timestamp: incident.verifiedAt || incident.updatedAt,
      status: 'completed',
      description: `Master Incident ${incident.id} verified for official coordination.`,
      role: 'Traffic Command',
    })
  }

  // 4. Officer Assigned
  if (anyOfferedAsn || incident?.assignedAt) {
    milestones.push({
      key: 'OFFICER_ASSIGNED',
      title: 'Officer Assigned',
      timestamp: anyOfferedAsn?.offeredAt || anyOfferedAsn?.createdAt || incident?.assignedAt,
      status: 'completed',
      description: 'An authorized responder assignment was issued.',
      role: 'Dispatcher',
    })
  }

  // 5. Officer Accepted Assignment
  if (acceptedOrActiveAsn?.acceptedAt || incident?.acceptedAt) {
    milestones.push({
      key: 'OFFICER_ACCEPTED',
      title: 'Officer Accepted Assignment',
      timestamp: acceptedOrActiveAsn?.acceptedAt || incident?.acceptedAt,
      status: 'completed',
      description: 'Assigned officer confirmed and accepted the dispatch.',
      role: 'Traffic Officer',
    })
  }

  // 6. Officer Started Responding (strictly requires explicit respondingAt / RESPONDING)
  const respondingTs =
    acceptedOrActiveAsn?.respondingAt || incident?.respondingAt || null
  if (respondingTs) {
    milestones.push({
      key: 'OFFICER_RESPONDING',
      title: 'Officer Started Responding',
      timestamp: respondingTs,
      status: 'completed',
      description: 'Assigned officer confirmed active en-route response.',
      role: 'Traffic Officer',
    })
  }

  // 7. Officer Reached Incident Location (strictly requires explicit onSceneAt)
  const onSceneTs =
    acceptedOrActiveAsn?.onSceneAt || incident?.onSceneAt || null
  if (onSceneTs) {
    milestones.push({
      key: 'OFFICER_ON_SCENE',
      title: 'Officer Reached Incident Location',
      timestamp: onSceneTs,
      status: 'completed',
      description: 'Responder confirmed arrival at the incident location.',
      role: 'Traffic Officer',
    })
  }

  // 8. Resolution In Progress
  const handlingTs =
    acceptedOrActiveAsn?.handlingStartedAt || incident?.handlingStartedAt || null
  if (handlingTs) {
    milestones.push({
      key: 'RESOLUTION_IN_PROGRESS',
      title: 'Resolution In Progress',
      timestamp: handlingTs,
      status: 'completed',
      description: 'On-scene traffic and safety mitigation is underway.',
      role: 'Traffic Officer',
    })
  }

  // 9. Incident Resolved
  if (
    status === EMERGENCY_STATUS.RESOLVED ||
    status === EMERGENCY_STATUS.CLOSED ||
    incident?.resolvedAt
  ) {
    milestones.push({
      key: 'INCIDENT_RESOLVED',
      title: 'Incident Resolved',
      timestamp: incident.resolvedAt || incident.resolutionSubmittedAt || incident.updatedAt,
      status: 'completed',
      description:
        incident.resolutionCategory
          ? `Resolved (${incident.resolutionCategory}).`
          : 'Emergency response marked resolved by authorized personnel.',
      role: 'Traffic Officer / Supervisor',
    })
  }

  // 10. Incident Closed
  if (status === EMERGENCY_STATUS.CLOSED || incident?.closedAt) {
    milestones.push({
      key: 'INCIDENT_CLOSED',
      title: 'Incident Closed',
      timestamp: incident.closedAt || incident.updatedAt,
      status: 'completed',
      description: 'Supervisor/Admin reviewed and closed the incident record.',
      role: 'Admin / Supervisor',
    })
  }

  return milestones.sort((a, b) => (toEpochMs(a.timestamp) || 0) - (toEpochMs(b.timestamp) || 0))
}

/**
 * Classifies officer location freshness visibly.
 */
export function classifyLocationFreshness(locationDoc, nowMs = Date.now()) {
  if (!locationDoc || !locationDoc.sharingEnabled) return 'off'
  const updatedMs = toEpochMs(locationDoc.updatedAt)
  if (!updatedMs) return 'stale'
  return nowMs - updatedMs <= LOCATION_STALE_THRESHOLD_MS ? 'live' : 'stale'
}

/**
 * Validates an officer's optional location update before writing to Firestore.
 */
export function validateOfficerLocationUpdate({
  lat,
  lng,
  accuracyMeters = null,
  sharingEnabled = false,
  activeAssignment = null,
  lastWriteMs = 0,
  nowMs = Date.now(),
}) {
  if (!sharingEnabled) {
    return { valid: true, mode: 'stop' }
  }
  if (!activeAssignment || activeAssignment.status !== ASSIGNMENT_STATUS.ACCEPTED) {
    return {
      valid: false,
      error: 'Location sharing is permitted only during an active accepted assignment.',
    }
  }
  if (!isValidGeoCoordinate(lat, lng)) {
    return {
      valid: false,
      error: 'Valid GPS coordinates are required to share location.',
    }
  }
  if (lastWriteMs && nowMs - lastWriteMs < LOCATION_RATE_LIMIT_MS) {
    return {
      valid: false,
      rateLimited: true,
      error: 'Location update rate-limited; waiting for next interval.',
    }
  }
  return {
    valid: true,
    mode: 'share',
    payload: {
      lat: Number(lat),
      lng: Number(lng),
      accuracyMeters: Number.isFinite(Number(accuracyMeters))
        ? Math.round(Number(accuracyMeters))
        : null,
    },
  }
}

/**
 * Sanitizes officer operational location for authorized Citizen view.
 * Rounds coordinates (~1.1km precision) and returns null unless explicitly shared & authorized.
 */
export function sanitizeOfficerLocationForCitizen(locationDoc, isAuthorizedCitizen) {
  if (!isAuthorizedCitizen) return null
  if (!locationDoc?.sharingEnabled || !locationDoc?.shareApproximateWithCitizen) {
    return null
  }
  if (!isValidGeoCoordinate(locationDoc.lat, locationDoc.lng)) return null
  return {
    approximateLat: Number(Number(locationDoc.lat).toFixed(2)),
    approximateLng: Number(Number(locationDoc.lng).toFixed(2)),
    freshness: classifyLocationFreshness(locationDoc),
    updatedAt: locationDoc.updatedAt || null,
  }
}

/**
 * Validates officer resolution submission before writing to Firestore.
 */
export function validateResolutionSubmission({
  resolutionCategory,
  workPerformed,
  actionTaken,
  resolutionNotes = '',
}) {
  if (!String(resolutionCategory || '').trim()) {
    return { valid: false, error: 'Resolution category is required.' }
  }
  if (String(workPerformed || '').trim().length < 5) {
    return { valid: false, error: 'Work performed must be at least 5 characters.' }
  }
  if (String(actionTaken || '').trim().length < 5) {
    return { valid: false, error: 'Action taken must be at least 5 characters.' }
  }
  return {
    valid: true,
    clean: {
      resolutionCategory: String(resolutionCategory).trim(),
      resolutionWorkPerformed: String(workPerformed).trim(),
      resolutionActionTaken: String(actionTaken).trim(),
      resolutionNotes: String(resolutionNotes || '').trim(),
    },
  }
}

export function canApproveOrCloseIncident(role) {
  const normalized = String(role || '').toLowerCase()
  return [
    'admin',
    'super_admin',
    'senior_officer',
    'department_manager',
  ].includes(normalized)
}
