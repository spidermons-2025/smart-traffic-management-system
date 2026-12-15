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
    const id = genId('STV')
    await setDoc(doc(db, 'stolenVehicles', id), {
      id,
      registrationNumber: String(registrationNumber).trim().toUpperCase(),
      normalizedRegistrationNumber: normalized,
      vehicleType: String(vehicleType || 'Car'),
      firReference: String(firReference || '').trim(),
      notes: String(notes || '').trim(),
      status: STOLEN_VEHICLE_STATUS.ACTIVE,
      reportedByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  async checkPlateAndRecordAlert({ detectedPlate, detectionSource = 'ANPR_MANUAL', location = 'Checkpoint' }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { matched: false, error: 'Authenticated session required.' }
    const { vehicles } = await this.getStolenVehiclesAndAlerts()
    const match = matchStolenVehiclePlate(detectedPlate, vehicles)
    if (!match) return { matched: false }

    const alertId = genId('STVA')
    await setDoc(doc(db, 'stolenVehicleAlerts', alertId), {
      id: alertId,
      stolenVehicleId: match.id,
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
      verifiedByUid: currentUser.uid,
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
    const id = genId('RCL')
    await setDoc(doc(db, 'roadClosures', id), {
      id,
      ...check.clean,
      status: ROAD_CLOSURE_STATUS.ACTIVE,
      createdByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  async updateRoadClosureStatus(closureId, nextStatus, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated officer/admin session required.' }
    await updateDoc(doc(db, 'roadClosures', closureId), {
      status: nextStatus,
      updatedByUid: currentUser.uid,
      updatedAt: serverTimestamp(),
    })
    return { success: true }
  },

  // 4. Admin-Only System Health Check
  async fetchSystemHealth() {
    const auth = getFirebaseAuth()
    const user = auth?.currentUser
    if (!user) throw new Error('Admin authentication required.')
    const token = await user.getIdToken()
    const res = await fetch('/api/system-health', {
      headers: { Authorization: `Bearer ${token}` },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || `Health check failed (${res.status}).`)
    }
    return data
  },
}
