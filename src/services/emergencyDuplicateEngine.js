/**
 * Smart Duplicate Detection Engine (Step 4).
 *
 * Pure, deterministic, configurable matching engine that evaluates an incoming
 * Citizen Emergency Report against active Master Emergency Incidents using:
 *   1. Geographic proximity (Haversine distance in meters)
 *   2. Temporal proximity (configurable per incident category)
 *   3. Emergency category & configurable compatibility rules
 *   4. Contextual/description/address & metadata similarity
 *   5. False-merge guards (resolved/merged exclusion, plate conflict, tie ambiguity)
 *
 * Never relies solely on coordinates or category, and never auto-merges
 * ambiguous or incompatible emergencies.
 */

import {
  ACTIVE_EMERGENCY_STATUSES,
  DUPLICATE_CONFIDENCE,
  isValidGeoCoordinates,
} from '../constants/emergencyConstants.js'

const EARTH_RADIUS_METERS = 6371000

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'from', 'that', 'this', 'have', 'been',
  'there', 'here', 'very', 'just', 'now', 'into', 'onto', 'over', 'under',
  'about', 'around', 'please', 'help', 'urgent', 'emergency', 'report', 'road',
  'street', 'lane', 'area', 'side', 'some', 'many', 'people', 'one', 'two',
  'are', 'was', 'were', 'has', 'had', 'not', 'but', 'its', 'our', 'their',
])

export const DEFAULT_DUPLICATE_MATCHING_CONFIG = {
  thresholds: {
    highConfidenceMinScore: 0.78,
    mediumConfidenceMinScore: 0.5,
    tieAmbiguityDelta: 0.08,
  },
  weights: {
    distance: 0.36,
    time: 0.24,
    category: 0.22,
    context: 0.18,
  },
  defaultWindow: {
    maxDistanceMeters: 250,
    highConfidenceDistanceMeters: 120,
    maxTimeWindowMinutes: 30,
    highConfidenceTimeWindowMinutes: 15,
  },
  categoryWindows: {
    'Road Accident': {
      maxDistanceMeters: 350,
      highConfidenceDistanceMeters: 160,
      maxTimeWindowMinutes: 45,
      highConfidenceTimeWindowMinutes: 20,
    },
    'Multi-Vehicle Collision': {
      maxDistanceMeters: 400,
      highConfidenceDistanceMeters: 180,
      maxTimeWindowMinutes: 50,
      highConfidenceTimeWindowMinutes: 25,
    },
    'Medical Emergency': {
      maxDistanceMeters: 250,
      highConfidenceDistanceMeters: 120,
      maxTimeWindowMinutes: 35,
      highConfidenceTimeWindowMinutes: 15,
    },
    'Ambulance Required': {
      maxDistanceMeters: 250,
      highConfidenceDistanceMeters: 120,
      maxTimeWindowMinutes: 35,
      highConfidenceTimeWindowMinutes: 15,
    },
    'Fire Emergency': {
      maxDistanceMeters: 450,
      highConfidenceDistanceMeters: 220,
      maxTimeWindowMinutes: 60,
      highConfidenceTimeWindowMinutes: 30,
    },
    'Fire Hazard': {
      maxDistanceMeters: 450,
      highConfidenceDistanceMeters: 220,
      maxTimeWindowMinutes: 60,
      highConfidenceTimeWindowMinutes: 30,
    },
    'Flood / Waterlogging': {
      maxDistanceMeters: 600,
      highConfidenceDistanceMeters: 300,
      maxTimeWindowMinutes: 180,
      highConfidenceTimeWindowMinutes: 90,
    },
    'Road Blockage': {
      maxDistanceMeters: 400,
      highConfidenceDistanceMeters: 200,
      maxTimeWindowMinutes: 90,
      highConfidenceTimeWindowMinutes: 45,
    },
    'Vehicle Breakdown': {
      maxDistanceMeters: 200,
      highConfidenceDistanceMeters: 100,
      maxTimeWindowMinutes: 40,
      highConfidenceTimeWindowMinutes: 18,
    },
    'Dangerous Driving / Road Rage': {
      maxDistanceMeters: 450,
      highConfidenceDistanceMeters: 180,
      maxTimeWindowMinutes: 20,
      highConfidenceTimeWindowMinutes: 10,
    },
    'Other Emergency': {
      maxDistanceMeters: 250,
      highConfidenceDistanceMeters: 120,
      maxTimeWindowMinutes: 30,
      highConfidenceTimeWindowMinutes: 15,
    },
  },
  /**
   * Symmetric configurable category compatibility rules.
   * Related categories can contribute to matching, but never auto-merge on
   * category relation alone — strong proximity, time, and context are required.
   */
  categoryCompatibility: {
    'Road Accident': {
      'Multi-Vehicle Collision': 0.92,
      'Medical Emergency': 0.78,
      'Ambulance Required': 0.82,
      'Fire Emergency': 0.7,
      'Fire Hazard': 0.7,
      'Road Blockage': 0.68,
    },
    'Multi-Vehicle Collision': {
      'Road Accident': 0.92,
      'Medical Emergency': 0.78,
      'Ambulance Required': 0.82,
      'Fire Emergency': 0.72,
      'Road Blockage': 0.72,
    },
    'Medical Emergency': {
      'Ambulance Required': 0.95,
      'Road Accident': 0.78,
      'Multi-Vehicle Collision': 0.78,
    },
    'Ambulance Required': {
      'Medical Emergency': 0.95,
      'Road Accident': 0.82,
      'Multi-Vehicle Collision': 0.82,
    },
    'Fire Emergency': {
      'Fire Hazard': 0.95,
      'Road Accident': 0.7,
      'Multi-Vehicle Collision': 0.72,
    },
    'Fire Hazard': {
      'Fire Emergency': 0.95,
      'Road Accident': 0.7,
    },
    'Flood / Waterlogging': {
      'Road Blockage': 0.7,
    },
    'Road Blockage': {
      'Flood / Waterlogging': 0.7,
      'Road Accident': 0.68,
      'Multi-Vehicle Collision': 0.72,
    },
  },
}

