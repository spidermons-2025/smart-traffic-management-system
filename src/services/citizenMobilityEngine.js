/**
 * SmartTraffic — Citizen Experience & Smart Mobility Engine
 * Pure, deterministic helpers for Vehicle Wallet expiry, Community Issue duplicate/voting,
 * Eco-Driving estimates, Road Safety Quiz scoring, Appointments, Accessible Routes, and City Budget.
 */

export const WALLET_DOC_TYPES = ['RC', 'Driving Licence', 'Insurance', 'PUC']

export function classifyDocumentExpiry(validUntilIso, nowMs = Date.now()) {
  if (!validUntilIso) return { status: 'Not Provided', daysRemaining: null }
  const ms = Date.parse(String(validUntilIso))
  if (!Number.isFinite(ms)) return { status: 'Invalid Date', daysRemaining: null }
  const daysRemaining = Math.ceil((ms - nowMs) / (24 * 60 * 60 * 1000))
  if (daysRemaining < 0) return { status: 'Expired', daysRemaining }
  if (daysRemaining <= 30) return { status: 'Expiring Soon', daysRemaining }
  return { status: 'Valid', daysRemaining }
}

export const INDIA_ROAD_SAFETY_QUIZ = [
  {
    id: 'q1',
    topic: 'Traffic Signals',
    question: 'What does a flashing amber traffic signal indicate?',
    options: [
      'Stop completely for 60 seconds',
      'Slow down, check cross traffic, and proceed with caution',
      'Accelerate before red light turns on',
    ],
    correctIndex: 1,
  },
  {
    id: 'q2',
    topic: 'Speed & Safety',
    question: 'Under the Motor Vehicles (Amendment) Act, wearing a helmet is mandatory for:',
    options: [
      'Only the rider',
      'Both the rider and pillion passenger over 4 years old',
      'Only on national highways',
    ],
    correctIndex: 1,
  },
  {
    id: 'q3',
    topic: 'Right of Way',
    question: 'When an ambulance with flashing lights and siren approaches from behind, you must:',
    options: [
      'Pull over safely to the left and give way',
      'Maintain speed in the fast lane',
      'Follow closely behind the ambulance',
    ],
    correctIndex: 0,
  },
  {
    id: 'q4',
    topic: 'Road Signs',
    question: 'A red-bordered triangular road sign typically represents:',
    options: [
      'Informatory sign',
      'Cautionary / Warning sign',
      'Mandatory stop sign only',
    ],
    correctIndex: 1,
  },
]

export function evaluateSafetyQuiz(answersMap = {}) {
  let correct = 0
  for (const q of INDIA_ROAD_SAFETY_QUIZ) {
    if (Number(answersMap[q.id]) === q.correctIndex) correct += 1
  }
  const total = INDIA_ROAD_SAFETY_QUIZ.length
  const percentage = Math.round((correct / total) * 100)
  let badge = 'Safety Learner'
  if (percentage === 100) badge = 'Road Safety Champion'
  else if (percentage >= 75) badge = 'Verified Safe Driver'
  return { correct, total, percentage, badge }
}

/**
 * Prevents duplicate voting by the same authenticated UID.
 */
export function toggleCommunityUpvote(issue = {}, userUid = '') {
  if (!userUid) return { allowed: false, error: 'Authentication required to vote.' }
  const current = Array.isArray(issue.upvoterUids) ? [...issue.upvoterUids] : []
  const alreadyVoted = current.includes(userUid)
  const nextUids = alreadyVoted
    ? current.filter((u) => u !== userUid)
    : [...current, userUid]
  return {
    allowed: true,
    alreadyVoted,
    upvoterUids: nextUids,
    upvoteCount: nextUids.length,
  }
}

export function detectDuplicateCommunityIssue(newIssue, existingIssues = []) {
  const newCat = String(newIssue?.category || '').toLowerCase()
  const newLoc = String(newIssue?.location || '').trim().toLowerCase()
  if (!newCat || !newLoc) return null
  return (
    existingIssues.find(
      (item) =>
        String(item.category || '').toLowerCase() === newCat &&
        String(item.location || '').trim().toLowerCase() === newLoc &&
        !['Resolved', 'Closed'].includes(item.status)
    ) || null
  )
}

/**
 * Estimates eco-driving metrics from user-entered trip distance & average speed.
 * Explicitly labeled as estimates (not live OBD-II telemetry).
 */
export function computeEcoDrivingMetrics({ distanceKm = 0, fuelType = 'Petrol', avgSpeedKmph = 40 }) {
  const km = Math.max(0, Number(distanceKm) || 0)
  const speed = Math.max(5, Number(avgSpeedKmph) || 40)

  const baseLitersPerKm =
    fuelType === 'Electric' ? 0 : fuelType === 'Diesel' ? 0.055 : 0.068
  const speedPenalty = speed > 80 ? 1.18 : speed < 20 ? 1.15 : 1.0
  const estimatedFuelLiters = Number((km * baseLitersPerKm * speedPenalty).toFixed(2))
  const co2FactorKgPerLiter = fuelType === 'Diesel' ? 2.68 : 2.31
  const estimatedCo2Kg =
    fuelType === 'Electric'
      ? Number((km * 0.04).toFixed(2))
      : Number((estimatedFuelLiters * co2FactorKgPerLiter).toFixed(2))

  let score = 88
  if (speed > 80) score -= 18
  else if (speed < 20) score -= 10
  if (fuelType === 'Electric') score = Math.min(98, score + 8)

  return {
    distanceKm: km,
    estimatedFuelLiters,
    estimatedCo2Kg,
    ecoScore: Math.max(40, Math.min(100, score)),
    isEstimate: true,
    disclaimer:
      'Estimates are calculated from user-entered distance and fuel type, not live vehicle OBD-II telemetry.',
  }
}

export function buildAppointmentSlotKey({ officeId, date, slot }) {
  const cleanOffice = String(officeId || 'HQ').trim().toUpperCase()
  const cleanDate = String(date || '').trim()
  const cleanSlot = String(slot || '').trim().replace(/\s+/g, '')
  return `${cleanOffice}_${cleanDate}_${cleanSlot}`
}

export function evaluateAccessibleRouteSupport(route = {}) {
  const verifiedCrossings = Number(route.verifiedCrossings || 0)
  const hasBarrierReport = Boolean(route.activeBarrierReports)
  if (!route.verifiedAuditDate || verifiedCrossings === 0) {
    return {
      status: 'Insufficient Verification Data',
      accessible: false,
      note: 'Cannot claim full wheelchair accessibility without verified footpath & crossing audit data.',
    }
  }
  if (hasBarrierReport) {
    return {
      status: 'Obstruction Reported',
      accessible: false,
      note: 'Active footpath barrier reported; consider alternate route.',
    }
  }
  return {
    status: 'Verified Accessible Corridor',
    accessible: true,
    note: `${verifiedCrossings} verified accessible crossing(s) on record.`,
  }
}

export function computeResourceExpenseSummary(resources = []) {
  const totalBudgetAllocated = resources.reduce(
    (sum, r) => sum + Number(r.allocatedBudgetInr || 0),
    0
  )
  const totalMaintenanceSpent = resources.reduce(
    (sum, r) => sum + Number(r.maintenanceExpenseInr || 0),
    0
  )
  const operationalCount = resources.filter((r) => r.status === 'Operational').length
  const repairNeededCount = resources.filter((r) => r.status === 'Repair Needed').length
  return {
    totalAssets: resources.length,
    operationalCount,
    repairNeededCount,
    totalBudgetAllocated,
    totalMaintenanceSpent,
  }
}
