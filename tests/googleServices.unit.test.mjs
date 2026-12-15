import test from 'node:test'
import assert from 'node:assert/strict'
import {
  handleGoogleServicesRequest,
  resetGoogleServicesCacheForTests,
} from '../api/_googleServices.js'
import { loadGoogleMapsSdk, resetGoogleMapsLoaderForTests } from '../src/services/googleMapsLoader.js'
import {
  googleServices,
  MAP_PROVIDERS,
  resolveMapProviderConfig,
} from '../src/services/googleServices.js'

function makeRes() {
  const headers = {}
  return {
    statusCode: 200,
    headers,
    body: '',
    setHeader(k, v) {
      headers[k.toLowerCase()] = v
    },
    end(s) {
      this.body = s
    },
  }
}

test('resolveMapProviderConfig keeps Mappls default, Leaflet fallback, and Google optional', () => {
  const defWithMappls = resolveMapProviderConfig({ VITE_MAPPLS_API_KEY: 'mappls-key' })
  assert.equal(defWithMappls.primary, MAP_PROVIDERS.MAPPLS)
  assert.equal(defWithMappls.fallback, MAP_PROVIDERS.LEAFLET)

  const defNoKeys = resolveMapProviderConfig({})
  assert.equal(defNoKeys.primary, MAP_PROVIDERS.LEAFLET)

  const googleMissingKey = resolveMapProviderConfig({
    VITE_MAP_PROVIDER: 'google',
    VITE_MAPPLS_API_KEY: 'mappls-key',
  })
  assert.equal(googleMissingKey.primary, MAP_PROVIDERS.MAPPLS)
  assert.equal(googleMissingKey.googleBrowserKeyPresent, false)

  const googleConfigured = resolveMapProviderConfig({
    VITE_MAP_PROVIDER: 'google',
    VITE_GOOGLE_MAPS_BROWSER_KEY: 'browser-key',
    VITE_MAPPLS_API_KEY: 'mappls-key',
  })
  assert.equal(googleConfigured.primary, MAP_PROVIDERS.GOOGLE)
  assert.equal(googleConfigured.fallback, MAP_PROVIDERS.MAPPLS)
})

test('loadGoogleMapsSdk rejects safely when key is missing or non-browser', async () => {
  resetGoogleMapsLoaderForTests()
  await assert.rejects(() => loadGoogleMapsSdk(''), /browser key is missing/i)
  await assert.rejects(() => loadGoogleMapsSdk('test-key'), /browser environment/i)
})

