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
} from 'firebase/firestore'
import { getFirebaseDb } from '../firebase/firebaseFirestore.js'
import {
  validateSchoolZoneInput,
  validateTrafficEventInput,
} from './v5CityEngine.js'

function genId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`
}

export const v5CityService = {
  async getSchoolZones() {
    const db = getFirebaseDb()
    if (!db) return []
    const snap = await getDocs(
      query(collection(db, 'schoolZones'), orderBy('createdAt', 'desc'), limit(50))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async createSchoolZone(input, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated staff session required.' }
    const check = validateSchoolZoneInput(input)
    if (!check.valid) return { success: false, error: check.error }
    const id = genId('SCH')
    await setDoc(doc(db, 'schoolZones', id), {
      id,
      ...check.clean,
      status: 'Active',
      createdByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  async getTrafficEvents() {
    const db = getFirebaseDb()
    if (!db) return []
    const snap = await getDocs(
      query(collection(db, 'trafficEvents'), orderBy('createdAt', 'desc'), limit(50))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async createTrafficEvent(input, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authenticated staff session required.' }
    const check = validateTrafficEventInput(input)
    if (!check.valid) return { success: false, error: check.error }
    const id = genId('EVT')
    await setDoc(doc(db, 'trafficEvents', id), {
      id,
      ...check.clean,
      status: 'Planned',
      createdByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  async publishTrafficEvent(eventId, published = true) {
    const db = getFirebaseDb()
    if (!db || !eventId) return
    await updateDoc(doc(db, 'trafficEvents', eventId), {
      publishedToPublic: Boolean(published),
      updatedAt: serverTimestamp(),
    })
  },

  async getCameras() {
    const db = getFirebaseDb()
    if (!db) return []
    const snap = await getDocs(
      query(collection(db, 'cameraInstallations'), orderBy('createdAt', 'desc'), limit(80))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async registerCamera({ name, cameraType = 'CCTV', location, status = 'Operational' }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Admin authentication required.' }
    const id = genId('CAM')
    await setDoc(doc(db, 'cameraInstallations', id), {
      id,
      name: String(name || '').trim(),
      cameraType,
      location: String(location || '').trim(),
      status,
      createdByUid: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },
}
