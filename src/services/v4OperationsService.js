import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { getFirebaseAuth } from '../firebase/firebaseAuth.js'
import { getFirebaseDb } from '../firebase/firebaseFirestore.js'
import { googleServices } from './googleServices.js'
import { normalizePublicRegistrationNumber } from '../utils/publicChallanSanitizer.js'
import {
  matchStolenVehiclePlate,
  ROAD_CLOSURE_STATUS,
  STOLEN_ALERT_STATUS,
  STOLEN_VEHICLE_STATUS,
  validateRoadClosureInput,
} from './v4OperationsEngine.js'

function genId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`
}

export const v4OperationsService = {
  // 1. Stolen Vehicle Registry & Alerts
  async getStolenVehiclesAndAlerts() {
    const db = getFirebaseDb()
    if (!db) return { vehicles: [], alerts: [] }
    const [vehSnap, alertSnap] = await Promise.all([
      getDocs(query(collection(db, 'stolenVehicles'), orderBy('createdAt', 'desc'), limit(100))).catch(() => ({ docs: [] })),
      getDocs(query(collection(db, 'stolenVehicleAlerts'), orderBy('createdAt', 'desc'), limit(100))).catch(() => ({ docs: [] })),
    ])
    return {
      vehicles: vehSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      alerts: alertSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    }
  },

  async registerStolenVehicle({ registrationNumber, vehicleType = 'Car', firReference = '', notes = '' }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated officer/admin session required.' }
    const normalized = normalizePublicRegistrationNumber(registrationNumber)
    if (normalized.length < 6) return { success: false, error: 'Valid registration number is required.' }
    const vehicleId = genId('STV')
    await setDoc(doc(db, 'stolenVehicles', vehicleId), {
      vehicleId,
      registrationNumber: String(registrationNumber).trim().toUpperCase(),
      normalizedRegistrationNumber: normalized,
      vehicleType: String(vehicleType || 'Car'),
      firNumber: String(firReference || '').trim() || null,
      notes: String(notes || '').trim() || null,
      status: STOLEN_VEHICLE_STATUS.ACTIVE,
      reportedByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id: vehicleId, vehicleId }
  },

  async checkPlateAndRecordAlert({ detectedPlate, detectionSource = 'ANPR_MANUAL', location = 'Checkpoint' }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { matched: false, error: 'Authenticated session required.' }
    const { vehicles } = await this.getStolenVehiclesAndAlerts()
    const match = matchStolenVehiclePlate(detectedPlate, vehicles)
    if (!match) return { matched: false }

    const alertId = genId('STVA')
    await setDoc(doc(db, 'stolenVehicleAlerts', alertId), {
      alertId,
      stolenVehicleId: match.vehicleId || match.id,
      normalizedRegistrationNumber: match.normalizedRegistrationNumber,
      detectionSource,
      location: String(location || 'Checkpoint').trim(),
      status: STOLEN_ALERT_STATUS.ACTIVE,
      detectedByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { matched: true, alertId, vehicle: match }
  },

  async updateStolenAlertStatus(alertId, nextStatus, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated session required.' }
    await updateDoc(doc(db, 'stolenVehicleAlerts', alertId), {
      status: nextStatus,
      reviewedByUid: currentUser.uid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true }
  },

  // 2. Vehicle Compliance Lookup
  async lookupVehicleCompliance(registrationNumber) {
    const db = getFirebaseDb()
    const normalized = normalizePublicRegistrationNumber(registrationNumber)
    if (!db || !normalized) return null
    const snap = await getDocs(
      query(
        collection(db, 'users', 'citizen', 'vehicles'),
        where('normalizedRegistrationNumber', '==', normalized),
        limit(1)
      )
    )
    if (snap.empty) return null
    return { id: snap.docs[0].id, ...snap.docs[0].data() }
  },

  // 3. Road Closures & Diversions
  async getRoadClosures() {
    const db = getFirebaseDb()
    if (!db) return []
    const snap = await getDocs(
      query(collection(db, 'roadClosures'), orderBy('createdAt', 'desc'), limit(50))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async createRoadClosure(input, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated officer/admin session required.' }
    const check = validateRoadClosureInput(input)
    if (!check.valid) return { success: false, error: check.error }
    const closureId = genId('RCL')
    const startAt = String(check.clean.startAt || new Date().toISOString()).slice(0, 40)
    const fallbackEndAt = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString()
    const expectedEndAt = String(check.clean.expectedEndAt || fallbackEndAt).slice(0, 40)
    await setDoc(doc(db, 'roadClosures', closureId), {
      closureId,
      title: check.clean.title,
      affectedRoad: check.clean.affectedRoad,
      reason: check.clean.reason,
      alternativeRoute: check.clean.alternativeRoute,
      status: ROAD_CLOSURE_STATUS.ACTIVE,
      startAt,
      expectedEndAt,
      latitude: check.clean.lat,
      longitude: check.clean.lng,
      severity: check.clean.isEmergencyDiversion ? 'High' : 'Medium',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id: closureId, closureId }
  },

  async updateRoadClosureStatus(closureId, nextStatus, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated officer/admin session required.' }
    const patch = {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    }
    if (nextStatus === ROAD_CLOSURE_STATUS.CLEARED) {
      patch.clearedAt = serverTimestamp()
    }
    await updateDoc(doc(db, 'roadClosures', closureId), patch)
    return { success: true }
  },

  // 4. Admin-Only System Health Check
  async fetchSystemHealth(deps = {}) {
    const auth = (deps.getAuth || getFirebaseAuth)()
    const user = auth?.currentUser
    if (!user) throw new Error('Admin authentication required.')

    const clientChecks = {
      authConnected: Boolean(user?.uid),
      firebaseClientConfigured: true,
      firestoreReadOk: false,
      firestoreReadError: null,
    }

    const db = (deps.getDb || getFirebaseDb)()
    if (!db) {
      clientChecks.firestoreReadError = 'FIRESTORE_NOT_INITIALIZED'
    } else {
      try {
        await (deps.readPublicNotice || (() => getDocs(query(collection(db, 'publicNotices'), limit(1)))))()
        clientChecks.firestoreReadOk = true
      } catch (err) {
        if (err && typeof err.code === 'string' && err.code.length > 0) {
          clientChecks.firestoreReadError = err.code
        } else {
          throw err
        }
      }
    }

    const token = await user.getIdToken()
    const fetchFn = deps.fetchImpl || fetch
    const [res, googleStatus] = await Promise.all([
      fetchFn('/api/system-health', {
        headers: { Authorization: `Bearer ${token}` },
      }),
      googleServices.getStatus({ fetchImpl: fetchFn }),
    ])
    const data = await res.json().catch(() => ({}))
    const googleServiceCards = googleStatus?.configured
      ? [
          {
            id: 'google-maps-server',
            name: 'Google Routes/Places/Geocoding',
            status: googleStatus.configured.mapsServerKey ? 'Configured' : 'Optional / Unset',
            latencyMs: null,
            detail: googleStatus.configured.mapsServerKey
              ? 'Server key(s) present (requires active billing)'
              : 'Server key unset; Mappls/Leaflet active',
          },
          {
            id: 'google-weather',
            name: 'Google Weather API',
            status: googleStatus.configured.weatherKey ? 'Configured' : 'Optional / Unset',
            latencyMs: null,
            detail: googleStatus.configured.weatherKey
              ? 'Weather key present (requires active billing)'
              : 'GOOGLE_WEATHER_API_KEY unset',
          },
          {
            id: 'gemini-ai',
            name: 'Gemini AI Studio',
            status: googleStatus.configured.geminiKey ? 'Configured' : 'Optional / Unset',
            latencyMs: null,
            detail: googleStatus.configured.geminiKey
              ? 'GEMINI_API_KEY configured'
              : 'Optional AI assistant disabled',
          },
        ]
      : []

    if (!res.ok || !data?.success) {
      return {
        success: false,
        degraded: res.status === 503 && data?.code === 'ADMIN_SDK_NOT_CONFIGURED',
        code: data?.code || `HTTP_${res.status}`,
        error: data?.error || `Health check failed (${res.status}).`,
        diagnostic: data?.diagnostic || null,
        checkedAt: new Date().toISOString(),
        totalResponseMs: null,
        clientChecks,
        services: [
          {
            id: 'firebase-client-auth',
            name: 'Firebase Client & Auth',
            status: clientChecks.authConnected ? 'Operational' : 'Failed',
            latencyMs: null,
            detail: clientChecks.authConnected ? 'Authenticated browser session active' : 'No active user',
          },
          {
            id: 'firestore-client-read',
            name: 'Firestore Client Read',
            status: clientChecks.firestoreReadOk ? 'Operational' : 'Failed',
            latencyMs: null,
            detail: clientChecks.firestoreReadOk ? 'Client read succeeded' : clientChecks.firestoreReadError,
          },
          {
            id: 'firebase-admin',
            name: 'Firebase Admin SDK (Server)',
            status: data?.code === 'ADMIN_SDK_NOT_CONFIGURED' ? 'Not Configured' : 'Failed',
            latencyMs: null,
            detail: data?.diagnostic?.error || data?.error || 'Server Admin SDK unavailable',
          },
          ...googleServiceCards,
        ],
      }
    }
    return {
      ...data,
      clientChecks,
      services: [
        {
          id: 'firebase-client-auth',
          name: 'Firebase Client & Auth',
          status: clientChecks.authConnected ? 'Operational' : 'Failed',
          latencyMs: null,
          detail: clientChecks.authConnected ? 'Authenticated browser session active' : 'No active user',
        },
        {
          id: 'firestore-client-read',
          name: 'Firestore Client Read',
          status: clientChecks.firestoreReadOk ? 'Operational' : 'Failed',
          latencyMs: null,
          detail: clientChecks.firestoreReadOk ? 'Client read succeeded' : clientChecks.firestoreReadError,
        },
        ...(data.services || []),
      ],
    }
  },
}
