import { getFirebaseAuth } from '../firebase/firebaseAuth.js'

const GOOGLE_API_ENDPOINT = '/api/google-services'

export const MAP_PROVIDERS = {
  MAPPLS: 'mappls',
  LEAFLET: 'leaflet',
  GOOGLE: 'google',
}

/**
 * Resolves the active map provider strategy while keeping Mappls as the default
 * and Leaflet as the reliable fallback. Google Maps is only selected when
 * explicitly configured AND a browser key is present.
 */
export function resolveMapProviderConfig(envSource = import.meta?.env || {}) {
  const requested = String(envSource.VITE_MAP_PROVIDER || MAP_PROVIDERS.MAPPLS)
    .trim()
    .toLowerCase()
  const hasMapplsKey = Boolean(String(envSource.VITE_MAPPLS_API_KEY || '').trim())
  const hasGoogleBrowserKey = Boolean(
    String(envSource.VITE_GOOGLE_MAPS_BROWSER_KEY || '').trim()
  )

  if (requested === MAP_PROVIDERS.GOOGLE) {
    if (hasGoogleBrowserKey) {
      return {
        primary: MAP_PROVIDERS.GOOGLE,
        fallback: hasMapplsKey ? MAP_PROVIDERS.MAPPLS : MAP_PROVIDERS.LEAFLET,
        googleBrowserKeyPresent: true,
        mapplsKeyPresent: hasMapplsKey,
      }
    }
    return {
      primary: hasMapplsKey ? MAP_PROVIDERS.MAPPLS : MAP_PROVIDERS.LEAFLET,
      fallback: MAP_PROVIDERS.LEAFLET,
      googleBrowserKeyPresent: false,
      mapplsKeyPresent: hasMapplsKey,
      fallbackReason: 'VITE_GOOGLE_MAPS_BROWSER_KEY is not configured.',
    }
  }

  if (requested === MAP_PROVIDERS.LEAFLET) {
    return {
      primary: MAP_PROVIDERS.LEAFLET,
      fallback: MAP_PROVIDERS.LEAFLET,
      googleBrowserKeyPresent: hasGoogleBrowserKey,
      mapplsKeyPresent: hasMapplsKey,
    }
  }

  // Default: Mappls primary (when key is present) with Leaflet fallback
  return {
    primary: hasMapplsKey ? MAP_PROVIDERS.MAPPLS : MAP_PROVIDERS.LEAFLET,
    fallback: MAP_PROVIDERS.LEAFLET,
    googleBrowserKeyPresent: hasGoogleBrowserKey,
    mapplsKeyPresent: hasMapplsKey,
  }
}

async function callGoogleProxy(payload, deps = {}) {
  const fetchFn = deps.fetchImpl || fetch
  const getAuthFn = deps.getAuth || getFirebaseAuth
  const headers = { 'Content-Type': 'application/json' }

  try {
    const auth = getAuthFn?.()
    const token = await auth?.currentUser?.getIdToken?.()
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }
  } catch {
    // Proceed without token; server will enforce 401 if required
  }

  try {
    const res = await fetchFn(GOOGLE_API_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.success) {
      return {
        success: false,
        available: false,
        status: res.status,
        code: data?.code || `HTTP_${res.status}`,
        error: data?.error || `Google service request failed (${res.status}).`,
      }
    }
    return {
      success: true,
      available: true,
      cached: Boolean(data.cached),
      data: data.data ?? null,
      reply: data.reply ?? null,
    }
  } catch (err) {
    return {
      success: false,
      available: false,
      status: 0,
      code: 'NETWORK_OR_TIMEOUT_ERROR',
      error: err?.message || 'Unable to reach /api/google-services.',
    }
  }
}

export const googleServices = {
  async getStatus(deps = {}) {
    const fetchFn = deps.fetchImpl || fetch
    try {
      const res = await fetchFn(GOOGLE_API_ENDPOINT, { method: 'GET' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        return {
          success: false,
          configured: { mapsServerKey: false, weatherKey: false, geminiKey: false },
          error: data?.error || `Status check failed (${res.status}).`,
        }
      }
      return data
    } catch (err) {
      return {
        success: false,
        configured: { mapsServerKey: false, weatherKey: false, geminiKey: false },
        error: err?.message || 'Unable to check Google services status.',
      }
    }
  },

  computeRoutes({ origin, destination, travelMode = 'DRIVE' }, deps = {}) {
    return callGoogleProxy({ action: 'routes', origin, destination, travelMode }, deps)
  },

  searchNearbyPlaces(
    { lat, lng, includedTypes = ['hospital', 'police'], radiusMeters = 3000, textQuery = '' },
    deps = {}
  ) {
    return callGoogleProxy(
      { action: 'places', lat, lng, includedTypes, radiusMeters, textQuery },
      deps
    )
  },

  geocodeLocation({ address = '', lat, lng }, deps = {}) {
    return callGoogleProxy({ action: 'geocode', address, lat, lng }, deps)
  },

  fetchCurrentWeather({ lat, lng }, deps = {}) {
    return callGoogleProxy({ action: 'weather', lat, lng }, deps)
  },

  askGeminiAssistant({ prompt, context = '' }, deps = {}) {
    return callGoogleProxy({ action: 'gemini', prompt, context }, deps)
  },
}
