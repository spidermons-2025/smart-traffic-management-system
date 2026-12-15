/**
 * SmartTraffic Version 4.0 Operations Engine
 * Pure helpers for Stolen Vehicle matching, Vehicle Compliance validation,
 * Road Closure expiry/status evaluation, and Public Safety sanitization.
 */

import { normalizePublicRegistrationNumber } from '../utils/publicChallanSanitizer.js'

export const STOLEN_VEHICLE_STATUS = {
  ACTIVE: 'ACTIVE',
  RECOVERED: 'RECOVERED',
  CLOSED: 'CLOSED',
}

export const STOLEN_ALERT_STATUS = {
  ACTIVE: 'ACTIVE',
  VERIFIED: 'VERIFIED',
  RESOLVED: 'RESOLVED',
  FALSE_POSITIVE: 'FALSE_POSITIVE',
}

export const ROAD_CLOSURE_STATUS = {
  SCHEDULED: 'SCHEDULED',
  ACTIVE: 'ACTIVE',
  CLEARED: 'CLEARED',
  CANCELLED: 'CANCELLED',
}

/**
 * Matches a detected plate (e.g., from ANPR) against verified active stolen vehicle records.
 * Never claims a vehicle is stolen unless an authorized ACTIVE record matches.
 */
export function matchStolenVehiclePlate(detectedPlate, stolenVehicles = []) {
  const normalized = normalizePublicRegistrationNumber(detectedPlate)
  if (!normalized) return null

  return (
    stolenVehicles.find(
      (v) =>
        v &&
        v.status === STOLEN_VEHICLE_STATUS.ACTIVE &&
        normalizePublicRegistrationNumber(
          v.normalizedRegistrationNumber || v.registrationNumber
        ) === normalized
    ) || null
  )
}

/**
 * Evaluates vehicle compliance (Fitness, Insurance, PUC) strictly from verified DB fields.
 * Never fabricates validity dates; missing/unverified records return "Not Verified".
 */
export function evaluateVehicleCompliance(vehicle = null, nowMs = Date.now()) {
  if (!vehicle || typeof vehicle !== 'object') {
    return {
      registrationNumber: '',
      overallStatus: 'Not Verified',
      fitness: { status: 'Not Verified', validUntil: null },
      insurance: { status: 'Not Verified', validUntil: null },
      puc: { status: 'Not Verified', validUntil: null },
      disclosure:
        'Compliance status reflects only verified SmartTraffic records. Missing fields are marked Not Verified.',
    }
  }

  const checkField = (validUntilRaw, explicitlyVerified) => {
    if (!validUntilRaw || explicitlyVerified === false) {
      return { status: 'Not Verified', validUntil: null }
    }
    const ms =
      typeof validUntilRaw?.toDate === 'function'
        ? validUntilRaw.toDate().getTime()
        : Date.parse(String(validUntilRaw))
    if (!Number.isFinite(ms)) {
      return { status: 'Not Verified', validUntil: null }
    }
    return {
      status: ms >= nowMs ? 'Valid' : 'Expired',
      validUntil: new Date(ms).toISOString(),
    }
  }

  const fitness = checkField(vehicle.fitnessValidUntil, vehicle.complianceVerified)
  const insurance = checkField(vehicle.insuranceValidUntil, vehicle.complianceVerified)
  const puc = checkField(vehicle.pucValidUntil, vehicle.complianceVerified)

  const statuses = [fitness.status, insurance.status, puc.status]
  let overallStatus = 'Not Verified'
  if (statuses.every((s) => s === 'Valid')) overallStatus = 'Compliant'
  else if (statuses.some((s) => s === 'Expired')) overallStatus = 'Attention Required'
  else if (statuses.some((s) => s === 'Valid')) overallStatus = 'Partially Verified'

  return {
    registrationNumber:
      vehicle.normalizedRegistrationNumber ||
      normalizePublicRegistrationNumber(vehicle.registrationNumber),
    overallStatus,
    fitness,
    insurance,
    puc,
    disclosure:
      'Compliance status reflects only verified SmartTraffic records. Missing fields are marked Not Verified.',
  }
}

/**
 * Determines effective road closure status considering start/expectedEnd timestamps.
 */
export function resolveRoadClosureEffectiveStatus(closure, nowMs = Date.now()) {
  if (!closure) return ROAD_CLOSURE_STATUS.CANCELLED
  const raw = String(closure.status || ROAD_CLOSURE_STATUS.ACTIVE).toUpperCase()
  if (raw === ROAD_CLOSURE_STATUS.CLEARED || raw === ROAD_CLOSURE_STATUS.CANCELLED) {
    return raw
  }
  const endMs = closure.expectedEndAt ? Date.parse(String(closure.expectedEndAt)) : null
  if (endMs && Number.isFinite(endMs) && nowMs > endMs) {
    return ROAD_CLOSURE_STATUS.CLEARED
  }
  const startMs = closure.startAt ? Date.parse(String(closure.startAt)) : null
  if (startMs && Number.isFinite(startMs) && nowMs < startMs) {
    return ROAD_CLOSURE_STATUS.SCHEDULED
  }
  return ROAD_CLOSURE_STATUS.ACTIVE
}

export function validateRoadClosureInput(input = {}) {
  const title = String(input.title || '').trim()
  const affectedRoad = String(input.affectedRoad || '').trim()
  const reason = String(input.reason || '').trim()
  const alternativeRoute = String(input.alternativeRoute || '').trim()

  if (title.length < 4) return { valid: false, error: 'Closure title must be at least 4 characters.' }
  if (affectedRoad.length < 3) return { valid: false, error: 'Affected road or location is required.' }
  if (reason.length < 4) return { valid: false, error: 'Closure reason is required.' }
  if (alternativeRoute.length < 4) return { valid: false, error: 'Alternative route information is required.' }

  return {
    valid: true,
    clean: {
      title,
      affectedRoad,
      reason,
      alternativeRoute,
      isEmergencyDiversion: Boolean(input.isEmergencyDiversion),
      startAt: input.startAt || new Date().toISOString(),
      expectedEndAt: input.expectedEndAt || null,
      lat: Number.isFinite(Number(input.lat)) ? Number(input.lat) : null,
      lng: Number.isFinite(Number(input.lng)) ? Number(input.lng) : null,
    },
  }
}
