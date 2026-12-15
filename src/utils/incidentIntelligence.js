/**
 * Deterministic Incident Intelligence Engine:
 * - Duplicate Incident Detection (geographic proximity + category + time + text similarity)
 * - Auditable Incident Lifecycle Timeline
 * - Resolution & SLA Metrics with explicit dataset & reporting period disclosures
 */

const EARTH_RADIUS_KM = 6371

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  if (
    !Number.isFinite(Number(lat1)) ||
    !Number.isFinite(Number(lng1)) ||
    !Number.isFinite(Number(lat2)) ||
    !Number.isFinite(Number(lng2))
  ) {
    return null
  }
  const toRad = (deg) => (Number(deg) * Math.PI) / 180
  const dLat = toRad(Number(lat2) - Number(lat1))
  const dLng = toRad(Number(lng2) - Number(lng1))
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Number((EARTH_RADIUS_KM * c).toFixed(2))
}

function tokenizeText(str) {
  return new Set(
    String(str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  )
}

export function computeTextSimilarity(a, b) {
  const setA = tokenizeText(a)
  const setB = tokenizeText(b)
  if (setA.size === 0 || setB.size === 0) return 0
  let intersection = 0
  for (const token of setA) {
    if (setB.has(token)) intersection += 1
  }
  const union = setA.size + setB.size - intersection
  return union > 0 ? Number((intersection / union).toFixed(2)) : 0
}

function parseTimestampMs(value) {
  if (!value) return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value?.toDate === 'function') return value.toDate().getTime()
  if (typeof value?.seconds === 'number') return value.seconds * 1000
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Detects potential duplicate incident reports deterministically.
 * Never auto-merges; returns explainable suggestions for admin confirmation.
 */
export function detectDuplicateIncidents(
  incidents = [],
  { maxDistanceKm = 0.6, maxMinutesApart = 180, minTextSimilarity = 0.25 } = {}
) {
  const candidates = incidents.filter(
    (i) => i && !['Rejected', 'Resolved'].includes(i.status)
  )
  const suggestions = []

  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const a = candidates[i]
      const b = candidates[j]
      if (a.category !== b.category) continue

      const reasons = []
      let score = 0

      // 1. Geographic proximity (if both have genuine GPS)
      const distKm =
        a.latitude != null &&
        a.longitude != null &&
        b.latitude != null &&
        b.longitude != null
          ? haversineDistanceKm(a.latitude, a.longitude, b.latitude, b.longitude)
          : null

      if (distKm != null && distKm <= maxDistanceKm) {
        score += 45
        reasons.push(`Within ${distKm} km geographic proximity`)
      }

      // 2. Time proximity
      const tsA = parseTimestampMs(a.createdAtMs || a.createdAt || a.createdIsoDate)
      const tsB = parseTimestampMs(b.createdAtMs || b.createdAt || b.createdIsoDate)
      let minutesApart = null
      if (tsA != null && tsB != null) {
        minutesApart = Math.round(Math.abs(tsA - tsB) / 60000)
        if (minutesApart <= maxMinutesApart) {
          score += 25
          reasons.push(`Reported within ${minutesApart} minutes`)
        }
      } else if (a.createdIsoDate && a.createdIsoDate === b.createdIsoDate) {
        score += 20
        reasons.push(`Reported on the same date (${a.createdIsoDate})`)
      }

      // 3. Location & description similarity
      const locSim = computeTextSimilarity(a.location, b.location)
      const descSim = computeTextSimilarity(a.description, b.description)
      const bestSim = Math.max(locSim, descSim)
      if (locSim >= minTextSimilarity) {
        score += 30
        reasons.push(`Matching location keywords (${Math.round(locSim * 100)}%)`)
      }
      if (descSim >= minTextSimilarity) {
        score += 20
        reasons.push(`Similar description (${Math.round(descSim * 100)}%)`)
      }

      if (score >= 55 && reasons.length >= 2) {
        suggestions.push({
          pairId: `${a.incidentId}::${b.incidentId}`,
          primaryIncident: a,
          duplicateCandidate: b,
          confidenceScore: Math.min(99, score),
          distanceKm: distKm,
          minutesApart,
          textSimilarity: bestSim,
          reasons,
        })
      }
    }
  }

  return suggestions.sort((x, y) => y.confidenceScore - x.confidenceScore)
}

/**
 * Builds an auditable lifecycle timeline for a single incident.
 */
