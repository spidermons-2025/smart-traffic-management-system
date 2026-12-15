/**
 * SmartTraffic Version 5.0 — Intelligent City Traffic Engine
 * Pure, deterministic helpers for School Zones, Event Traffic Planning,
 * Accident Blackspot Analysis, Camera Coverage Planning, Verified MV Act Fine Calculator,
 * and What-If Traffic Scenario Simulation.
 */

export const VERIFIED_MV_ACT_FINE_RULES = [
  {
    id: 'mv-helmet-194d',
    violation: 'Riding without Helmet',
    vehicleCategory: 'Two-Wheeler',
    fineAmountInr: 1000,
    ruleReference: 'Section 194D, Motor Vehicles (Amendment) Act, 2019',
    additionalPenalty: 'Licence disqualification for 3 months (where applicable)',
    lastVerified: '2026-12-01',
    source: 'Ministry of Road Transport & Highways (MoRTH) / West Bengal Transport',
    verified: true,
  },
  {
    id: 'mv-seatbelt-194b',
    violation: 'Driving without Seat Belt',
    vehicleCategory: 'Car / Four-Wheeler',
    fineAmountInr: 1000,
    ruleReference: 'Section 194B, Motor Vehicles (Amendment) Act, 2019',
    additionalPenalty: 'Applies to driver and front/rear belted occupants',
    lastVerified: '2026-12-01',
    source: 'MoRTH MV Act 2019',
    verified: true,
  },
  {
    id: 'mv-overspeed-lmv-183',
    violation: 'Over-Speeding (LMV)',
    vehicleCategory: 'Car / Four-Wheeler',
    fineAmountInr: 1000,
    ruleReference: 'Section 183(1), Motor Vehicles (Amendment) Act, 2019',
    additionalPenalty: '₹1,000–₹2,000 for LMV; repeat offence may lead to licence impoundment',
    lastVerified: '2026-12-01',
    source: 'MoRTH MV Act 2019',
    verified: true,
  },
  {
    id: 'mv-redlight-184',
    violation: 'Red-Light Jumping / Dangerous Driving',
    vehicleCategory: 'All Motor Vehicles',
    fineAmountInr: 1000,
    ruleReference: 'Section 184, Motor Vehicles (Amendment) Act, 2019',
    additionalPenalty: 'Up to ₹5,000 for dangerous driving; higher for subsequent offences',
    lastVerified: '2026-12-01',
    source: 'MoRTH MV Act 2019 / West Bengal Traffic Notification',
    verified: true,
  },
  {
    id: 'mv-triple-194c',
    violation: 'Triple Riding on Two-Wheeler',
    vehicleCategory: 'Two-Wheeler',
    fineAmountInr: 1000,
    ruleReference: 'Section 194C, Motor Vehicles (Amendment) Act, 2019',
    additionalPenalty: 'Licence disqualification for 3 months',
    lastVerified: '2026-12-01',
    source: 'MoRTH MV Act 2019',
    verified: true,
  },
  {
    id: 'mv-nopuc-190',
    violation: 'Driving without Valid PUC Certificate',
    vehicleCategory: 'All Motor Vehicles',
    fineAmountInr: 10000,
    ruleReference: 'Section 190(2), Motor Vehicles (Amendment) Act, 2019',
    additionalPenalty: 'Up to ₹10,000 and/or imprisonment up to 3 months / community service',
    lastVerified: '2026-12-01',
    source: 'MoRTH MV Act 2019',
    verified: true,
  },
]

export function lookupVerifiedFineRule({ vehicleCategory = 'All', queryText = '' }, customRules = []) {
  const catalog = [...VERIFIED_MV_ACT_FINE_RULES, ...customRules]
  const q = String(queryText || '').trim().toLowerCase()
  const cat = String(vehicleCategory || 'All').trim().toLowerCase()

  const matches = catalog.filter((rule) => {
    const ruleCat = String(rule.vehicleCategory || '').toLowerCase()
    const catMatch =
      cat === 'all' || ruleCat === 'all motor vehicles' || ruleCat.includes(cat)
    const textMatch =
      !q ||
      String(rule.violation || '').toLowerCase().includes(q) ||
      String(rule.ruleReference || '').toLowerCase().includes(q)
    return catMatch && textMatch
  })

  if (matches.length === 0) {
    return {
      found: false,
      matches: [],
      message: 'Information unavailable or requires verification',
    }
  }
  return { found: true, matches }
}

// 1. School Zone Safety
export function validateSchoolZoneInput(input = {}) {
  const schoolName = String(input.schoolName || '').trim()
  const location = String(input.location || '').trim()
  const speedLimitKmph = Number(input.speedLimitKmph || 25)
  if (schoolName.length < 3) return { valid: false, error: 'School name is required.' }
  if (location.length < 3) return { valid: false, error: 'School location is required.' }
  if (!Number.isFinite(speedLimitKmph) || speedLimitKmph < 10 || speedLimitKmph > 50) {
    return { valid: false, error: 'School-zone speed limit must be between 10 and 50 km/h.' }
  }
  return {
    valid: true,
    clean: {
      schoolName,
      location,
      speedLimitKmph,
      operatingHours: String(input.operatingHours || '07:00 - 16:00').trim(),
      crossingCount: Math.max(1, Number(input.crossingCount || 1)),
      riskLevel: input.riskLevel || 'Medium',
    },
  }
}

