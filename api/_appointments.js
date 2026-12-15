import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { buildAppointmentSlotKey } from '../src/services/citizenMobilityEngine.js'

const APPT_APP_NAME = 'stms-appointments-admin'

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
  const existing = getApps().find((a) => a.name === APPT_APP_NAME)
  const app =
    existing ||
    initializeApp(
      { credential: cert(creds), projectId: creds.projectId },
      APPT_APP_NAME
    )
  return { db: getFirestore(app), auth: getAuth(app) }
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    return {}
  }
}

/**
 * Transactional Traffic Office Appointment Booking API (prevents double booking).
 */
export async function handleAppointmentsRequest(req, res, env = process.env, deps = {}) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { success: false, error: 'Method not allowed. Use POST.' })
  }

  const admin = deps.admin || getAdminFromEnv(env)
  if (!admin) {
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error: 'Appointment server booking requires Firebase Admin SDK credentials.',
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!token) {
    return sendJson(res, 401, { success: false, error: 'Missing Authorization Bearer token.' })
  }

  let uid = ''
  try {
    const decoded = await admin.auth.verifyIdToken(token, true)
    uid = decoded.uid
  } catch {
    return sendJson(res, 401, { success: false, error: 'Invalid authentication token.' })
  }

  const body = await readJsonBody(req)
  const { officeId = 'HQ-TRAFFIC', serviceType = '', date = '', slot = '' } = body
  if (!serviceType || !date || !slot) {
    return sendJson(res, 400, {
      success: false,
      error: 'serviceType, date, and slot are required.',
    })
  }

  const slotKey = buildAppointmentSlotKey({ officeId, date, slot })
  const lockRef = admin.db.collection('appointmentSlotLocks').doc(slotKey)
  const apptId = `APT-${Date.now().toString(36).toUpperCase()}`
  const apptRef = admin.db.collection('officeAppointments').doc(apptId)

  try {
    await admin.db.runTransaction(async (tx) => {
      const lockSnap = await tx.get(lockRef)
      const lockData = lockSnap.exists ? lockSnap.data() || {} : {}
      const maxCapacity = Number(lockData.maxCapacity || 3)
      const bookedCount = Number(lockData.bookedCount || 0)

      if (bookedCount >= maxCapacity) {
        throw new Error('SLOT_FULL')
      }

      tx.set(
        lockRef,
        {
          slotKey,
          officeId,
          date,
          slot,
          maxCapacity,
          bookedCount: bookedCount + 1,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )

      tx.set(apptRef, {
        appointmentId: apptId,
        citizenUid: uid,
        officeId,
        serviceType,
        date,
        slot,
        slotKey,
        status: 'Confirmed',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      })
    })

    return sendJson(res, 200, { success: true, appointmentId: apptId, slotKey, status: 'Confirmed' })
  } catch (err) {
    if (err?.message === 'SLOT_FULL') {
      return sendJson(res, 409, {
        success: false,
        code: 'SLOT_FULL',
        error: 'Selected appointment slot is full. Please choose another time slot.',
      })
    }
    return sendJson(res, 500, {
      success: false,
      error: err?.message || 'Unable to book appointment.',
    })
  }
}