function toRadians(deg) {
  return (deg * Math.PI) / 180
}

/**
 * Calculates great-circle distance in meters between two WGS84 coordinates
 * using the Haversine formula.
 */
export function calculateHaversineDistanceMeters(lat1, lng1, lat2, lng2) {
  if (!isValidGeoCoordinates(lat1, lng1) || !isValidGeoCoordinates(lat2, lng2)) {
    return Infinity
  }
  const dLat = toRadians(lat2 - lat1)
  const dLng = toRadians(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_METERS * c
}

export function resolveTimestampMillis(value) {
  if (value === null || value === undefined) return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value instanceof Date) {
    const ms = value.getTime()
    return Number.isFinite(ms) ? ms : null
  }
  if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      const ms = value.toMillis()
      return Number.isFinite(ms) ? ms : null
    }
    if (typeof value.seconds === 'number') {
      return value.seconds * 1000 + Math.round((value.nanoseconds || 0) / 1e6)
    }
    if (typeof value._seconds === 'number') {
      return value._seconds * 1000 + Math.round((value._nanoseconds || 0) / 1e6)
    }
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function tokenizeText(text) {
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token))
  return new Set(cleaned)
}

function computeJaccardOverlap(setA, setB) {
  if (!setA.size || !setB.size) return 0
  let intersection = 0
  for (const token of setA) {
    if (setB.has(token)) intersection += 1
  }
  const union = setA.size + setB.size - intersection
  return union > 0 ? intersection / union : 0
}

/**
 * Extracts normalized Indian/general vehicle registration plate tokens
 * (e.g. WB02AB1234) so two reports citing DIFFERENT plates are not falsely merged.
 */
function extractPlateTokens(text, additionalDetails = {}) {
  const combined = `${String(text || '')} ${String(additionalDetails?.offendingVehicleNumber || '')}`
  const matches = combined.toUpperCase().match(/[A-Z]{2}[-\s]?\d{1,2}[-\s]?[A-Z]{1,3}[-\s]?\d{3,4}/g) || []
  return new Set(matches.map((m) => m.replace(/[-\s]/g, '')))
}

function hasContradictoryVehiclePlates(reportPlates, incidentPlates) {
  if (!reportPlates.size || !incidentPlates.size) return false
  for (const p of reportPlates) {
    if (incidentPlates.has(p)) return false
  }
  return true
}

