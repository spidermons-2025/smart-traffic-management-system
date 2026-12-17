import {
  extractIncidentCoordinates,
  isValidGeoCoordinate,
} from '../services/emergencyTrackingEngine.js'

const COORD_PAIR_REGEX = /(-?\d{1,3}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/

const GENERIC_LOCATION_LABELS = new Set([
  '',
  'not specified',
  'citizen location',
  '—',
  '-',
])

function isValidExplicitCoordPair(lat, lng) {
  if (lat === '' || lng === '' || lat === null || lat === undefined) {
    return false
  }
  return isValidGeoCoordinate(lat, lng)
}

/**
 * Extracts valid numeric `{ lat, lng }` coordinates from a record object
 * (supporting both `latitude`/`longitude` and `incidentLatitude`/`incidentLongitude`)
 * or from `(lat, lng)` coordinates embedded inside descriptive text.
 */
export function extractCoordinatesFromRecord(record, textFallback = '') {
  const fromIncident = extractIncidentCoordinates(record)
  if (fromIncident) return fromIncident

  if (
    record &&
    typeof record === 'object' &&
    isValidExplicitCoordPair(record.incidentLatitude, record.incidentLongitude)
  ) {
    return {
      lat: Number(record.incidentLatitude),
      lng: Number(record.incidentLongitude),
    }
  }

  const candidates = [
    textFallback,
    record?.incidentAddress,
    record?.address,
    record?.locationLabel,
    record?.locationName,
    record?.message,
  ]

  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate.trim()) continue
    const match = candidate.match(COORD_PAIR_REGEX)
    if (!match) continue
    const lat = Number(match[1])
    const lng = Number(match[2])
    if (isValidGeoCoordinate(lat, lng)) {
      return { lat, lng }
    }
  }

  return null
}

/**
 * Builds a Google Maps link for a help-seeker's location:
 * uses an exact `lat,lng` pin when coordinates are present, or falls back to
 * an address search query only when an explicit non-generic address is provided.
 */
export function buildGoogleMapsUrl({
  record = null,
  latitude = null,
  longitude = null,
  address = '',
  text = '',
} = {}) {
  if (isValidExplicitCoordPair(latitude, longitude)) {
    return `https://www.google.com/maps?q=${Number(latitude)},${Number(longitude)}`
  }

  const coords = extractCoordinatesFromRecord(record, text || address)
  if (coords) {
    return `https://www.google.com/maps?q=${coords.lat},${coords.lng}`
  }

  const cleanAddress = typeof address === 'string' ? address.trim() : ''
  if (cleanAddress && !GENERIC_LOCATION_LABELS.has(cleanAddress.toLowerCase())) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanAddress)}`
  }

  return ''
}

/**
 * Returns true if exact GPS coordinates can be resolved for the given inputs.
 */
export function hasExactCoordinates({
  record = null,
  latitude = null,
  longitude = null,
  text = '',
} = {}) {
  if (isValidExplicitCoordPair(latitude, longitude)) return true
  return extractCoordinatesFromRecord(record, text) !== null
}

/**
 * Ensures same-route notification "Open" clicks still scroll cleanly to the
 * active alerts section (or top of destination page) once React commits.
 */
export function scrollAfterNotificationOpen(destination = '', isBroadcast = false) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const hashIndex = String(destination || '').indexOf('#')
  const targetId =
    hashIndex >= 0
      ? destination.slice(hashIndex + 1)
      : isBroadcast
        ? 'active-citizen-alerts'
        : ''

  window.setTimeout(() => {
    if (targetId) {
      const targetEl = document.getElementById(targetId)
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, 90)
}
