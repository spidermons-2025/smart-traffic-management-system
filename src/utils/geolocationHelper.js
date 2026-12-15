/**
 * Browser Geolocation API helper for Citizen Emergency SOS reporting.
 *
 * Design guarantees:
 * - Only invoked on explicit user action (never silently on page load).
 * - Never fabricates or substitutes default coordinates on failure.
 * - Surfaces permission denial, timeout, unavailability, and low-accuracy warnings cleanly.
 */

export const GEO_ACCURACY_WARNING_THRESHOLD_METERS = 150
export const GEO_DEFAULT_TIMEOUT_MS = 12000

export const GEO_ERROR_CODES = {
  UNSUPPORTED: 'UNSUPPORTED',
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  POSITION_UNAVAILABLE: 'POSITION_UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  INVALID_COORDINATES: 'INVALID_COORDINATES',
}

/**
 * Requests the device's current GPS position via the Geolocation API.
 * Accepts an injectable `geolocationApi` for deterministic unit testing.
 */
export function requestCurrentLocation({
  geolocationApi = typeof navigator !== 'undefined' ? navigator.geolocation : null,
  timeoutMs = GEO_DEFAULT_TIMEOUT_MS,
  enableHighAccuracy = true,
  maximumAge = 0,
} = {}) {
  return new Promise((resolve) => {
    if (!geolocationApi || typeof geolocationApi.getCurrentPosition !== 'function') {
      resolve({
        success: false,
        code: GEO_ERROR_CODES.UNSUPPORTED,
        error:
          'Device GPS / Geolocation is not supported in this browser. Please enter the incident location and coordinates manually.',
      })
      return
    }

    try {
      geolocationApi.getCurrentPosition(
        (position) => {
          const coords = position?.coords || {}
          const latitude = Number(coords.latitude)
          const longitude = Number(coords.longitude)
          const rawAccuracy = coords.accuracy
          const accuracyMeters =
            rawAccuracy !== null && rawAccuracy !== undefined && Number.isFinite(Number(rawAccuracy))
              ? Math.round(Number(rawAccuracy))
              : null

          if (
            !Number.isFinite(latitude) ||
            !Number.isFinite(longitude) ||
            latitude < -90 ||
            latitude > 90 ||
            longitude < -180 ||
            longitude > 180
          ) {
            resolve({
              success: false,
              code: GEO_ERROR_CODES.INVALID_COORDINATES,
              error:
                'Device returned invalid GPS coordinates. Please verify and enter the location manually.',
            })
            return
          }

          const isInaccurate =
            accuracyMeters !== null && accuracyMeters > GEO_ACCURACY_WARNING_THRESHOLD_METERS

          resolve({
            success: true,
            latitude: Number(latitude.toFixed(6)),
            longitude: Number(longitude.toFixed(6)),
            accuracyMeters,
            isInaccurate,
            warning: isInaccurate
              ? `Low GPS accuracy detected (±${accuracyMeters}m). Please verify the landmark address or refine coordinates manually.`
              : '',
            capturedAt: position?.timestamp
              ? new Date(position.timestamp).toISOString()
              : new Date().toISOString(),
          })
        },
        (err) => {
          const codeNum = err?.code
          if (codeNum === 1) {
            resolve({
              success: false,
              code: GEO_ERROR_CODES.PERMISSION_DENIED,
              error:
                'Location permission was denied. You can enable location access in browser settings or enter the incident location and coordinates manually below.',
            })
            return
          }
          if (codeNum === 3) {
            resolve({
              success: false,
              code: GEO_ERROR_CODES.TIMEOUT,
              error:
                'GPS location request timed out before a fix was acquired. Retry detection or enter the location manually below.',
            })
            return
          }
          resolve({
            success: false,
            code: GEO_ERROR_CODES.POSITION_UNAVAILABLE,
            error:
              'Unable to determine device location right now (GPS signal unavailable). Please enter the incident location and coordinates manually.',
          })
        },
        {
          enableHighAccuracy,
          timeout: timeoutMs,
          maximumAge,
        }
      )
    } catch {
      resolve({
        success: false,
        code: GEO_ERROR_CODES.POSITION_UNAVAILABLE,
        error:
          'Location detection encountered an unexpected browser error. Please enter the location manually.',
      })
    }
  })
}