// 2. Event Traffic Planner
export function validateTrafficEventInput(input = {}) {
  const eventName = String(input.eventName || '').trim()
  const eventType = String(input.eventType || 'Festival').trim()
  const location = String(input.location || '').trim()
  const expectedCrowd = Number(input.expectedCrowd || 0)
  if (eventName.length < 3) return { valid: false, error: 'Event name is required.' }
  if (location.length < 3) return { valid: false, error: 'Event location is required.' }
  if (!Number.isFinite(expectedCrowd) || expectedCrowd < 0) {
    return { valid: false, error: 'Expected crowd must be 0 or greater.' }
  }
  return {
    valid: true,
    clean: {
      eventName,
      eventType,
      location,
      expectedCrowd,
      plannedDiversion: String(input.plannedDiversion || '').trim(),
      parkingAreas: String(input.parkingAreas || '').trim(),
      emergencyRoute: String(input.emergencyRoute || '').trim(),
      publishedToPublic: Boolean(input.publishedToPublic),
      diversionActivated: false, // Planned diversion is distinct from officially activated closure
    },
  }
}

// 3. Accident Blackspot Analysis (minimum threshold >= 2 verified incidents)
export function computeAccidentBlackspots(incidents = [], { category = 'ALL', minCount = 2 } = {}) {
  const countsByArea = new Map()
  for (const inc of incidents) {
    if (!inc) continue
    if (category !== 'ALL' && String(inc.category || '') !== category) continue
    const area = String(inc.address || inc.locationName || inc.zone || '').trim()
    if (!area) continue
    const entry = countsByArea.get(area) || { area, count: 0, criticalCount: 0 }
    entry.count += 1
    if (String(inc.priority || '').toLowerCase() === 'critical') {
      entry.criticalCount += 1
    }
    countsByArea.set(area, entry)
  }

  return [...countsByArea.values()]
    .filter((item) => item.count >= minCount)
    .sort((a, b) => b.count - a.count)
    .map((item) => ({
      ...item,
      classification: 'Historical Incident Hotspot (Requires Field Survey)',
    }))
}

// 4. Camera Coverage Planner (strips any sensitive fields)
export function evaluateCameraCoverageGaps(cameras = [], hotspots = []) {
  const sanitizedCameras = cameras.map((c) => ({
    id: c.id,
    name: c.name,
    cameraType: c.cameraType || 'CCTV',
    location: c.location,
    status: c.status || 'Operational',
  }))
  const coveredLocations = new Set(
    sanitizedCameras
      .filter((c) => c.status === 'Operational')
      .map((c) => String(c.location || '').trim().toLowerCase())
  )
  const suggestedGaps = hotspots
    .filter((h) => !coveredLocations.has(String(h.area || '').trim().toLowerCase()))
    .map((h) => ({
      area: h.area,
      incidentCount: h.count,
      note: 'Planning estimate only — requires field GIS survey before installation.',
    }))

  return {
    cameras: sanitizedCameras,
    operationalCount: sanitizedCameras.filter((c) => c.status === 'Operational').length,
    suggestedGaps,
  }
}

// 8. What-If Traffic Scenario Simulator
export function runTrafficScenarioSimulation({
  baseVolumeVph = 1200,
  roadClosed = false,
  greenSeconds = 40,
  cycleSeconds = 90,
  diversionSplitPct = 0,
  accidentLaneBlockagePct = 0,
}) {
  const safeCycle = Math.max(30, Number(cycleSeconds) || 90)
  const safeGreen = Math.max(10, Math.min(safeCycle - 10, Number(greenSeconds) || 40))
  const greenRatio = safeGreen / safeCycle

  const effectiveVolume = Math.max(
    0,
    Number(baseVolumeVph || 1200) * (1 - Math.min(80, Math.max(0, Number(diversionSplitPct) || 0)) / 100)
  )

  const baseCapacityVph = 1800 * greenRatio
  const closureFactor = roadClosed ? 0.25 : 1 - Math.min(75, Math.max(0, Number(accidentLaneBlockagePct) || 0)) / 100
  const scenarioCapacityVph = Math.max(120, baseCapacityVph * closureFactor)

  const baseSaturation = Number((Number(baseVolumeVph || 1200) / Math.max(1, baseCapacityVph)).toFixed(2))
  const scenarioSaturation = Number((effectiveVolume / scenarioCapacityVph).toFixed(2))

  const baseDelayMin = Number((baseSaturation * 2.5).toFixed(1))
  const scenarioDelayMin = Number((scenarioSaturation * 3.2).toFixed(1))
  const estimatedQueueMeters = Math.round(Math.max(0, (scenarioSaturation - 0.5) * 140))

  return {
    isSimulated: true,
    before: { saturation: baseSaturation, avgDelayMinutes: baseDelayMin },
    after: {
      saturation: scenarioSaturation,
      avgDelayMinutes: scenarioDelayMin,
      estimatedQueueMeters,
    },
    travelTimeDeltaMinutes: Number((scenarioDelayMin - baseDelayMin).toFixed(1)),
    disclaimer:
      'Simulated estimate using macroscopic capacity ratios. Does not alter physical signals or guarantee real-world travel times.',
  }
}
