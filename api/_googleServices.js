/**
 * Secure Server-Side Proxy for Google Maps Platform (Routes, Places, Geocoding),
 * Google Weather API, and optional Google AI Studio Gemini API.
 *
 * Security & Cost Controls:
 * - Reads secret keys strictly from process.env (GOOGLE_MAPS_SERVER_KEY,
 *   GOOGLE_WEATHER_API_KEY, GEMINI_API_KEY). Never reads VITE_* keys or uses API Keys API.
 * - Never exposes API keys in responses, errors, or logs.
 * - Fails gracefully with explicit 503 codes when credentials are missing or
 *   Google Cloud billing is disabled (never returns fake successful responses).
 * - Uses bounded in-memory TTL caching to avoid redundant upstream API calls.
 */

import { getSharedAdminServices } from './_firebaseAdmin.js'

const MAX_BODY_BYTES = 64 * 1024
const CACHE_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 100
const RATE_LIMIT_WINDOW_MS = 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 20
const RATE_LIMIT_MAX_KEYS = 5000
const ALLOWED_ACTIONS = new Set(['routes', 'places', 'geocode', 'weather', 'gemini'])
const responseCache = new Map()
const rateLimitStore = new Map()

export function resetGoogleServicesCacheForTests() {
  responseCache.clear()
  rateLimitStore.clear()
}

function getClientIp(req) {
  const platformIp = String(req.headers?.['x-real-ip'] || '').trim()
  return platformIp || req.socket?.remoteAddress || 'unknown'
}

function checkRateLimit(clientIp, nowMs = Date.now()) {
  const entry = rateLimitStore.get(clientIp)
  if (!entry || nowMs - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    if (rateLimitStore.size >= RATE_LIMIT_MAX_KEYS) {
      for (const [k, v] of rateLimitStore) {
        if (nowMs - v.windowStart >= RATE_LIMIT_WINDOW_MS) rateLimitStore.delete(k)
      }
    }
    rateLimitStore.set(clientIp, { windowStart: nowMs, count: 1 })
    return { allowed: true }
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (nowMs - entry.windowStart)) / 1000)),
    }
  }
  entry.count += 1
  return { allowed: true }
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > MAX_BODY_BYTES) {
      const err = new Error('Request payload exceeds 64 KB limit.')
      err.statusCode = 413
      throw err
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    const err = new Error('Malformed JSON request body.')
    err.statusCode = 400
    throw err
  }
}

function getCached(key, nowMs = Date.now()) {
  const entry = responseCache.get(key)
  if (!entry) return null
  if (nowMs - entry.storedAt > CACHE_TTL_MS) {
    responseCache.delete(key)
    return null
  }
  return entry.data
}

function setCached(key, data, nowMs = Date.now()) {
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = responseCache.keys().next().value
    if (firstKey !== undefined) responseCache.delete(firstKey)
  }
  responseCache.set(key, { data, storedAt: nowMs })
}

function isValidLatLng(lat, lng) {
  const nLat = Number(lat)
  const nLng = Number(lng)
  return (
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180
  )
}

function classifyGoogleError(statusCode, rawBody = {}) {
  const statusStr = String(rawBody?.error?.status || rawBody?.status || '').toUpperCase()
  const msg = String(rawBody?.error?.message || rawBody?.error_message || '')
  const lowerMsg = msg.toLowerCase()

  if (
    statusCode === 403 ||
    statusStr === 'REQUEST_DENIED' ||
    statusStr === 'PERMISSION_DENIED' ||
    lowerMsg.includes('billing') ||
    lowerMsg.includes('not enabled')
  ) {
    return {
      statusCode: 503,
      code: 'GOOGLE_BILLING_DISABLED',
      error:
        'Google Cloud billing is disabled or API access is not authorized for this project. Falling back to Mappls/Leaflet.',
    }
  }
  if (statusCode === 429 || statusStr === 'RESOURCE_EXHAUSTED' || statusStr === 'OVER_QUERY_LIMIT') {
    return {
      statusCode: 429,
      code: 'GOOGLE_QUOTA_EXCEEDED',
      error: 'Google API quota exceeded. Please retry later.',
    }
  }
  return {
    statusCode: statusCode >= 400 && statusCode < 500 ? statusCode : 502,
    code: 'GOOGLE_API_ERROR',
    error: 'Upstream Google API request failed.',
  }
}

