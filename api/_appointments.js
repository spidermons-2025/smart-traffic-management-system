import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { buildAppointmentSlotKey } from '../src/services/citizenMobilityEngine.js'

const APPT_APP_NAME = 'stms-appointments-admin'
const MAX_BODY_BYTES = 16 * 1024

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
  if (req.body && typeof req.body === 'object') {
    if (Buffer.byteLength(JSON.stringify(req.body), 'utf8') > MAX_BODY_BYTES) {
      const error = new Error('PAYLOAD_TOO_LARGE')
      error.code = 'PAYLOAD_TOO_LARGE'
      throw error
    }
    return req.body
  }

  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bytes += buffer.length
    if (bytes > MAX_BODY_BYTES) {
      const error = new Error('PAYLOAD_TOO_LARGE')
      error.code = 'PAYLOAD_TOO_LARGE'
      throw error
    }
    chunks.push(buffer)
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    const error = new Error('INVALID_JSON')
    error.code = 'INVALID_JSON'
    throw error
  }
}

function isValidCalendarDate(value) {
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function getIndiaToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

/**
 * Transactional citizen appointment booking API (prevents double booking).
 * Only active citizen profiles may create appointments.
 */
export async function handleAppointmentsRequest(req, res, env = process.env, deps = {}) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, { success: false, error: 'Method not allowed. Use POST.' })
  }

  let admin
  try {
    admin = deps.admin || getAdminFromEnv(env)
  } catch {
    admin = null
  }
  if (!admin) {
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error: 'Appointment booking is temporarily unavailable.',
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const tokenMatch = authHeader.match(/^Bearer\\s+(.+)$/i)
  const token = tokenMatch ? tokenMatch[1].trim() : ''
  if (!token) {
    return sendJson(res, 401, { success: false, error: 'Authentication is required.' })
  }

  let uid = ''
  try {
    const decoded = await admin.auth.verifyIdToken(token, true)
    uid = decoded.uid
    if (!uid) throw new Error('INVALID_UID')
  } catch {
    return sendJson(res, 401, { success: false, error: 'Invalid authentication token.' })
  }

  try {
    const roleSnap = await admin.db.collection('roleIndex').doc(uid).get()
    const roleIndex = roleSnap.exists ? roleSnap.data() || {} : {}
    if (roleIndex.role !== 'citizen' || !roleIndex.profileDocId) {
      return sendJson(res, 403, {
        success: false,
        error: 'Only active citizen accounts can book appointments.',
      })
    }

    const profileSnap = await admin.db
      .collection('users')
      .doc('citizen')
      .collection('users')
      .doc(roleIndex.profileDocId)
      .get()
    const profile = profileSnap.exists ? profileSnap.data() || {} : {}
    if (profile.accountStatus !== 'active' || profile.uid !== uid) {
      return sendJson(res, 403, {
        success: false,
        error: 'Only active citizen accounts can book appointments.',
      })
    }

    let body
    try {
      body = await readJsonBody(req)
    } catch (error) {
      if (error?.code === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { success: false, error: 'Request body is too large.' })
      }
      return sendJson(res, 400, { success: false, error: 'Request body must contain valid JSON.' })
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendJson(res, 400, { success: false, error: 'Invalid appointment request.' })
    }

    const officeId = String(body.officeId || 'HQ-TRAFFIC').trim().toUpperCase()
    const serviceType = String(body.serviceType || '').trim()
    const date = String(body.date || '').trim()
    const slot = String(body.slot || '').trim()

    if (
      !/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(officeId) ||
      serviceType.length < 2 ||
      serviceType.length > 100 ||
      /[\\u0000-\\u001F\\u007F]/.test(serviceType) ||
      !isValidCalendarDate(date) ||
      date < getIndiaToday() ||
      slot.length < 2 ||
      slot.length > 80 ||
      /[\\u0000-\\u001F\\u007F/\\\\]/.test(slot)
    ) {
      return sendJson(res, 400, {
        success: false,
        error: 'Provide a valid office, service, future appointment date, and time slot.',
      })
    }

    const slotKey = buildAppointmentSlotKey({ officeId, date, slot })
    const lockRef = admin.db.collection('appointmentSlotLocks').doc(slotKey)
    const apptRef = admin.db.collection('officeAppointments').doc()

    await admin.db.runTransaction(async (tx) => {
      const lockSnap = await tx.get(lockRef)
      const lockData = lockSnap.exists ? lockSnap.data() || {} : {}
      const storedCapacity = Number(lockData.maxCapacity)
      const storedBooked = Number(lockData.bookedCount)
      const maxCapacity =
        Number.isInteger(storedCapacity) && storedCapacity > 0 && storedCapacity <= 100
          ? storedCapacity
          : 3
      const bookedCount =
        Number.isInteger(storedBooked) && storedBooked >= 0 ? storedBooked : 0

      if (bookedCount >= maxCapacity) {
        const error = new Error('SLOT_FULL')
        error.code = 'SLOT_FULL'
        throw error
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
        appointmentId: apptRef.id,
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

    return sendJson(res, 200, {
      success: true,
      appointmentId: apptRef.id,
      slotKey,
      status: 'Confirmed',
    })
  } catch (error) {
    if (error?.code === 'SLOT_FULL' || error?.message === 'SLOT_FULL') {
      return sendJson(res, 409, {
        success: false,
        code: 'SLOT_FULL',
        error: 'Selected appointment slot is full. Please choose another time slot.',
      })
    }
    return sendJson(res, 500, {
      success: false,
      error: 'Unable to book appointment. Please try again.',
    })
  }
}