test('/api/google-services enforces auth, rate limits, validation, billing-disabled, and never leaks keys', async () => {
  resetGoogleServicesCacheForTests()

  // 1. GET returns non-secret status
  const getRes = makeRes()
  await handleGoogleServicesRequest(
    { method: 'GET' },
    getRes,
    {
      GOOGLE_MAPS_SERVER_KEY: 'SECRET_MAPS_KEY',
      GOOGLE_WEATHER_API_KEY: 'SECRET_WEATHER_KEY',
      GEMINI_API_KEY: 'SECRET_GEMINI_KEY',
    }
  )
  assert.equal(getRes.statusCode, 200)
  assert.equal(getRes.body.includes('SECRET_MAPS_KEY'), false)
  assert.equal(getRes.body.includes('SECRET_WEATHER_KEY'), false)
  assert.equal(getRes.body.includes('SECRET_GEMINI_KEY'), false)
  const getJson = JSON.parse(getRes.body)
  assert.equal(getJson.configured.mapsServerKey, true)
  assert.equal(getJson.configured.weatherKey, true)
  assert.equal(getJson.configured.geminiKey, true)

  // 2. POST without Bearer token -> 401
  const noAuthRes = makeRes()
  await handleGoogleServicesRequest(
    { method: 'POST', headers: { 'x-real-ip': '1.2.3.4' }, body: { action: 'geocode', address: 'Kolkata' } },
    noAuthRes,
    {}
  )
  assert.equal(noAuthRes.statusCode, 401)

  // 3. POST with invalid token -> 401
  const badAuthRes = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer bad', 'x-real-ip': '1.2.3.5' },
      body: { action: 'geocode', address: 'Kolkata' },
    },
    badAuthRes,
    {},
    { verifyToken: async () => false }
  )
  assert.equal(badAuthRes.statusCode, 401)

  // 4. Missing credentials -> 503 GOOGLE_API_NOT_CONFIGURED / GEMINI_NOT_CONFIGURED
  const missingKeyRes = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer ok', 'x-real-ip': '1.2.3.6' },
      body: { action: 'routes', origin: 'Kolkata', destination: 'Howrah' },
    },
    missingKeyRes,
    {},
    { verifyToken: async () => true }
  )
  assert.equal(missingKeyRes.statusCode, 503)
  assert.equal(JSON.parse(missingKeyRes.body).code, 'GOOGLE_API_NOT_CONFIGURED')

  // 5. Upstream billing disabled (403 / REQUEST_DENIED) -> 503 GOOGLE_BILLING_DISABLED
  const billingRes = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer ok', 'x-real-ip': '1.2.3.7' },
      body: { action: 'geocode', address: 'Park Street Kolkata' },
    },
    billingRes,
    { GOOGLE_MAPS_SERVER_KEY: 'SECRET_MAPS_KEY' },
    {
      verifyToken: async () => true,
      fetchImpl: async () => ({
        ok: false,
        status: 403,
        json: async () => ({ status: 'REQUEST_DENIED', error_message: 'Billing must be enabled.' }),
      }),
    }
  )
  assert.equal(billingRes.statusCode, 503)
  assert.equal(JSON.parse(billingRes.body).code, 'GOOGLE_BILLING_DISABLED')
  assert.equal(billingRes.body.includes('SECRET_MAPS_KEY'), false)

  // 6. Upstream quota exceeded (429) -> 429 GOOGLE_QUOTA_EXCEEDED
  const quotaRes = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer ok', 'x-real-ip': '1.2.3.8' },
      body: { action: 'weather', lat: 22.57, lng: 88.36 },
    },
    quotaRes,
    { GOOGLE_WEATHER_API_KEY: 'SECRET_WEATHER_KEY' },
    {
      verifyToken: async () => true,
      fetchImpl: async () => ({
        ok: false,
        status: 429,
        json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED' } }),
      }),
    }
  )
  assert.equal(quotaRes.statusCode, 429)
  assert.equal(JSON.parse(quotaRes.body).code, 'GOOGLE_QUOTA_EXCEEDED')

  // 7. Caching on geocode & no caching on gemini
  let geocodeCalls = 0
  for (let i = 0; i < 2; i += 1) {
    const r = makeRes()
    await handleGoogleServicesRequest(
      {
        method: 'POST',
        headers: { authorization: 'Bearer ok', 'x-real-ip': '1.2.3.9' },
        body: { action: 'geocode', address: 'Esplanade Kolkata' },
      },
      r,
      { GOOGLE_MAPS_SERVER_KEY: 'SECRET_MAPS_KEY' },
      {
        verifyToken: async () => true,
        fetchImpl: async () => {
          geocodeCalls += 1
          return { ok: true, status: 200, json: async () => ({ status: 'OK', results: [{ formatted_address: 'Esplanade' }] }) }
        },
      }
    )
    assert.equal(r.statusCode, 200)
    assert.equal(JSON.parse(r.body).cached, i === 1)
  }
  assert.equal(geocodeCalls, 1)

  // 8. Rate limiting (21st request from same IP -> 429)
  for (let i = 0; i < 20; i += 1) {
    const r = makeRes()
    await handleGoogleServicesRequest(
      {
        method: 'POST',
        headers: { authorization: 'Bearer ok', 'x-real-ip': '10.9.9.9' },
        body: { action: 'gemini', prompt: 'Hello' },
      },
      r,
      {},
      { verifyToken: async () => true, nowMs: 500000 }
    )
    assert.equal(r.statusCode, 503) // GEMINI_NOT_CONFIGURED
  }
  const rlRes = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer ok', 'x-real-ip': '10.9.9.9' },
      body: { action: 'gemini', prompt: 'Hello' },
    },
    rlRes,
    {},
    { verifyToken: async () => true, nowMs: 500000 }
  )
  assert.equal(rlRes.statusCode, 429)
  assert.equal(JSON.parse(rlRes.body).code, 'RATE_LIMIT_EXCEEDED')
})