export async function handleGoogleServicesRequest(req, res, env = process.env, deps = {}) {
  const mapsServerKey = String(env.GOOGLE_MAPS_SERVER_KEY || '').trim()
  const routesKey = String(env.GOOGLE_ROUTES_API_KEY || mapsServerKey).trim()
  const placesKey = String(env.GOOGLE_PLACES_API_KEY || mapsServerKey).trim()
  const placesLegacyKey = String(env.GOOGLE_PLACES_LEGACY_API_KEY || '').trim()
  const geocodeKey = String(env.GOOGLE_GEOCODING_API_KEY || mapsServerKey).trim()
  const weatherKey = String(env.GOOGLE_WEATHER_API_KEY || '').trim()
  const geminiKey = String(env.GEMINI_API_KEY || '').trim()
  const fetchFn = deps.fetchImpl || fetch

  if (req.method === 'GET') {
    return sendJson(res, 200, {
      success: true,
      configured: {
        mapsServerKey: Boolean(mapsServerKey || (routesKey && (placesKey || placesLegacyKey) && geocodeKey)),
        routesKey: Boolean(routesKey),
        placesKey: Boolean(placesKey),
        placesLegacyKey: Boolean(placesLegacyKey),
        geocodeKey: Boolean(geocodeKey),
        weatherKey: Boolean(weatherKey),
        geminiKey: Boolean(geminiKey),
      },
      defaultMapProvider: 'mappls',
      fallbackMapProvider: 'leaflet',
      note: 'Server-side Google services require active keys and enabled Google Cloud billing (except Gemini AI Studio free tier).',
    })
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      success: false,
      error: 'Method not allowed. Use GET for status or POST for service actions.',
    })
  }

  // Rate limiting & abuse protection
  const rl = checkRateLimit(getClientIp(req), deps.nowMs)
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSeconds))
    return sendJson(res, 429, {
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      error: 'Too many Google API proxy requests. Please retry shortly.',
    })
  }

  // Require authenticated Firebase Bearer token for POST proxy operations
  const authHeader = String(req.headers?.authorization || '')
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!bearerToken) {
    return sendJson(res, 401, {
      success: false,
      code: 'UNAUTHORIZED',
      error: 'Authentication Bearer token is required for Google service operations.',
    })
  }

  if (typeof deps.verifyToken === 'function') {
    const ok = await deps.verifyToken(bearerToken)
    if (!ok) {
      return sendJson(res, 401, {
        success: false,
        code: 'INVALID_TOKEN',
        error: 'Invalid or expired authentication token.',
      })
    }
  } else {
    const adminServices = getSharedAdminServices(env, 'stms-google-proxy-auth')
    if (!adminServices) {
      return sendJson(res, 503, {
        success: false,
        code: 'ADMIN_SDK_NOT_CONFIGURED',
        error:
          'Firebase Admin SDK credentials are not configured on the server to verify authorization tokens.',
      })
    }
    try {
      await adminServices.auth.verifyIdToken(bearerToken, true)
    } catch {
      return sendJson(res, 401, {
        success: false,
        code: 'INVALID_TOKEN',
        error: 'Invalid or expired authentication token.',
      })
    }
  }

  let body
  try {
    body = await readJsonBody(req)
  } catch (err) {
    return sendJson(res, err.statusCode || 400, {
      success: false,
      code: 'INVALID_REQUEST',
      error: err.message || 'Invalid JSON request.',
    })
  }

  const action = String(body.action || '').trim()
  if (!action || !ALLOWED_ACTIONS.has(action)) {
    return sendJson(res, 400, {
      success: false,
      code: 'VALIDATION_ERROR',
      error: 'Valid action is required (routes, places, geocode, weather, gemini).',
    })
  }

  // 1. Google Routes API
  if (action === 'routes') {
    if (!routesKey) {
      return sendJson(res, 503, {
        success: false,
        code: 'GOOGLE_API_NOT_CONFIGURED',
        error: 'GOOGLE_ROUTES_API_KEY / GOOGLE_MAPS_SERVER_KEY is not configured on the server.',
      })
    }
    const { origin, destination, travelMode = 'DRIVE' } = body
    if (!origin || !destination) {
      return sendJson(res, 400, {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Both origin and destination are required.',
      })
    }
    const cacheKey = `routes:${JSON.stringify({ origin, destination, travelMode })}`
    const cached = getCached(cacheKey)
    if (cached) return sendJson(res, 200, { success: true, cached: true, data: cached })

    const toWaypoint = (pt) =>
      typeof pt === 'string'
        ? { address: pt.slice(0, 200) }
        : isValidLatLng(pt?.lat, pt?.lng)
          ? { location: { latLng: { latitude: Number(pt.lat), longitude: Number(pt.lng) } } }
          : null

    const wpOrigin = toWaypoint(origin)
    const wpDest = toWaypoint(destination)
    if (!wpOrigin || !wpDest) {
      return sendJson(res, 400, {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Origin and destination must be valid addresses or { lat, lng } coordinates.',
      })
    }

    try {
      const upstream = await fetchFn('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': routesKey,
          'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
        },
        body: JSON.stringify({
          origin: wpOrigin,
          destination: wpDest,
          travelMode: ['DRIVE', 'WALK', 'TWO_WHEELER'].includes(travelMode) ? travelMode : 'DRIVE',
          computeAlternativeRoutes: true,
        }),
        signal: AbortSignal.timeout(8000),
      })
      const json = await upstream.json().catch(() => ({}))
      if (!upstream.ok || json.error) {
        const mapped = classifyGoogleError(upstream.status, json)
        return sendJson(res, mapped.statusCode, { success: false, ...mapped })
      }
      setCached(cacheKey, json)
      return sendJson(res, 200, { success: true, cached: false, data: json })
    } catch {
      return sendJson(res, 504, {
        success: false,
        code: 'GOOGLE_API_TIMEOUT',
        error: 'Google Routes API request timed out or failed.',
      })
    }
  }

  // 2. Google Places API (New, with optional GOOGLE_PLACES_LEGACY_API_KEY fallback)
  if (action === 'places') {
    const activePlacesKey = placesKey || placesLegacyKey
    if (!activePlacesKey) {
      return sendJson(res, 503, {
        success: false,
        code: 'GOOGLE_API_NOT_CONFIGURED',
        error: 'GOOGLE_PLACES_API_KEY / GOOGLE_MAPS_SERVER_KEY is not configured on the server.',
      })
    }
    const { lat, lng, includedTypes = ['hospital', 'police'], radiusMeters = 3000, textQuery = '' } = body
    const cleanQuery = String(textQuery || '').trim().slice(0, 120)
    if (!cleanQuery && !isValidLatLng(lat, lng)) {
      return sendJson(res, 400, {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Provide valid { lat, lng } coordinates or a textQuery.',
      })
    }
    const boundedRadius = Math.min(20000, Math.max(200, Number(radiusMeters) || 3000))
    const cacheKey = `places:${cleanQuery}:${lat}:${lng}:${boundedRadius}:${JSON.stringify(includedTypes)}`
    const cached = getCached(cacheKey)
    if (cached) return sendJson(res, 200, { success: true, cached: true, data: cached })

    const endpoint = cleanQuery
      ? 'https://places.googleapis.com/v1/places:searchText'
      : 'https://places.googleapis.com/v1/places:searchNearby'
    const payload = cleanQuery
      ? {
          textQuery: cleanQuery,
          maxResultCount: 10,
        }
      : {
          includedTypes: Array.isArray(includedTypes) ? includedTypes.slice(0, 5) : ['hospital'],
          maxResultCount: 10,
          locationRestriction: {
            circle: {
              center: { latitude: Number(lat), longitude: Number(lng) },
              radius: boundedRadius,
            },
          },
        }

    try {
      const upstream = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': placesKey || placesLegacyKey,
          'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.types',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      })
      const json = await upstream.json().catch(() => ({}))
      if (!upstream.ok || json.error) {
        const mapped = classifyGoogleError(upstream.status, json)
        return sendJson(res, mapped.statusCode, { success: false, ...mapped })
      }
      setCached(cacheKey, json)
      return sendJson(res, 200, { success: true, cached: false, data: json })
    } catch {
      return sendJson(res, 504, {
        success: false,
        code: 'GOOGLE_API_TIMEOUT',
        error: 'Google Places API request timed out or failed.',
      })
    }
  }

  // 3. Google Geocoding API
  if (action === 'geocode') {
    if (!geocodeKey) {
      return sendJson(res, 503, {
        success: false,
        code: 'GOOGLE_API_NOT_CONFIGURED',
        error: 'GOOGLE_GEOCODING_API_KEY / GOOGLE_MAPS_SERVER_KEY is not configured on the server.',
      })
    }
    const { address = '', lat, lng } = body
    const cleanAddress = String(address || '').trim().slice(0, 200)
    const hasCoords = lat !== undefined && lng !== undefined && isValidLatLng(lat, lng)
    if (!cleanAddress && !hasCoords) {
      return sendJson(res, 400, {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Provide either a valid address or valid { lat, lng } coordinates.',
      })
    }
    const cacheKey = hasCoords ? `geocode:rev:${lat},${lng}` : `geocode:fwd:${cleanAddress}`
    const cached = getCached(cacheKey)
    if (cached) return sendJson(res, 200, { success: true, cached: true, data: cached })

    const qs = hasCoords
      ? `latlng=${encodeURIComponent(`${Number(lat)},${Number(lng)}`)}`
      : `address=${encodeURIComponent(cleanAddress)}`
    try {
      const upstream = await fetchFn(
        `https://maps.googleapis.com/maps/api/geocode/json?${qs}&key=${encodeURIComponent(geocodeKey)}`,
        { signal: AbortSignal.timeout(8000) }
      )
      const json = await upstream.json().catch(() => ({}))
      if (!upstream.ok || ['REQUEST_DENIED', 'OVER_QUERY_LIMIT', 'INVALID_REQUEST'].includes(json.status)) {
        const mapped = classifyGoogleError(upstream.status, json)
        return sendJson(res, mapped.statusCode, { success: false, ...mapped })
      }
      setCached(cacheKey, json)
      return sendJson(res, 200, { success: true, cached: false, data: json })
    } catch {
      return sendJson(res, 504, {
        success: false,
        code: 'GOOGLE_API_TIMEOUT',
        error: 'Google Geocoding API request timed out or failed.',
      })
    }
  }

  // 4. Google Weather API
  if (action === 'weather') {
    if (!weatherKey) {
      return sendJson(res, 503, {
        success: false,
        code: 'GOOGLE_API_NOT_CONFIGURED',
        error: 'GOOGLE_WEATHER_API_KEY is not configured on the server.',
      })
    }
    const { lat, lng } = body
    if (!isValidLatLng(lat, lng)) {
      return sendJson(res, 400, {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Valid { lat, lng } coordinates are required for weather lookup.',
      })
    }
    const cacheKey = `weather:${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}`
    const cached = getCached(cacheKey)
    if (cached) return sendJson(res, 200, { success: true, cached: true, data: cached })

    try {
      const url = `https://weather.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(weatherKey)}&location.latitude=${encodeURIComponent(Number(lat))}&location.longitude=${encodeURIComponent(Number(lng))}`
      const upstream = await fetchFn(url, { signal: AbortSignal.timeout(8000) })
      const json = await upstream.json().catch(() => ({}))
      if (!upstream.ok || json.error) {
        const mapped = classifyGoogleError(upstream.status, json)
        return sendJson(res, mapped.statusCode, { success: false, ...mapped })
      }
      setCached(cacheKey, json)
      return sendJson(res, 200, { success: true, cached: false, data: json })
    } catch {
      return sendJson(res, 504, {
        success: false,
        code: 'GOOGLE_API_TIMEOUT',
        error: 'Google Weather API request timed out or failed.',
      })
    }
  }

  // 5. Optional Google AI Studio Gemini API (separate key; never uses Maps keys)
  if (action === 'gemini') {
    if (!geminiKey) {
      return sendJson(res, 503, {
        success: false,
        code: 'GEMINI_NOT_CONFIGURED',
        error: 'GEMINI_API_KEY (Google AI Studio) is not configured on the server.',
      })
    }
    const prompt = String(body.prompt || '').trim().slice(0, 2000)
    const context = String(body.context || '').trim().slice(0, 4000)
    if (prompt.length < 3) {
      return sendJson(res, 400, {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Prompt must be at least 3 characters.',
      })
    }
    try {
      const upstream = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: context
                      ? `SmartTraffic Context:\n${context}\n\nRequest:\n${prompt}`
                      : prompt,
                  },
                ],
              },
            ],
          }),
          signal: AbortSignal.timeout(12000),
        }
      )
      const json = await upstream.json().catch(() => ({}))
      if (!upstream.ok || json.error) {
        const mapped = classifyGoogleError(upstream.status, json)
        return sendJson(res, mapped.statusCode, { success: false, ...mapped })
      }
      const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text || ''
      return sendJson(res, 200, { success: true, reply })
    } catch {
      return sendJson(res, 504, {
        success: false,
        code: 'GEMINI_TIMEOUT',
        error: 'Gemini API request timed out or failed.',
      })
    }
  }

  return sendJson(res, 400, {
    success: false,
    code: 'UNKNOWN_ACTION',
    error: `Unsupported Google service action "${action}".`,
  })
}
