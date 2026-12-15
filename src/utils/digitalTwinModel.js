/**
 * Deterministic 3D Smart City Digital Twin Data & Traffic Simulation Model.
 *
 * Strictly differentiates:
 * - LIVE OPERATIONAL DATA: Firestore junctions, incidents, emergency corridors
 * - SIMULATED DATA: 3D moving vehicles (cars, buses, motorcycles, emergency), signal timing
 * - OFFLINE DATA: Junctions with missing/offline status (never shown as healthy)
 */

export const JUNCTION_STATUS_COLORS = {
  Operational: { hex: '#37D6A0', threeHex: 0x37d6a0, label: 'Operational', dataTier: 'LIVE OPERATIONAL DATA' },
  Warning: { hex: '#FFB547', threeHex: 0xffb547, label: 'Warning', dataTier: 'LIVE OPERATIONAL DATA' },
  Critical: { hex: '#F46B78', threeHex: 0xf46b78, label: 'Critical', dataTier: 'LIVE OPERATIONAL DATA' },
  Offline: { hex: '#94A3B8', threeHex: 0x94a3b8, label: 'Offline / Unavailable', dataTier: 'OFFLINE DATA' },
}

export const INTERSECTION_SLOTS = [
  { x: 0, z: 0 },
  { x: -24, z: 0 },
  { x: 24, z: 0 },
  { x: 0, z: -24 },
  { x: 0, z: 24 },
  { x: -24, z: -24 },
  { x: 24, z: -24 },
  { x: -24, z: 24 },
  { x: 24, z: 24 },
]

/**
 * Resolves a junction's honest operational status indicator from real Firestore records.
 * Missing or unknown status is ALWAYS classified as Offline (Grey), never Operational (Green).
 */
export function resolveJunctionTwinStatus(junction, incidents = [], emergencies = []) {
  if (!junction || !junction.operationalStatus) {
    return { statusKey: 'Offline', ...JUNCTION_STATUS_COLORS.Offline, linkedIncidents: [], emergencyActive: false }
  }

  const op = String(junction.operationalStatus).toLowerCase()
  const jName = String(junction.name || '').toLowerCase()
  const jId = String(junction.junctionId || junction.id || '').toLowerCase()

  const linkedIncidents = (incidents || []).filter((inc) => {
    if (['Resolved', 'Rejected'].includes(inc.status)) return false
    const loc = String(inc.location || '').toLowerCase()
    const matchName = jName.length >= 3 && loc.includes(jName)
    const matchId = jId.length >= 3 && loc.includes(jId)
    const matchCoords =
      inc.latitude != null &&
      inc.longitude != null &&
      junction.latitude != null &&
      junction.longitude != null &&
      Math.abs(Number(inc.latitude) - Number(junction.latitude)) < 0.008 &&
      Math.abs(Number(inc.longitude) - Number(junction.longitude)) < 0.008
    return matchName || matchId || matchCoords
  })

  const emergencyActive = (emergencies || []).some(
    (e) =>
      e.status === 'Active' &&
      Array.isArray(e.junctionIds) &&
      e.junctionIds.includes(junction.junctionId || junction.id)
  )

  if (op.includes('offline') || op.includes('inactive') || op.includes('unavailable')) {
    return { statusKey: 'Offline', ...JUNCTION_STATUS_COLORS.Offline, linkedIncidents, emergencyActive }
  }

  const hasCriticalIncident = linkedIncidents.some((i) => i.severity === 'Critical')
  if (op.includes('fault') || op.includes('outage') || op.includes('critical') || hasCriticalIncident || emergencyActive) {
    return { statusKey: 'Critical', ...JUNCTION_STATUS_COLORS.Critical, linkedIncidents, emergencyActive }
  }

  const hasWarningIncident = linkedIncidents.some((i) => ['High', 'Medium'].includes(i.severity))
  if (op.includes('maint') || op.includes('degrad') || op.includes('warn') || hasWarningIncident) {
    return { statusKey: 'Warning', ...JUNCTION_STATUS_COLORS.Warning, linkedIncidents, emergencyActive }
  }

  if (op === 'active' || op === 'operational') {
    return { statusKey: 'Operational', ...JUNCTION_STATUS_COLORS.Operational, linkedIncidents, emergencyActive }
  }

  return { statusKey: 'Offline', ...JUNCTION_STATUS_COLORS.Offline, linkedIncidents, emergencyActive }
}

/**
 * Maps Firestore junctions onto the 3D city road intersection grid.
 */
export function mapJunctionsToTwinNodes(junctions = [], incidents = [], emergencies = []) {
  return junctions.slice(0, INTERSECTION_SLOTS.length).map((j, idx) => {
    const slot = INTERSECTION_SLOTS[idx]
    const statusInfo = resolveJunctionTwinStatus(j, incidents, emergencies)
    return {
      ...j,
      twinX: slot.x,
      twinZ: slot.z,
      statusInfo,
    }
  })
}

/**
 * Creates initial deterministic simulated vehicles across N/S and E/W lanes.
 * Clearly tagged as SIMULATED DATA (never real GPS vehicles).
 */
