import { haversineDistanceKm } from './incidentIntelligence.js'

/**
 * Deterministic Intelligent Incident Dispatch & Officer Workload Engine.
 *
 * Principles:
 * - Zero fabricated AI claims or invented officer GPS locations.
 * - Every priority score and officer recommendation exposes its exact deterministic factors.
 * - Never auto-assigns critical incidents; requires authorized human confirmation.
 * - Enforces conflict-of-interest checks (officers cannot be assigned to self-reported incidents).
 */

export const OFFICER_AVAILABILITY_STATES = [
  'Available',
  'On Duty',
  'Assigned',
  'Busy',
  'Temporarily Unavailable',
  'Off Duty',
]

const CATEGORY_RISK_WEIGHTS = {
  'Road Accident': 34,
  'Emergency Situation': 36,
  'Broken Traffic Signal': 26,
  'Public Safety Hazard': 28,
  'Road Blockage': 22,
  'Traffic Congestion': 16,
  'Road Damage': 14,
  Other: 10,
}

const SEVERITY_WEIGHTS = {
  Critical: 32,
  High: 22,
  Medium: 12,
  Low: 5,
}

const COMPLEXITY_POINTS = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
}

function parseMs(val) {
  if (!val) return null
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val?.toDate === 'function') return val.toDate().getTime()
  if (typeof val?.seconds === 'number') return val.seconds * 1000
  const parsed = Date.parse(String(val))
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Transparent deterministic Incident Priority Engine.
 */
export function computeIncidentPriority(incident, nowMs = Date.now()) {
  if (!incident) {
    return { score: 0, level: 'Low', factors: [] }
  }

  const factors = []
  let score = 0

  // 1. Category impact
  const catPts = CATEGORY_RISK_WEIGHTS[incident.category] ?? 10
  score += catPts
  factors.push({
    label: 'Category Risk',
    points: catPts,
    detail: `${incident.category || 'Other'} (+${catPts})`,
  })

  // 2. Reported severity
  const sevPts = SEVERITY_WEIGHTS[incident.severity] ?? 12
  score += sevPts
  factors.push({
    label: 'Reported Severity',
    points: sevPts,
    detail: `${incident.severity || 'Medium'} (+${sevPts})`,
  })

  // 3. Public safety impact
  const desc = String(incident.description || '').toLowerCase()
  const highImpactKeyword = /(injury|ambulance|fire|blocked|school|hospital|crash|collision|live wire|flood)/.test(
    desc
  )
  if (incident.isPublicAdvisory || highImpactKeyword) {
    const safetyPts = 12
    score += safetyPts
    factors.push({
      label: 'Public Safety Impact',
      points: safetyPts,
      detail: incident.isPublicAdvisory
        ? 'Active public advisory corridor (+12)'
        : 'High-impact safety keywords detected (+12)',
    })
  }

  // 4. Time since report (for open incidents)
  const isClosed = ['Resolved', 'Rejected'].includes(incident.status)
  const createdMs = parseMs(incident.createdAtMs || incident.createdAt || incident.createdIsoDate)
  if (!isClosed && createdMs != null && nowMs >= createdMs) {
    const elapsedMin = Math.round((nowMs - createdMs) / 60000)
    const waitPts = elapsedMin >= 180 ? 15 : elapsedMin >= 60 ? 10 : elapsedMin >= 20 ? 5 : 0
    if (waitPts > 0) {
      score += waitPts
      factors.push({
        label: 'Wait Duration',
        points: waitPts,
        detail: `Open for ${elapsedMin >= 60 ? `${(elapsedMin / 60).toFixed(1)} hrs` : `${elapsedMin} min`} (+${waitPts})`,
      })
    }
  }

  // 5. Operational triage status
  if (incident.status === 'Submitted' && !incident.assignedOfficerId) {
    score += 8
    factors.push({
      label: 'Unassigned Queue',
      points: 8,
      detail: 'Awaiting initial triage & officer assignment (+8)',
    })
  } else if (incident.status === 'Under Review') {
    score += 4
    factors.push({
      label: 'Under Review',
      points: 4,
      detail: 'Pending dispatch confirmation (+4)',
    })
  }

  const boundedScore = Math.min(100, Math.max(0, score))
  const level =
    boundedScore >= 72
      ? 'Critical'
      : boundedScore >= 52
        ? 'High'
        : boundedScore >= 32
          ? 'Medium'
          : 'Low'

  return { score: boundedScore, level, factors }
}

/**
 * Computes per-officer workload metrics using real Firestore incidents & violations.
 */