export function buildIncidentTimeline(incident, activityLogs = []) {
  if (!incident) return []
  const events = []

  events.push({
    stage: 'Submission',
    actor: `${incident.reporterName || 'Reporter'} (${incident.reporterRole || 'citizen'})`,
    timestamp: incident.createdAt || incident.createdIsoDate || 'Recorded',
    status: 'Submitted',
    detail: `${incident.category} (${incident.severity}) reported at ${incident.location}.`,
  })

  // Merge matching Firestore activity logs for this incident
  const relatedLogs = (activityLogs || [])
    .filter((log) => log.targetId === incident.incidentId)
    .slice()
    .reverse()

  for (const log of relatedLogs) {
    if (log.action === 'Incident Reported') continue
    let stage = 'Investigation'
    if (/Assigned/i.test(log.action)) stage = 'Assignment'
    else if (/Under Review/i.test(log.action)) stage = 'Review'
    else if (/Acknowledged/i.test(log.action)) stage = 'Officer Acknowledgement'
    else if (/In Progress/i.test(log.action)) stage = 'Investigation'
    else if (/Resolved/i.test(log.action)) stage = 'Resolution'
    else if (/Rejected|Closed/i.test(log.action)) stage = 'Closure'

    events.push({
      stage,
      actor: `${log.actorName || 'Operator'} (${log.actorRole || 'system'})`,
      timestamp: log.timestamp || 'Recorded',
      status: log.action,
      detail: log.description || log.action,
    })
  }

  // Fallback lifecycle milestones from incident fields if activity logs weren't fetched
  if (relatedLogs.length === 0) {
    if (incident.assignedOfficerName) {
      events.push({
        stage: 'Assignment',
        actor: 'Administrator',
        timestamp: incident.updatedAt || 'Recorded',
        status: 'Assigned',
        detail: `Assigned to ${incident.assignedOfficerName}.`,
      })
    }
    if (incident.status === 'In Progress') {
      events.push({
        stage: 'Investigation',
        actor: incident.assignedOfficerName || 'Assigned Officer',
        timestamp: incident.updatedAt || 'Recorded',
        status: 'In Progress',
        detail: incident.resolutionNotes || 'Field unit actively investigating incident.',
      })
    }
    if (incident.status === 'Resolved' || incident.status === 'Rejected') {
      events.push({
        stage: incident.status === 'Resolved' ? 'Resolution' : 'Closure',
        actor: incident.assignedOfficerName || 'Administrator',
        timestamp: incident.updatedAt || 'Recorded',
        status: incident.status,
        detail: incident.resolutionNotes || `Marked ${incident.status}.`,
      })
    }
  }

  return events
}

/**
 * Computes transparent resolution & workload metrics across an incident dataset.
 */
export function computeIncidentResolutionMetrics(incidents = []) {
  const total = incidents.length
  if (total === 0) {
    return {
      total: 0,
      unresolvedCount: 0,
      resolvedCount: 0,
      reopenedCount: 0,
      avgResolutionMinutes: null,
      avgResolutionLabel: 'Insufficient Data',
      categoryTrends: [],
      reportingPeriod: 'No incidents recorded',
    }
  }

  const dates = incidents
    .map((i) => i.createdIsoDate)
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort()
  const reportingPeriod =
    dates.length > 0
      ? dates[0] === dates[dates.length - 1]
        ? dates[0]
        : `${dates[0]} to ${dates[dates.length - 1]}`
      : 'Active Firestore Dataset'

  let unresolvedCount = 0
  let resolvedCount = 0
  let reopenedCount = 0
  const resolutionDurationsMin = []
  const categoryMap = new Map()

  for (const inc of incidents) {
    if (inc.status === 'Resolved') resolvedCount += 1
    else if (inc.status !== 'Rejected') unresolvedCount += 1
    if (inc.reopenedCount > 0) reopenedCount += 1

    const cat = inc.category || 'Other'
    const entry = categoryMap.get(cat) || { category: cat, total: 0, unresolved: 0, critical: 0 }
    entry.total += 1
    if (!['Resolved', 'Rejected'].includes(inc.status)) entry.unresolved += 1
    if (inc.severity === 'Critical') entry.critical += 1
    categoryMap.set(cat, entry)

    if (inc.status === 'Resolved') {
      const startMs = parseTimestampMs(inc.createdAtMs || inc.createdAt)
      const endMs = parseTimestampMs(inc.resolvedAtMs || inc.updatedAtMs || inc.updatedAt)
      if (startMs != null && endMs != null && endMs >= startMs) {
        resolutionDurationsMin.push(Math.round((endMs - startMs) / 60000))
      }
    }
  }

  const avgResolutionMinutes =
    resolutionDurationsMin.length > 0
      ? Math.round(
          resolutionDurationsMin.reduce((s, v) => s + v, 0) /
            resolutionDurationsMin.length
        )
      : null

  const avgResolutionLabel =
    avgResolutionMinutes == null
      ? 'Insufficient Timestamps'
      : avgResolutionMinutes < 60
        ? `${avgResolutionMinutes} min`
        : `${(avgResolutionMinutes / 60).toFixed(1)} hrs`

  const categoryTrends = Array.from(categoryMap.values()).sort(
    (a, b) => b.total - a.total
  )

  return {
    total,
    unresolvedCount,
    resolvedCount,
    reopenedCount,
    avgResolutionMinutes,
    avgResolutionLabel,
    categoryTrends,
    reportingPeriod,
  }
}
