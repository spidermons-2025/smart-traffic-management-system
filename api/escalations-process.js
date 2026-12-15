import { getFirestore } from 'firebase-admin/firestore'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { processEscalationsWithAdminSdk } from './_escalationProcessor.js'

const ESC_APP_NAME = 'stms-escalation-admin'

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
  } else if (env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    creds = {
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKey: String(env.FIREBASE_PRIVATE_KEY).replace(/\\n/g, '\n'),
    }
  }
  if (!creds) return null
  const existing = getApps().find((a) => a.name === ESC_APP_NAME)
  const app = existing || initializeApp({ credential: cert(creds), projectId: creds.projectId }, ESC_APP_NAME)
  return { db: getFirestore(app), auth: getAuth(app) }
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export async function handleEscalationProcessRequest(req, res, env = process.env) {
  if (req.method === 'GET') {
    return sendJson(res, 200, {
      configured: Boolean(getAdminDbFromEnv(env)),
      scheduler: 'GitHub Actions Cron (*/15 * * * *) + On-Demand Command Center',
    })
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed. Use POST.' })
  }

  const admin = getAdminDbFromEnv(env)
  if (!admin) {
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error: 'Firebase Admin SDK credentials not configured on server for background escalation.',
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  const cronSecret = String(env.CRON_SECRET || '').trim()

  let actorLabel = 'Scheduled Escalation Processor'
  if (cronSecret && token === cronSecret) {
    actorLabel = 'GitHub Actions Cron Escalation'
  } else if (token) {
    try {
      const decoded = await admin.auth.verifyIdToken(token, true)
      const idxSnap = await admin.db.collection('roleIndex').doc(decoded.uid).get()
      const idx = idxSnap.data() || {}
      if (!idxSnap.exists || !['admin', 'office'].includes(idx.role)) {
        return sendJson(res, 403, { success: false, error: 'Forbidden: Admin or Senior Officer required.' })
      }
      const profileCol = admin.db.collection('users').doc(idx.role).collection('users')
      const profileId = idx.profileDocId || idx.slug
      const profileSnap = profileId
        ? await profileCol.doc(profileId).get()
        : (await profileCol.where('uid', '==', decoded.uid).limit(1).get()).docs[0]
      const profile = profileSnap?.exists ? profileSnap.data() || {} : {}
      const isActive = profile.accountStatus === 'active'
      const staffRole = String(profile.staffRole || decoded.staffRole || '').toLowerCase()
      const isAuthorized =
        isActive &&
        (idx.role === 'admin' ||
          ['super_admin', 'admin', 'senior_officer', 'department_manager'].includes(staffRole))
      if (!isAuthorized) {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Active Admin or Senior Officer / Department Manager role required.',
        })
      }
      actorLabel = `On-Demand Escalation (${decoded.email || decoded.uid})`
    } catch {
      return sendJson(res, 401, { success: false, error: 'Invalid Firebase ID Token or Cron Secret.' })
    }
  } else {
    return sendJson(res, 401, { success: false, error: 'Missing Authorization Bearer token.' })
  }

  try {
    const result = await processEscalationsWithAdminSdk(admin.db, actorLabel)
    return sendJson(res, 200, { success: true, ...result })
  } catch {
    return sendJson(res, 500, {
      success: false,
      error: 'Escalation processor failed due to an internal server error.',
    })
  }
}

export default async function handler(req, res) {
  return handleEscalationProcessRequest(req, res, process.env)
}