export function computeOfficerWorkloadSummary(
  officers = [],
  incidents = [],
  violations = []
) {
  return officers.map((off) => {
    const offId = off.id || off.uid
    const offIncidents = incidents.filter((i) => i.assignedOfficerId === offId)
    const offViolations = violations.filter((v) => v.assignedOfficerId === offId)

    const activeIncidents = offIncidents.filter(
      (i) => !['Resolved', 'Rejected'].includes(i.status)
    )
    const completedIncidents = offIncidents.filter((i) => i.status === 'Resolved')
    const pendingViolations = offViolations.filter((v) =>
      ['Pending Review', 'Assigned', 'Under Review'].includes(v.reviewStatus)
    )
    const completedViolations = offViolations.filter((v) =>
      ['Approved', 'Rejected', 'Challan Issued'].includes(v.reviewStatus)
    )

    const complexityScore = activeIncidents.reduce(
      (sum, inc) => sum + (COMPLEXITY_POINTS[inc.severity] || 2),
      pendingViolations.length
    )

    const assignedCases = offIncidents.length + offViolations.length
    const pendingTasks = activeIncidents.length + pendingViolations.length
    const completedTasks = completedIncidents.length + completedViolations.length

    const loadStatus =
      complexityScore >= 12 || pendingTasks >= 6
        ? 'Overloaded'
        : complexityScore >= 6 || pendingTasks >= 3
          ? 'Elevated'
          : 'Balanced'

    return {
      officerId: offId,
      name: off.name || off.fullName || offId,
      badgeNumber: off.badgeNumber || '',
      assignedZone: off.assignedZone || 'Unassigned Zone',
      availability: off.availabilityStatus || (off.status === 'Active' ? 'Available' : 'Off Duty'),
      assignedCases,
      pendingTasks,
      completedTasks,
      activeIncidentsCount: activeIncidents.length,
      complexityScore,
      loadStatus,
    }
  })
}

/**
 * Deterministic Officer Recommendation Engine for a specific incident.
 * Never invents GPS coordinates; only computes distance when fresh officer GPS exists.
 */
export function recommendOfficersForIncident(
  incident,
  officers = [],
  incidents = [],
  violations = []
) {
  if (!incident) return []
  const workloads = computeOfficerWorkloadSummary(officers, incidents, violations)
  const workloadById = new Map(workloads.map((w) => [w.officerId, w]))

  const incLocation = String(incident.location || '').toLowerCase()
  const incCategory = String(incident.category || '').toLowerCase()

  return officers
    .map((off) => {
      const offId = off.id || off.uid
      const wl = workloadById.get(offId) || {
        pendingTasks: 0,
        activeIncidentsCount: 0,
        complexityScore: 0,
        availability: 'Available',
      }
      const availability = off.availabilityStatus || wl.availability || 'Available'
      const isConflict = Boolean(incident.reporterId && incident.reporterId === offId)
      const isUnavailable = ['Off Duty', 'Temporarily Unavailable'].includes(availability) ||
        off.status === 'Suspended' ||
        off.status === 'On Leave'

      let score = 50
      const reasons = []

      // 1. Conflict of interest guard
      if (isConflict) {
        score = 0
        reasons.push('Conflict-of-interest guard: submitting officer cannot self-triage')
      }

      // 2. Availability weight
      if (!isConflict) {
        if (availability === 'Available') {
          score += 30
          reasons.push('Availability: Available (+30)')
        } else if (availability === 'On Duty') {
          score += 22
          reasons.push('Availability: On Duty (+22)')
        } else if (availability === 'Assigned') {
          score += 8
          reasons.push('Availability: Assigned (+8)')
        } else if (availability === 'Busy') {
          score -= 18
          reasons.push('Availability: Busy (-18)')
        } else {
          score -= 45
          reasons.push(`Availability: ${availability} (-45)`)
        }
      }

      // 3. Genuine GPS distance (ONLY when both incident & officer have real coordinates)
      let distanceKm = null
      let estimatedResponseMin = null
      if (
        !isConflict &&
        incident.latitude != null &&
        incident.longitude != null &&
        off.lastLocationLat != null &&
        off.lastLocationLng != null
      ) {
        distanceKm = haversineDistanceKm(
          incident.latitude,
          incident.longitude,
          off.lastLocationLat,
          off.lastLocationLng
        )
        if (distanceKm != null) {
          estimatedResponseMin = Math.max(2, Math.round((distanceKm / 25) * 60))
          const distBonus = distanceKm <= 2 ? 20 : distanceKm <= 5 ? 12 : distanceKm <= 10 ? 4 : -6
          score += distBonus
          reasons.push(`Verified GPS distance: ${distanceKm} km (~${estimatedResponseMin} min)`)
        }
      } else if (!isConflict) {
        reasons.push('GPS distance: Not shared (permission-gated)')
      }

      // 4. Workload & complexity balancing
      if (!isConflict) {
        const loadPenalty = Math.min(35, wl.pendingTasks * 6 + wl.complexityScore * 2)
        score -= loadPenalty
        reasons.push(
          `Current workload: ${wl.pendingTasks} active tasks, complexity ${wl.complexityScore}`
        )
      }

      // 5. Zone / skill match
      if (!isConflict) {
        const zoneLower = String(off.assignedZone || '').toLowerCase()
        const zoneWords = zoneLower.split(/[^a-z0-9]+/).filter((w) => w.length >= 4)
        const zoneHit = zoneWords.some((w) => incLocation.includes(w))
        if (zoneHit) {
          score += 12
          reasons.push(`Zone match: ${off.assignedZone} (+12)`)
        }
        const skills = Array.isArray(off.skills) ? off.skills : []
        const skillHit = skills.some((s) => incCategory.includes(String(s).toLowerCase()))
        if (skillHit) {
          score += 10
          reasons.push('Matched incident specialization (+10)')
        }
      }

      const finalScore = Math.max(0, Math.min(100, Math.round(score)))
      let recommendation = 'Suitable'
      if (isConflict) recommendation = 'Conflict Blocked'
      else if (isUnavailable) recommendation = 'Unavailable'
      else if (finalScore >= 75) recommendation = 'Highly Suitable'
      else if (finalScore >= 50) recommendation = 'Suitable'
      else recommendation = 'Heavy Workload'

      return {
        officer: off,
        officerId: offId,
        name: off.name || off.fullName || offId,
        assignedZone: off.assignedZone || 'Unassigned Zone',
        availability,
        score: finalScore,
        recommendation,
        conflictOfInterest: isConflict,
        eligible: !isConflict && !isUnavailable,
        distanceKm,
        estimatedResponseMin,
        currentAssignments: wl.pendingTasks,
        complexityScore: wl.complexityScore,
        reasons,
      }
    })
    .sort((a, b) => b.score - a.score)
}

