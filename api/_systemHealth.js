import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

const HEALTH_APP_NAME = 'stms-health-admin'

function getAdminFromEnv(env = process.env) {
  let creds = null
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    try {
      const p = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON)
      if (p.project_id && p.client_email && p.private_key) {
        creds = {
          projectId: p.project_id,
          clientEmail: p.client_email,
          privateKey: String(p.private_key).replace(/\\n/g, '\n'),
        }
      }
    } catch {
      creds = null
    }
  } else if (
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_CLIENT_EMAIL &&
    env.FIREBASE_PRIVATE_KEY
  ) {
    creds = {
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: String(env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n'),
    }
  }
  if (!creds) return null
  const existing = getApps().find((a) => a.name === HEALTH_APP_NAME)
  const app =
    existing ||
    initializeApp(
      { credential: cert(creds), projectId: creds.projectId },
      HEALTH_APP_NAME
    )
  return { db: getFirestore(app), auth: getAuth(app) }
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
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error: 'Firebase Admin SDK credentials are not configured on the server.',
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
    if (profileSnap?.exists && profile.accountStatus !== 'active') {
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
  ]

  return sendJson(res, 200, {
    success: true,
    checkedAt: new Date().toISOString(),
    totalResponseMs: Date.now() - startedAt,
    services,
  })
}