export function getCategoryCompatibility(categoryA, categoryB, config = DEFAULT_DUPLICATE_MATCHING_CONFIG) {
  const a = String(categoryA || '').trim()
  const b = String(categoryB || '').trim()
  if (!a || !b) return { compatible: false, exact: false, score: 0 }
  if (a === b) return { compatible: true, exact: true, score: 1 }

  const matrix = config.categoryCompatibility || DEFAULT_DUPLICATE_MATCHING_CONFIG.categoryCompatibility
  const direct = matrix[a]?.[b]
  const reverse = matrix[b]?.[a]
  const compatScore = typeof direct === 'number' ? direct : typeof reverse === 'number' ? reverse : 0
  return {
    compatible: compatScore > 0,
    exact: false,
    score: compatScore,
  }
}

export function getEffectiveMatchingWindow(categoryA, categoryB, config = DEFAULT_DUPLICATE_MATCHING_CONFIG) {
  const windows = config.categoryWindows || DEFAULT_DUPLICATE_MATCHING_CONFIG.categoryWindows
  const fallback = config.defaultWindow || DEFAULT_DUPLICATE_MATCHING_CONFIG.defaultWindow
  const winA = windows[categoryA] || fallback
  const winB = windows[categoryB] || fallback
  return {
    maxDistanceMeters: Math.max(winA.maxDistanceMeters, winB.maxDistanceMeters),
    highConfidenceDistanceMeters: Math.min(
      winA.highConfidenceDistanceMeters,
      winB.highConfidenceDistanceMeters
    ),
    maxTimeWindowMinutes: Math.max(winA.maxTimeWindowMinutes, winB.maxTimeWindowMinutes),
    highConfidenceTimeWindowMinutes: Math.min(
      winA.highConfidenceTimeWindowMinutes,
      winB.highConfidenceTimeWindowMinutes
    ),
  }
}

/**
 * Evaluates a single candidate Master Incident against an incoming Citizen Report.
 * Returns null if the candidate fails hard exclusion guards (inactive, merged,
 * incompatible category, outside max distance, or outside max time window).
 */