/**
 * Configurable Escalation Rule Evaluator for authorized Administrators.
 */
export function evaluateEscalations(
  incidents = [],
  emergencies = [],
  rules = {
    criticalUnassignedMinutes: 15,
    highWaitingMinutes: 60,
    emergencyActiveMinutes: 45,
  },
  nowMs = Date.now()
) {
  const alerts = []

  for (const inc of incidents) {
    if (['Resolved', 'Rejected'].includes(inc.status)) continue
    const priority = computeIncidentPriority(inc, nowMs)
    const createdMs = parseMs(inc.createdAtMs || inc.createdAt || inc.createdIsoDate)
    const elapsedMin =
      createdMs != null && nowMs >= createdMs
        ? Math.round((nowMs - createdMs) / 60000)
        : 0

    if (
      (inc.severity === 'Critical' || priority.level === 'Critical') &&
      !inc.assignedOfficerId &&
      elapsedMin >= rules.criticalUnassignedMinutes
    ) {
      alerts.push({
        id: `ESC-CRIT-${inc.incidentId}`,
        level: 'Critical',
        targetType: 'Incident',
        targetId: inc.incidentId,
        rule: `Critical incident unassigned > ${rules.criticalUnassignedMinutes} min`,
        message: `${inc.category} at ${inc.location} has been unassigned for ${elapsedMin} min.`,
      })
    } else if (
      (inc.severity === 'High' || priority.level === 'High') &&
      inc.status === 'Submitted' &&
      elapsedMin >= rules.highWaitingMinutes
    ) {
      alerts.push({
        id: `ESC-HIGH-${inc.incidentId}`,
        level: 'High',
        targetType: 'Incident',
        targetId: inc.incidentId,
        rule: `High-priority incident waiting > ${rules.highWaitingMinutes} min`,
        message: `${inc.category} (${inc.incidentId}) at ${inc.location} awaits review (${elapsedMin} min).`,
      })
    }
  }

  for (const emg of emergencies) {
    if (emg.status !== 'Active') continue
    const createdMs = parseMs(emg.createdAtMs || emg.createdAt)
    const elapsedMin =
      createdMs != null && nowMs >= createdMs
        ? Math.round((nowMs - createdMs) / 60000)
        : 0
    if (elapsedMin >= rules.emergencyActiveMinutes) {
      alerts.push({
        id: `ESC-EMG-${emg.emergencyId}`,
        level: 'Critical',
        targetType: 'Emergency',
        targetId: emg.emergencyId,
        rule: `Emergency corridor active > ${rules.emergencyActiveMinutes} min`,
        message: `${emg.vehicleCategory} corridor (${emg.originName} -> ${emg.destinationName}) remains unresolved.`,
      })
    }
  }

  return alerts
}