export function createSimulatedVehicles() {
  const specs = [
    // Southbound lane (x = -1.7, moving +z)
    { id: 'SIM-V1', type: 'car', axis: 'NS', dir: 1, laneOffset: -1.7, pos: -34, speed: 6.2, length: 2.3, color: 0x20c6d7 },
    { id: 'SIM-V2', type: 'bus', axis: 'NS', dir: 1, laneOffset: -1.7, pos: -22, speed: 4.8, length: 3.8, color: 0xffb547 },
    { id: 'SIM-V3', type: 'motorcycle', axis: 'NS', dir: 1, laneOffset: -0.9, pos: -13, speed: 7.1, length: 1.4, color: 0x38bdf8 },
    { id: 'SIM-V4', type: 'emergency', axis: 'NS', dir: 1, laneOffset: -1.7, pos: 14, speed: 7.8, length: 2.9, color: 0xf46b78 },
    // Northbound lane (x = +1.7, moving -z)
    { id: 'SIM-V5', type: 'car', axis: 'NS', dir: -1, laneOffset: 1.7, pos: 34, speed: 6.0, length: 2.3, color: 0x60a5fa },
    { id: 'SIM-V6', type: 'car', axis: 'NS', dir: -1, laneOffset: 1.7, pos: 20, speed: 5.7, length: 2.3, color: 0x34d399 },
    { id: 'SIM-V7', type: 'bus', axis: 'NS', dir: -1, laneOffset: 1.7, pos: -16, speed: 4.6, length: 3.8, color: 0xf59e0b },
    // Eastbound lane (z = +1.7, moving +x)
    { id: 'SIM-V8', type: 'car', axis: 'EW', dir: 1, laneOffset: 1.7, pos: -32, speed: 6.1, length: 2.3, color: 0xa78bfa },
    { id: 'SIM-V9', type: 'motorcycle', axis: 'EW', dir: 1, laneOffset: 0.9, pos: -18, speed: 7.0, length: 1.4, color: 0x22d3ee },
    { id: 'SIM-V10', type: 'car', axis: 'EW', dir: 1, laneOffset: 1.7, pos: 15, speed: 5.8, length: 2.3, color: 0x38bdf8 },
    // Westbound lane (z = -1.7, moving -x)
    { id: 'SIM-V11', type: 'car', axis: 'EW', dir: -1, laneOffset: -1.7, pos: 32, speed: 6.2, length: 2.3, color: 0x37d6a0 },
    { id: 'SIM-V12', type: 'bus', axis: 'EW', dir: -1, laneOffset: -1.7, pos: 19, speed: 4.7, length: 3.8, color: 0xfb923c },
    { id: 'SIM-V13', type: 'car', axis: 'EW', dir: -1, laneOffset: -1.7, pos: -18, speed: 5.9, length: 2.3, color: 0x818cf8 },
  ]
  return specs.map((v) => ({ ...v, currentSpeed: v.speed, stopped: false }))
}

/**
 * Advances simulated vehicles by dt seconds with:
 * - Signal-aware stopping before crosswalk stop lines (at ±5.6 from origin)
 * - Pedestrian crossing clearance constraint
 * - Same-lane collision spacing (never overlapping)
 */
export function stepSimulatedVehicles(vehicles, dtSec, signalState) {
  const safeDt = Math.min(0.1, Math.max(0, dtSec))
  const nsCanGo = signalState?.nsSignal === 'green' && !signalState?.pedActive
  const ewCanGo = signalState?.ewSignal === 'green' && !signalState?.pedActive
  const STOP_LINE = 6.2
  const WORLD_LIMIT = 40
  const MIN_GAP = 2.6

  return vehicles.map((v) => {
    const canGo = v.axis === 'NS' ? nsCanGo : ewCanGo
    let mustStop = false

    // 1. Stop-line & crosswalk check when approaching central intersection
    if (!canGo) {
      if (v.dir === 1 && v.pos < -STOP_LINE && v.pos + v.speed * safeDt >= -STOP_LINE - 1.2) {
        mustStop = true
      } else if (v.dir === -1 && v.pos > STOP_LINE && v.pos - v.speed * safeDt <= STOP_LINE + 1.2) {
        mustStop = true
      }
    }

    // 2. Collision avoidance with vehicle ahead in same lane
    for (const other of vehicles) {
      if (other.id === v.id) continue
      if (other.axis !== v.axis || other.dir !== v.dir) continue
      if (Math.abs(other.laneOffset - v.laneOffset) > 0.9) continue
      const aheadDist = (other.pos - v.pos) * v.dir
      const minSpacing = (v.length + other.length) / 2 + MIN_GAP
      if (aheadDist > 0 && aheadDist < minSpacing) {
        mustStop = true
        break
      }
    }

    const nextSpeed = mustStop ? 0 : v.speed
    let nextPos = v.pos + v.dir * nextSpeed * safeDt
    if (nextPos > WORLD_LIMIT) nextPos = -WORLD_LIMIT
    if (nextPos < -WORLD_LIMIT) nextPos = WORLD_LIMIT

    return {
      ...v,
      pos: Number(nextPos.toFixed(3)),
      currentSpeed: nextSpeed,
      stopped: mustStop,
    }
  })
}

export function detectWebGlSupport() {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    )
  } catch {
    return false
  }
}