export function evaluateCandidateMatch(report, incident, config = DEFAULT_DUPLICATE_MATCHING_CONFIG) {
  if (!report || !incident) return null

  // Guard 1: Never auto-link or suggest resolved, closed, cancelled, or already-merged incidents
  if (incident.mergedInto) return null
  if (!ACTIVE_EMERGENCY_STATUSES.includes(incident.status)) return null

  // Guard 2: Category compatibility
  const categoryResult = getCategoryCompatibility(
    report.incidentType,
    incident.incidentType,
    config
  )
  if (!categoryResult.compatible) return null

  const windowSpec = getEffectiveMatchingWindow(
    report.incidentType,
    incident.incidentType,
    config
  )

  // Guard 3: Geographic proximity via Haversine formula
  const distanceMeters = calculateHaversineDistanceMeters(
    Number(report.latitude),
    Number(report.longitude),
    Number(incident.latitude),
    Number(incident.longitude)
  )
  if (!Number.isFinite(distanceMeters) || distanceMeters > windowSpec.maxDistanceMeters) {
    return null
  }

  // Guard 4: Temporal proximity (using incident firstReportedAt / createdAt)
  const reportTimeMs =
    resolveTimestampMillis(report.submittedAt) ??
    resolveTimestampMillis(report.incidentOccurredAt) ??
    Date.now()
  const incidentTimeMs =
    resolveTimestampMillis(incident.firstReportedAt) ??
    resolveTimestampMillis(incident.createdAt) ??
    resolveTimestampMillis(incident.updatedAt)

  if (incidentTimeMs === null) return null
  const timeDiffMinutes = Math.abs(reportTimeMs - incidentTimeMs) / 60000
  if (timeDiffMinutes > windowSpec.maxTimeWindowMinutes) {
    return null
  }

  // Compute component scores [0..1]
  const distanceScore = Math.max(0, 1 - distanceMeters / windowSpec.maxDistanceMeters)
  const timeScore = Math.max(0, 1 - timeDiffMinutes / windowSpec.maxTimeWindowMinutes)
  const categoryScore = categoryResult.score

  // Contextual similarity: description tokens + address/landmark tokens + shared plates
  const reportDescTokens = tokenizeText(report.description)
  const incidentDescTokens = tokenizeText(`${incident.title || ''} ${incident.description || ''}`)
  const descOverlap = computeJaccardOverlap(reportDescTokens, incidentDescTokens)

  const reportAddrTokens = tokenizeText(report.address)
  const incidentAddrTokens = tokenizeText(incident.address)
  const addrOverlap = computeJaccardOverlap(reportAddrTokens, incidentAddrTokens)

  const reportPlates = extractPlateTokens(report.description, report.additionalDetails)
  const incidentPlates = extractPlateTokens(
    `${incident.title || ''} ${incident.description || ''}`,
    incident.additionalDetails
  )
  const plateConflict = hasContradictoryVehiclePlates(reportPlates, incidentPlates)
  const plateMatch =
    !plateConflict &&
    reportPlates.size > 0 &&
    incidentPlates.size > 0

  let contextScore = Math.min(1, descOverlap * 0.65 + addrOverlap * 0.35)
  if (plateMatch) {
    contextScore = Math.min(1, contextScore + 0.35)
  }
  if (plateConflict) {
    contextScore = 0
  }

  const weights = config.weights || DEFAULT_DUPLICATE_MATCHING_CONFIG.weights
  let totalScore =
    distanceScore * weights.distance +
    timeScore * weights.time +
    categoryScore * weights.category +
    contextScore * weights.context

  if (plateConflict) {
    // Contradictory vehicle plates indicate distinct events even at the same junction
    totalScore = Math.max(0, totalScore - 0.35)
  }

  const roundedScore = Math.round(totalScore * 1000) / 1000
  const roundedDist = Math.round(distanceMeters)
  const roundedTime = Math.round(timeDiffMinutes * 10) / 10

  const reasons = []
  reasons.push(`Within ${roundedDist} m (limit ${windowSpec.maxDistanceMeters} m)`)
  reasons.push(`${roundedTime} min apart (window ${windowSpec.maxTimeWindowMinutes} min)`)
  reasons.push(
    categoryResult.exact
      ? `Exact category match (${report.incidentType})`
      : `Compatible categories (${report.incidentType} ↔ ${incident.incidentType})`
  )
  if (plateMatch) {
    reasons.push('Matching vehicle registration number in context')
  } else if (plateConflict) {
    reasons.push('Conflicting vehicle registration numbers detected — blocked from auto-merge')
  } else if (addrOverlap >= 0.3) {
    reasons.push(`Shared location landmark keywords (${Math.round(addrOverlap * 100)}% overlap)`)
  }
  if (descOverlap >= 0.2) {
    reasons.push(`Similar incident description (${Math.round(descOverlap * 100)}% keyword overlap)`)
  }

  // Strict High-Confidence eligibility: never rely solely on coordinates or category
  const thresholds = config.thresholds || DEFAULT_DUPLICATE_MATCHING_CONFIG.thresholds
  const hasContextSupport = categoryResult.exact
    ? contextScore >= 0.12 || (addrOverlap >= 0.25 && distanceMeters <= windowSpec.highConfidenceDistanceMeters)
    : contextScore >= 0.25

  const eligibleForHigh =
    !plateConflict &&
    roundedScore >= thresholds.highConfidenceMinScore &&
    distanceMeters <= windowSpec.highConfidenceDistanceMeters &&
    timeDiffMinutes <= windowSpec.highConfidenceTimeWindowMinutes &&
    hasContextSupport

  return {
    incidentId: incident.incidentId || incident.id,
    incidentType: incident.incidentType,
    incidentTitle: incident.title || '',
    incidentAddress: incident.address || '',
    incidentStatus: incident.status,
    incidentPriority: incident.priority || 'medium',
    totalReports: incident.totalReports || 0,
    score: roundedScore,
    distanceMeters: roundedDist,
    timeDiffMinutes: roundedTime,
    categoryExact: categoryResult.exact,
    categoryCompatible: categoryResult.compatible,
    contextScore: Math.round(contextScore * 1000) / 1000,
    plateConflict,
    eligibleForHigh,
    reasons,
  }
}