test('googleServices client handles billing-disabled, network failures, and success gracefully', async () => {
  const billingFail = await googleServices.computeRoutes(
    { origin: 'A', destination: 'B' },
    {
      getAuth: () => ({ currentUser: { getIdToken: async () => 'tok' } }),
      fetchImpl: async () => ({
        ok: false,
        status: 503,
        json: async () => ({ success: false, code: 'GOOGLE_BILLING_DISABLED', error: 'Billing disabled' }),
      }),
    }
  )
  assert.equal(billingFail.success, false)
  assert.equal(billingFail.available, false)
  assert.equal(billingFail.code, 'GOOGLE_BILLING_DISABLED')

  const netFail = await googleServices.fetchCurrentWeather(
    { lat: 22.57, lng: 88.36 },
    {
      getAuth: () => ({ currentUser: { getIdToken: async () => 'tok' } }),
      fetchImpl: async () => {
        throw new Error('Network unreachable')
      },
    }
  )
  assert.equal(netFail.success, false)
  assert.equal(netFail.code, 'NETWORK_OR_TIMEOUT_ERROR')
})

test('/api/google-services POST fails closed (503) when Firebase Admin SDK is not configured', async () => {
  resetGoogleServicesCacheForTests()
  const res = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer tok', 'x-real-ip': '10.1.2.3' },
      body: { action: 'geocode', address: 'Kolkata' },
    },
    res,
    { GOOGLE_MAPS_SERVER_KEY: 'SECRET_MAPS_KEY' }
  )
  assert.equal(res.statusCode, 503)
  assert.equal(JSON.parse(res.body).code, 'ADMIN_SDK_NOT_CONFIGURED')
})

test('v4OperationsService.fetchSystemHealth includes Google configuration cards even when Admin SDK is 503', async () => {
  const { v4OperationsService } = await import('../src/services/v4OperationsService.js')
  const health = await v4OperationsService.fetchSystemHealth({
    getAuth: () => ({ currentUser: { uid: 'adm-1', getIdToken: async () => 'tok' } }),
    getDb: () => ({}),
    readPublicNotice: async () => ({ docs: [] }),
    fetchImpl: async (url) => {
      if (url === '/api/system-health') {
        return {
          ok: false,
          status: 503,
          json: async () => ({ success: false, code: 'ADMIN_SDK_NOT_CONFIGURED', error: 'Not configured' }),
        }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          configured: { mapsServerKey: true, weatherKey: true, geminiKey: false },
        }),
      }
    },
  })
  const ids = health.services.map((s) => s.id)
  assert.equal(ids.includes('google-maps-server'), true)
  assert.equal(ids.includes('google-weather'), true)
  assert.equal(ids.includes('gemini-ai'), true)
  assert.equal(health.services.find((s) => s.id === 'google-maps-server')?.status, 'Configured')
  assert.equal(health.services.find((s) => s.id === 'gemini-ai')?.status, 'Optional / Unset')
})

test('/api/google-services supports GOOGLE_PLACES_LEGACY_API_KEY fallback without exposing key', async () => {
  resetGoogleServicesCacheForTests()
  const res = makeRes()
  await handleGoogleServicesRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer ok', 'x-real-ip': '10.2.3.4' },
      body: { action: 'places', lat: 22.57, lng: 88.36, includedTypes: ['hospital'] },
    },
    res,
    { GOOGLE_PLACES_LEGACY_API_KEY: 'SECRET_LEGACY_PLACES_KEY' },
    {
      verifyToken: async () => true,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ places: [{ id: 'p1', displayName: { text: 'Medical College' } }] }),
      }),
    }
  )
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.includes('SECRET_LEGACY_PLACES_KEY'), false)
  assert.equal(JSON.parse(res.body).data.places.length, 1)
})
