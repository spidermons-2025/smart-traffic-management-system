import { getFirebaseAdminDiagnostic, getSharedAdminServices } from './_firebaseAdmin.js'

const HEALTH_APP_NAME = 'stms-health-admin'

function getAdminFromEnv(env = process.env) {
  return getSharedAdminServices(env, HEALTH_APP_NAME)
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

/**
 * Admin-only System Health Monitoring endpoint.
 * Never exposes API keys, tokens, credentials, or raw server stack traces.
 */
export async function handleSystemHealthRequest(req, res, env = process.env, deps = {}) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed. Use GET.' })
  }

  const admin = deps.admin || getAdminFromEnv(env)
  if (!admin) {
    const diagnostic = getFirebaseAdminDiagnostic(env)
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error: 'Firebase Admin SDK credentials are not configured on the server.',
      diagnostic,
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    return sendJson(res, 401, { success: false, error: 'Missing Authorization Bearer token.' })
  }

  try {
    const decoded = await admin.auth.verifyIdToken(token, true)
    const idxSnap = await admin.db.collection('roleIndex').doc(decoded.uid).get()
    const idx = idxSnap.data() || {}
    if (!idxSnap.exists || idx.role !== 'admin') {
      return sendJson(res, 403, { success: false, error: 'Forbidden: Admin access required.' })
    }
    const adminProfileCol = admin.db.collection('users').doc('admin').collection('users')
    const profileId = idx.profileDocId || idx.slug
    const profileSnap = profileId
      ? await adminProfileCol.doc(profileId).get()
      : (await adminProfileCol.where('uid', '==', decoded.uid).limit(1).get()).docs[0]
    const profile = profileSnap?.exists ? profileSnap.data() || {} : {}
    if (!profileSnap?.exists || profile.accountStatus !== 'active') {
      return sendJson(res, 403, { success: false, error: 'Forbidden: Active Admin account required.' })
    }
  } catch {
    return sendJson(res, 401, { success: false, error: 'Invalid or expired authentication token.' })
  }

  const startedAt = Date.now()
  let firestoreHealthy = false
  let firestoreLatencyMs = null
  let firestoreError = null

  try {
    const t0 = Date.now()
    await admin.db.collection('roleIndex').limit(1).get()
    firestoreLatencyMs = Date.now() - t0
    firestoreHealthy = true
  } catch (err) {
    firestoreError = err?.code || 'FIRESTORE_CHECK_FAILED'
  }

  const services = [
    {
      id: 'firebase-admin',
      name: 'Firebase Admin & Firestore',
      status: firestoreHealthy ? 'Operational' : 'Degraded',
      latencyMs: firestoreLatencyMs,
      detail: firestoreHealthy ? 'Connected to Firestore' : firestoreError,
    },
    {
      id: 'anpr-proxy',
      name: 'Plate Recognizer ANPR Proxy',
      status: env.PLATE_RECOGNIZER_API_TOKEN ? 'Configured' : 'Not Configured',
      latencyMs: null,
      detail: env.PLATE_RECOGNIZER_API_TOKEN
        ? 'Server token present'
        : 'PLATE_RECOGNIZER_API_TOKEN missing',
    },
    {
      id: 'mappls-sdk',
      name: 'Mappls Web Maps SDK',
      status: env.VITE_MAPPLS_API_KEY ? 'Configured' : 'Not Configured',
      latencyMs: null,
      detail: env.VITE_MAPPLS_API_KEY
        ? 'Browser SDK key configured'
        : 'VITE_MAPPLS_API_KEY missing',
    },
    {
      id: 'escalation-cron',
      name: 'Escalation Cron Secret',
      status: env.CRON_SECRET ? 'Configured' : 'Optional / Unset',
      latencyMs: null,
      detail: env.CRON_SECRET ? 'CRON_SECRET configured' : 'On-demand mode only',
    },
    {
      id: 'google-maps-server',
      name: 'Google Routes/Places/Geocoding',
      status: env.GOOGLE_MAPS_SERVER_KEY ? 'Configured' : 'Optional / Unset',
      latencyMs: null,
      detail: env.GOOGLE_MAPS_SERVER_KEY
        ? 'Server key present (requires active billing)'
        : 'GOOGLE_MAPS_SERVER_KEY unset; Mappls/Leaflet active',
    },
    {
      id: 'google-weather',
      name: 'Google Weather API',
      status: env.GOOGLE_WEATHER_API_KEY ? 'Configured' : 'Optional / Unset',
      latencyMs: null,
      detail: env.GOOGLE_WEATHER_API_KEY
        ? 'Weather key present (requires active billing)'
        : 'GOOGLE_WEATHER_API_KEY unset',
    },
    {
      id: 'gemini-ai',
      name: 'Gemini AI Studio',
      status: env.GEMINI_API_KEY ? 'Configured' : 'Optional / Unset',
      latencyMs: null,
      detail: env.GEMINI_API_KEY
        ? 'GEMINI_API_KEY configured'
        : 'Optional AI assistant disabled',
    },
  ]

  return sendJson(res, 200, {
    success: true,
    degraded: !firestoreHealthy,
    checkedAt: new Date().toISOString(),
    totalResponseMs: Date.now() - startedAt,
    services,
  })
}
