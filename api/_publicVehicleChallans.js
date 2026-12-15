import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import {
  buildPublicChallanSummary,
  sanitizePublicChallan,
  sanitizePublicVehicle,
  validatePublicRegistrationNumber,
} from '../src/utils/publicChallanSanitizer.js'

const PUBLIC_CHALLAN_APP_NAME = 'stms-public-challan-admin'
const RATE_LIMIT_WINDOW_MS = 60 * 1000
const RATE_LIMIT_MAX_REQUESTS = 15
const RATE_LIMIT_MAX_KEYS = 10_000
const rateLimitStore = new Map()

export function resetPublicChallanRateLimitForTests() {
  rateLimitStore.clear()
}

function getClientIp(req) {
  // Prefer the platform-provided single-client header. Do not trust a client-supplied
  // x-forwarded-for chain as the rate-limit identity.
  const platformIp = String(req.headers?.['x-real-ip'] || '').trim()
  return platformIp || req.socket?.remoteAddress || 'unknown'
}

function checkRateLimit(clientIp, nowMs = Date.now()) {
  const entry = rateLimitStore.get(clientIp)
  if (!entry || nowMs - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    if (rateLimitStore.size >= RATE_LIMIT_MAX_KEYS) {
      for (const [key, value] of rateLimitStore) {
        if (nowMs - value.windowStart >= RATE_LIMIT_WINDOW_MS) rateLimitStore.delete(key)
      }
    }
    if (!rateLimitStore.has(clientIp) && rateLimitStore.size >= RATE_LIMIT_MAX_KEYS) {
      return { allowed: false, retryAfterSeconds: 60 }
    }
    rateLimitStore.set(clientIp, { windowStart: nowMs, count: 1 })
    return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1 }
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((RATE_LIMIT_WINDOW_MS - (nowMs - entry.windowStart)) / 1000)
    )
    return { allowed: false, retryAfterSeconds }
  }
  entry.count += 1
  return { allowed: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count }
}

function getAdminDbFromEnv(env = process.env) {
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
  const existing = getApps().find((a) => a.name === PUBLIC_CHALLAN_APP_NAME)
  const app =
    existing ||
    initializeApp(
      { credential: cert(creds), projectId: creds.projectId },
      PUBLIC_CHALLAN_APP_NAME
    )
  return getFirestore(app)
}

function sendJson(res, status, body, extraHeaders = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  Object.entries(extraHeaders).forEach(([k, v]) => res.setHeader(k, v))
  res.end(JSON.stringify(body))
}

export async function handlePublicVehicleChallansRequest(
  req,
  res,
  env = process.env,
  deps = {}
) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return sendJson(res, 405, {
      success: false,
      error: 'Method not allowed. Use GET.',
    })
  }

  const clientIp = getClientIp(req)
  const rateCheck = checkRateLimit(clientIp, deps.nowMs)
  if (!rateCheck.allowed) {
    return sendJson(
      res,
      429,
      {
        success: false,
        code: 'RATE_LIMITED',
        error: `Too many requests. Please try again in ${rateCheck.retryAfterSeconds} seconds.`,
      },
      { 'Retry-After': String(rateCheck.retryAfterSeconds) }
    )
  }

  const reqUrl = new URL(req.url || '/', 'http://localhost')
  const rawReg = reqUrl.searchParams.get('registrationNumber') || ''
  const validation = validatePublicRegistrationNumber(rawReg)
  if (!validation.valid) {
    return sendJson(res, 400, {
      success: false,
      code: 'INVALID_REGISTRATION_NUMBER',
      error: validation.error,
    })
  }

  let db
  try {
    db = deps.db || getAdminDbFromEnv(env)
  } catch {
    db = null
  }
  if (!db) {
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error: 'Public vehicle challan lookup is temporarily unavailable.',
    })
  }

  try {
    const normalized = validation.normalized

    // Query canonical challans collection (`users/office/challans`)
    const challanSnap = await db
      .collection('users')
      .doc('office')
      .collection('challans')
      .where('normalizedRegistrationNumber', '==', normalized)
      .limit(50)
      .get()

    let challanDocs = challanSnap.docs.map((d) => ({ id: d.id, ...d.data() }))

    // Fallback query if older records stored registrationNumber without normalizedRegistrationNumber
    if (challanDocs.length === 0) {
      const fallbackSnap = await db
        .collection('users')
        .doc('office')
        .collection('challans')
        .where('registrationNumber', '==', normalized)
        .limit(50)
        .get()
      challanDocs = fallbackSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }

    // Fetch minimal vehicle category metadata (`users/citizen/vehicles`) without exposing PII
    let vehicleDoc = null
    const vehSnap = await db
      .collection('users')
      .doc('citizen')
      .collection('vehicles')
      .where('normalizedRegistrationNumber', '==', normalized)
      .limit(1)
      .get()
    if (!vehSnap.empty) {
      vehicleDoc = vehSnap.docs[0].data()
    }

    // Fetch optional violation locations (`users/office/violations`) for matched challans
    const violationIds = [
      ...new Set(challanDocs.map((c) => c.violationId).filter(Boolean)),
    ].slice(0, 25)
    const violationsById = {}
    await Promise.all(
      violationIds.map(async (vioId) => {
        try {
          const vSnap = await db
            .collection('users')
            .doc('office')
            .collection('violations')
            .doc(vioId)
            .get()
          if (vSnap.exists) {
            violationsById[vioId] = vSnap.data()
          }
        } catch {
          // Ignore single missing violation doc
        }
      })
    )

    const sanitizedList = challanDocs.map((c) =>
      sanitizePublicChallan(c, c.violationId ? violationsById[c.violationId] : null)
    )
    const { summary, challans } = buildPublicChallanSummary(sanitizedList)

    return sendJson(res, 200, {
      success: true,
      vehicle: sanitizePublicVehicle(vehicleDoc, normalized),
      summary,
      challans,
      disclaimer:
        'Information is retrieved from available SmartTraffic records. This service does not guarantee that all government traffic challans are included.',
    })
  } catch {
    return sendJson(res, 500, {
      success: false,
      code: 'LOOKUP_FAILED',
      error: 'Unable to retrieve challan records. Please try again.',
    })
  }
}