/**
 * Runs Smart Duplicate Detection for an incoming Citizen Emergency Report
 * against a list of existing Master Emergency Incidents.
 *
 * Outcomes:
 * - HIGH: Strong unambiguous match -> link to bestMatch.incidentId
 * - MEDIUM: Possible duplicate or ambiguous multi-candidate tie -> flag for Admin Duplicate Review Queue
 * - LOW: No reliable match -> create a separate Master Incident
 */
export function detectDuplicateEmergency(
  incomingReport,
  existingIncidents = [],
  customConfig = {}
) {
  const config = {
    ...DEFAULT_DUPLICATE_MATCHING_CONFIG,
    ...customConfig,
    thresholds: {
      ...DEFAULT_DUPLICATE_MATCHING_CONFIG.thresholds,
      ...(customConfig.thresholds || {}),
    },
    weights: {
      ...DEFAULT_DUPLICATE_MATCHING_CONFIG.weights,
      ...(customConfig.weights || {}),
    },
    categoryWindows: {
      ...DEFAULT_DUPLICATE_MATCHING_CONFIG.categoryWindows,
      ...(customConfig.categoryWindows || {}),
    },
    categoryCompatibility: {
      ...DEFAULT_DUPLICATE_MATCHING_CONFIG.categoryCompatibility,
      ...(customConfig.categoryCompatibility || {}),
    },
  }

  const candidates = []
  for (const incident of existingIncidents) {
    const match = evaluateCandidateMatch(incomingReport, incident, config)
    if (match) {
      candidates.push(match)
    }
  }

  // Sort descending by score, breaking ties by closer distance then shorter time delta
  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.distanceMeters !== b.distanceMeters) return a.distanceMeters - b.distanceMeters
    return a.timeDiffMinutes - b.timeDiffMinutes
  })

  if (candidates.length === 0) {
    return {
      confidence: DUPLICATE_CONFIDENCE.LOW,
      action: 'CREATE_SEPARATE_INCIDENT',
      bestMatch: null,
      candidates: [],
      reasons: ['No active Master Incident matched within category distance and time windows.'],
      ambiguousTie: false,
    }
  }

  const top = candidates[0]
  const second = candidates[1] || null
  const tieDelta = config.thresholds.tieAmbiguityDelta
  const ambiguousTie = Boolean(
    second &&
      second.score >= config.thresholds.mediumConfidenceMinScore &&
      top.score - second.score < tieDelta
  )

  // HIGH confidence: strong match, meets all multi-signal guards, and no ambiguous tie
  if (top.eligibleForHigh && !ambiguousTie) {
    return {
      confidence: DUPLICATE_CONFIDENCE.HIGH,
      action: 'AUTO_LINK_TO_MASTER',
      bestMatch: top,
      candidates: candidates.slice(0, 5),
      reasons: top.reasons,
      ambiguousTie: false,
    }
  }

  // MEDIUM confidence: plausible match OR downgraded due to tie/related-category/context uncertainty
  if (top.score >= config.thresholds.mediumConfidenceMinScore) {
    const reasons = [...top.reasons]
    if (ambiguousTie) {
      reasons.push(
        `Ambiguous tie with candidate ${second.incidentId} (score delta ${(top.score - second.score).toFixed(3)} < ${tieDelta}) — routed to Admin Review Queue.`
      )
    } else if (top.score >= config.thresholds.highConfidenceMinScore && !top.eligibleForHigh) {
      reasons.push(
        'Requires Admin confirmation (tight proximity/context or related-category threshold not met for auto-linking).'
      )
    }
    return {
      confidence: DUPLICATE_CONFIDENCE.MEDIUM,
      action: 'FLAG_FOR_ADMIN_REVIEW',
      bestMatch: top,
      candidates: candidates.slice(0, 5),
      reasons,
      ambiguousTie,
    }
  }

  return {
    confidence: DUPLICATE_CONFIDENCE.LOW,
    action: 'CREATE_SEPARATE_INCIDENT',
    bestMatch: null,
    candidates: candidates.slice(0, 3),
    reasons: [
      `Top candidate ${top.incidentId} scored ${top.score} (below medium threshold ${config.thresholds.mediumConfidenceMinScore}).`,
    ],
    ambiguousTie: false,
  }
}
