import {
  collection,
  deleteDoc,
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
import {
  detectDuplicateCommunityIssue,
  toggleCommunityUpvote,
} from './citizenMobilityEngine.js'

function genId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`
}

export const citizenMobilityService = {
  // 1. Digital Vehicle Wallet (owner-scoped)
  async getWalletDocs(ownerId) {
    const db = getFirebaseDb()
    if (!db || !ownerId) return []
    const snap = await getDocs(
      query(
        collection(db, 'vehicleWalletDocs'),
        where('ownerId', '==', ownerId),
        limit(50)
      )
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async saveWalletDoc({ registrationNumber, docType, documentRefNumber, validUntil }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authentication required.' }
    const id = genId('WAL')
    await setDoc(doc(db, 'vehicleWalletDocs', id), {
      id,
      ownerId: currentUser.uid,
      registrationNumber: String(registrationNumber || '').trim().toUpperCase(),
      docType,
      documentRefNumber: String(documentRefNumber || '').trim(),
      validUntil: validUntil || null,
      verificationStatus: 'Pending Verification',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  async deleteWalletDoc(docId) {
    const db = getFirebaseDb()
    if (!db || !docId) return
    await deleteDoc(doc(db, 'vehicleWalletDocs', docId))
  },

  // 2. Roadside Assistance
  async getAssistanceRequests(uid, isStaff = false) {
    const db = getFirebaseDb()
    if (!db || !uid) return []
    const q = isStaff
      ? query(collection(db, 'roadsideAssistanceRequests'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'roadsideAssistanceRequests'), where('requesterUid', '==', uid), limit(30))
    const snap = await getDocs(q).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async createAssistanceRequest({ issueType, registrationNumber, location, contactPhone, shareLocation }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authentication required.' }
    const id = genId('RSA')
    await setDoc(doc(db, 'roadsideAssistanceRequests', id), {
      id,
      requesterUid: currentUser.uid,
      issueType,
      registrationNumber: String(registrationNumber || '').trim().toUpperCase(),
      location: String(location || '').trim(),
      contactPhone: String(contactPhone || '').trim(),
      locationConsentGiven: Boolean(shareLocation),
      status: 'Requested (Awaiting Verified Provider)',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  // 3. Community Road Issue Voting
  async getCommunityIssues() {
    const db = getFirebaseDb()
    if (!db) return []
    const snap = await getDocs(
      query(collection(db, 'communityRoadIssues'), orderBy('createdAt', 'desc'), limit(60))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async reportCommunityIssue({ category, location, description }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authentication required.' }
    const existing = await this.getCommunityIssues()
    const dup = detectDuplicateCommunityIssue({ category, location }, existing)
    if (dup) {
      return {
        success: false,
        duplicateOf: dup.id,
        error: `A similar active report (${dup.id}) already exists at this location. You can upvote it instead.`,
      }
    }
    const id = genId('CRI')
    await setDoc(doc(db, 'communityRoadIssues', id), {
      id,
      reporterUid: currentUser.uid,
      category,
      location: String(location || '').trim(),
      description: String(description || '').trim(),
      upvoterUids: [currentUser.uid],
      upvoteCount: 1,
      status: 'Reported',
      authorityResponse: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  async toggleIssueUpvote(issue, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false, error: 'Authentication required.' }
    const next = toggleCommunityUpvote(issue, currentUser.uid)
    if (!next.allowed) return { success: false, error: next.error }
    await updateDoc(doc(db, 'communityRoadIssues', issue.id), {
      upvoterUids: next.upvoterUids,
      upvoteCount: next.upvoteCount,
      updatedAt: serverTimestamp(),
    })
    return { success: true, ...next }
  },

  async updateIssueStatus(issueId, status, authorityResponse = '') {
    const db = getFirebaseDb()
    if (!db) return
    await updateDoc(doc(db, 'communityRoadIssues', issueId), {
      status,
      authorityResponse: String(authorityResponse || '').trim(),
      updatedAt: serverTimestamp(),
    })
  },

  // 4. Eco Driving Logs
  async getEcoLogs(uid) {
    const db = getFirebaseDb()
    if (!db || !uid) return []
    const snap = await getDocs(
      query(collection(db, 'ecoDrivingLogs'), where('ownerId', '==', uid), limit(30))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async saveEcoLog(metrics, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return { success: false }
    const id = genId('ECO')
    await setDoc(doc(db, 'ecoDrivingLogs', id), {
      id,
      ownerId: currentUser.uid,
      ...metrics,
      createdAt: serverTimestamp(),
    })
    return { success: true, id }
  },

  // 5. Appointments
  async getAppointments(uid, isAdmin = false) {
    const db = getFirebaseDb()
    if (!db || !uid) return []
    const q = isAdmin
      ? query(collection(db, 'officeAppointments'), orderBy('createdAt', 'desc'), limit(60))
      : query(collection(db, 'officeAppointments'), where('citizenUid', '==', uid), limit(30))
    const snap = await getDocs(q).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async bookAppointmentServer({ officeId, serviceType, date, slot }) {
    const auth = getFirebaseAuth()
    const user = auth?.currentUser
    if (!user) throw new Error('Authentication required.')
    const token = await user.getIdToken()
    const res = await fetch('/api/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ officeId, serviceType, date, slot }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.success) {
      throw new Error(data?.error || 'Appointment booking failed.')
    }
    return data
  },

  async cancelAppointment(apptId) {
    const db = getFirebaseDb()
    if (!db || !apptId) return
    await updateDoc(doc(db, 'officeAppointments', apptId), {
      status: 'Cancelled',
      updatedAt: serverTimestamp(),
    })
  },

  // 6. City Traffic Budget & Resources (Admin)
  async getCityResources() {
    const db = getFirebaseDb()
    if (!db) return []
    const snap = await getDocs(
      query(collection(db, 'cityTrafficResources'), orderBy('createdAt', 'desc'), limit(80))
    ).catch(() => ({ docs: [] }))
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
  },

  async saveCityResource({ name, assetType, location, status, allocatedBudgetInr, maintenanceExpenseInr }) {
    const db = getFirebaseDb()
    if (!db) return { success: false }
    const id = genId('RES')
    await setDoc(doc(db, 'cityTrafficResources', id), {
      id,
      name: String(name || '').trim(),
      assetType,
      location: String(location || '').trim(),
      status,
      allocatedBudgetInr: Number(allocatedBudgetInr || 0),
      maintenanceExpenseInr: Number(maintenanceExpenseInr || 0),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    return { success: true, id }
  },
}
