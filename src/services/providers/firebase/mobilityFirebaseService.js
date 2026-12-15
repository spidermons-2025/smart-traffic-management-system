import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  getFirebaseDb,
  mapFirestoreError,
  timestampToIsoDate,
  timestampToLabel,
} from '../../../firebase/firebaseFirestore.js'
import { assertFirebaseConfigured } from '../../../firebase/firebaseApp.js'
import { getFirebaseAuth } from '../../../firebase/firebaseAuth.js'
import { SERVICE_CONFIG } from '../../serviceConfig.js'
import {
  APPEAL_STATUSES,
  EMERGENCY_STATUSES,
  EMERGENCY_VEHICLE_CATEGORIES,
  INCIDENT_CATEGORIES,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUSES,
  JUNCTION_OPERATIONAL_STATUSES,
  JUNCTION_SIGNAL_STATES,
} from '../../../constants/mobilityConstants.js'

const COLS = SERVICE_CONFIG.COLLECTION_NAMES
const LIMITS = SERVICE_CONFIG.SPARK_QUERY_LIMITS

function requireDb() {
  assertFirebaseConfigured()
  return getFirebaseDb()
}

function genId(prefix) {
  const ts = Date.now().toString(36).toUpperCase()
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `${prefix}-${ts}-${rand}`
}

async function logMobilityActivityAndNotice(
  db,
  { actorId, actorRole, actorName, action, targetId, targetType, description, notification }
) {
  const batch = writeBatch(db)
  const actId = genId('ACT')
  batch.set(doc(db, COLS.ACTIVITIES, actId), {
    activityId: actId,
    actorId: actorId || '',
    actorRole: actorRole || '',
    actorName: actorName || '',
    action,
    targetId: targetId || '',
    targetType: targetType || '',
    description,
    createdAt: serverTimestamp(),
  })

  if (notification && notification.userId) {
    const ntfId = genId('NTF')
    batch.set(doc(db, COLS.NOTIFICATIONS, ntfId), {
      notificationId: ntfId,
      userId: notification.userId,
      title: notification.title,
      message: notification.message,
      type: notification.type || 'info',
      read: false,
      createdAt: serverTimestamp(),
    })
  }
  await batch.commit()
}

function mapJunctionDoc(snap) {
  const d = snap.data()
  return {
    id: d.junctionId || snap.id,
    junctionId: d.junctionId || snap.id,
    name: d.name || '',
    corridor: d.corridor || '',
    latitude: Number(d.latitude ?? 22.5726),
    longitude: Number(d.longitude ?? 88.3639),
    signalModes: Array.isArray(d.signalModes) ? d.signalModes : ['Fixed', 'Adaptive'],
    currentSignalState: d.currentSignalState || 'Adaptive',
    operationalStatus: d.operationalStatus || 'Active',
    trafficDensity: d.trafficDensity || 'Moderate',
    densityMode: d.densityMode || 'Simulated',
    updatedAt: timestampToLabel(d.updatedAt) || timestampToIsoDate(d.createdAt) || '',
    createdAt: timestampToLabel(d.createdAt) || '',
  }
}

function mapIncidentDoc(snap) {
  const d = snap.data()
  return {
    id: d.incidentId || snap.id,
    incidentId: d.incidentId || snap.id,
    reporterId: d.reporterId || '',
    reporterRole: d.reporterRole || 'citizen',
    reporterName: d.reporterName || 'Reporter',
    category: d.category || 'Other',
    severity: d.severity || 'Medium',
    location: d.location || '',
    latitude: d.latitude != null ? Number(d.latitude) : null,
    longitude: d.longitude != null ? Number(d.longitude) : null,
    description: d.description || '',
    evidenceHash: d.evidenceHash || '',
    evidenceFileName: d.evidenceFileName || '',
    status: d.status || 'Submitted',
    assignedOfficerId: d.assignedOfficerId || null,
    assignedOfficerName: d.assignedOfficerName || '',
    resolutionNotes: d.resolutionNotes || '',
    isPublicAdvisory: Boolean(d.isPublicAdvisory),
    createdAt: timestampToLabel(d.createdAt) || '',
    createdIsoDate: timestampToIsoDate(d.createdAt) || '',
    createdAtMs: typeof d.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : null,
    updatedAt: timestampToLabel(d.updatedAt) || '',
    updatedAtMs: typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : null,
  }
}

function mapEmergencyDoc(snap) {
  const d = snap.data()
  return {
    id: d.emergencyId || snap.id,
    emergencyId: d.emergencyId || snap.id,
    vehicleCategory: d.vehicleCategory || 'Ambulance',
    originName: d.originName || '',
    originLat: Number(d.originLat ?? 22.5726),
    originLng: Number(d.originLng ?? 88.3639),
    destinationName: d.destinationName || '',
    destinationLat: Number(d.destinationLat ?? 22.5612),
    destinationLng: Number(d.destinationLng ?? 88.3976),
    junctionIds: Array.isArray(d.junctionIds) ? d.junctionIds : [],
    junctionNames: Array.isArray(d.junctionNames) ? d.junctionNames : [],
    routeCoordinates: Array.isArray(d.routeCoordinates)
      ? d.routeCoordinates
          .map((pt) =>
            Array.isArray(pt)
              ? [Number(pt[0]), Number(pt[1])]
              : pt && pt.lat != null && pt.lng != null
                ? [Number(pt.lat), Number(pt.lng)]
                : null
          )
          .filter(Boolean)
      : [],
    distanceKm: Number(d.distanceKm ?? 0),
    estimatedMinutes: Number(d.estimatedMinutes ?? 0),
    routingSource: d.routingSource || 'Simulated Corridor Path',
    status: d.status || 'Active',
    createdBy: d.createdBy || '',
    createdByName: d.createdByName || '',
    prioritySimulationOnly: true,
    createdAt: timestampToLabel(d.createdAt) || '',
    createdAtMs: typeof d.createdAt?.toMillis === 'function' ? d.createdAt.toMillis() : null,
    updatedAt: timestampToLabel(d.updatedAt) || '',
    updatedAtMs: typeof d.updatedAt?.toMillis === 'function' ? d.updatedAt.toMillis() : null,
  }
}

function mapEvidenceDoc(snap) {
  const d = snap.data()
  return {
    id: d.evidenceId || snap.id,
    evidenceId: d.evidenceId || snap.id,
    relatedType: d.relatedType || 'Violation',
    relatedId: d.relatedId || '',
    fileName: d.fileName || '',
    fileType: d.fileType || '',
    fileSize: Number(d.fileSize ?? 0),
    sha256Hash: d.sha256Hash || '',
    capturedLat: d.capturedLat != null ? Number(d.capturedLat) : null,
    capturedLng: d.capturedLng != null ? Number(d.capturedLng) : null,
    uploadedBy: d.uploadedBy || '',
    uploadedByRole: d.uploadedByRole || 'office',
    uploadedByName: d.uploadedByName || '',
    verificationStatus: d.verificationStatus || 'Recorded (Hash Only)',
    storageNote:
      d.storageNote ||
      'Spark mode: SHA-256 checksum & metadata stored in Firestore; binary image stays local (not proof of pre-upload authenticity).',
    accessCount: Number(d.accessCount ?? 0),
    lastAccessedAt: timestampToLabel(d.lastAccessedAt) || '',
    createdAt: timestampToLabel(d.createdAt) || '',
  }
}

function mapAppealDoc(snap) {
  const d = snap.data()
  return {
    id: d.appealId || snap.id,
    appealId: d.appealId || snap.id,
    challanId: d.challanId || '',
    challanNumber: d.challanNumber || '',
    violationId: d.violationId || '',
    ownerId: d.ownerId || '',
    ownerName: d.ownerName || '',
    registrationNumber: d.registrationNumber || '',
    reason: d.reason || '',
    evidenceReference: d.evidenceReference || '',
    evidenceHash: d.evidenceHash || '',
    status: d.status || 'Submitted',
    adminDecisionNotes: d.adminDecisionNotes || '',
    reviewedBy: d.reviewedBy || null,
    reviewedAt: timestampToLabel(d.reviewedAt) || '',
    createdAt: timestampToLabel(d.createdAt) || '',
    updatedAt: timestampToLabel(d.updatedAt) || '',
  }
}

export const mobilityFirebaseService = {
  // ---------------- JUNCTIONS (STAGE 2) ----------------
  async getJunctions() {
    try {
      const db = requireDb()
      const snap = await getDocs(
        query(collection(db, COLS.JUNCTIONS), limit(LIMITS.DEFAULT_LIST_LIMIT))
      )
      return snap.docs.map(mapJunctionDoc)
    } catch {
      return []
    }
  },

  async createJunction(payload, adminUser) {
    if (adminUser?.roleKey !== 'admin') {
      return { success: false, error: 'Unauthorized: Administrator role required to create junctions.' }
    }
    const name = String(payload.name || '').trim()
    const corridor = String(payload.corridor || '').trim()
    const lat = Number(payload.latitude)
    const lng = Number(payload.longitude)
    if (name.length < 3) {
      return { success: false, error: 'Junction name must be at least 3 characters.' }
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return { success: false, error: 'Valid geographic latitude (-90..90) and longitude (-180..180) are required.' }
    }

    try {
      const db = requireDb()
      const junctionId = String(payload.junctionId || genId('JNC'))
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
      const docData = {
        junctionId,
        name,
        corridor: corridor || 'Urban Corridor',
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        signalModes:
          Array.isArray(payload.signalModes) && payload.signalModes.length > 0
            ? payload.signalModes
            : ['Fixed', 'Adaptive', 'Emergency Priority'],
        currentSignalState: JUNCTION_SIGNAL_STATES.includes(payload.currentSignalState)
          ? payload.currentSignalState
          : 'Adaptive',
        operationalStatus: JUNCTION_OPERATIONAL_STATUSES.includes(payload.operationalStatus)
          ? payload.operationalStatus
          : 'Active',
        trafficDensity: payload.trafficDensity || 'Moderate',
        densityMode: 'Simulated',
        createdBy: adminUser.uid || adminUser.id,
        updatedBy: adminUser.uid || adminUser.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
      await setDoc(doc(db, COLS.JUNCTIONS, junctionId), docData)
      await logMobilityActivityAndNotice(db, {
        actorId: adminUser.uid || adminUser.id,
        actorRole: 'admin',
        actorName: adminUser.fullName || 'Administrator',
        action: 'Junction Created',
        targetId: junctionId,
        targetType: 'Junction Management',
        description: `Created junction ${name} (${junctionId}) at ${docData.latitude}, ${docData.longitude}.`,
      })
      return { success: true, data: docData, message: `Junction ${name} (${junctionId}) saved.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async updateJunction(junctionId, updates, adminUser) {
    if (adminUser?.roleKey !== 'admin') {
      return { success: false, error: 'Unauthorized: Administrator role required to modify junctions.' }
    }
    try {
      const db = requireDb()
      const ref = doc(db, COLS.JUNCTIONS, junctionId)
      const snap = await getDoc(ref)
      if (!snap.exists()) {
        return { success: false, error: 'Junction record not found.' }
      }
      const patch = {
        updatedBy: adminUser.uid || adminUser.id,
        updatedAt: serverTimestamp(),
      }
      if (updates.name !== undefined) patch.name = String(updates.name).trim()
      if (updates.corridor !== undefined) patch.corridor = String(updates.corridor).trim()
      if (updates.latitude !== undefined && Number.isFinite(Number(updates.latitude))) {
        patch.latitude = Number(Number(updates.latitude).toFixed(6))
      }
      if (updates.longitude !== undefined && Number.isFinite(Number(updates.longitude))) {
        patch.longitude = Number(Number(updates.longitude).toFixed(6))
      }
      if (JUNCTION_SIGNAL_STATES.includes(updates.currentSignalState)) {
        patch.currentSignalState = updates.currentSignalState
      }
      if (JUNCTION_OPERATIONAL_STATUSES.includes(updates.operationalStatus)) {
        patch.operationalStatus = updates.operationalStatus
      }
      if (updates.trafficDensity) patch.trafficDensity = updates.trafficDensity
      if (Array.isArray(updates.signalModes) && updates.signalModes.length > 0) {
        patch.signalModes = updates.signalModes
      }

      await updateDoc(ref, patch)
      await logMobilityActivityAndNotice(db, {
        actorId: adminUser.uid || adminUser.id,
        actorRole: 'admin',
        actorName: adminUser.fullName || 'Administrator',
        action: 'Junction Updated',
        targetId: junctionId,
        targetType: 'Junction Management',
        description: `Updated junction ${junctionId} (${patch.operationalStatus || snap.data().operationalStatus}).`,
      })
      return { success: true, message: `Junction ${junctionId} updated.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  // ---------------- INCIDENTS (STAGE 2) ----------------
  async getIncidents(viewerUser, filters = {}) {
    try {
      const db = requireDb()
      const roleKey = viewerUser?.roleKey
      const uid = viewerUser?.uid || viewerUser?.id
      let q
      if (roleKey === 'admin') {
        q = query(
          collection(db, COLS.INCIDENTS),
          orderBy('createdAt', 'desc'),
          limit(LIMITS.DEFAULT_LIST_LIMIT)
        )
      } else if (roleKey === 'office') {
        // Officers read incidents assigned to them, reported by them, or submitted for triage
        const [assignedSnap, mineSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, COLS.INCIDENTS),
              where('assignedOfficerId', '==', uid),
              limit(LIMITS.DEFAULT_LIST_LIMIT)
            )
          ),
          getDocs(
            query(
              collection(db, COLS.INCIDENTS),
              where('reporterId', '==', uid),
              limit(LIMITS.DEFAULT_LIST_LIMIT)
            )
          ),
        ])
        const merged = new Map()
        for (const s of [...assignedSnap.docs, ...mineSnap.docs]) {
          merged.set(s.id, mapIncidentDoc(s))
        }
        return filterIncidentsList(Array.from(merged.values()), filters)
      } else {
        q = query(
          collection(db, COLS.INCIDENTS),
          where('reporterId', '==', uid),
          limit(LIMITS.DEFAULT_LIST_LIMIT)
        )
      }

      const snap = await getDocs(q)
      return filterIncidentsList(snap.docs.map(mapIncidentDoc), filters)
    } catch (error) {
      throw new Error(mapFirestoreError(error, 'Failed to load incident reports.'))
    }
  },

  async reportIncident(payload, actingUser) {
    if (!actingUser?.uid && !actingUser?.id) {
      return { success: false, error: 'Authentication required to submit an incident.' }
    }
    const category = INCIDENT_CATEGORIES.includes(payload.category)
      ? payload.category
      : 'Other'
    const severity = INCIDENT_SEVERITIES.includes(payload.severity)
      ? payload.severity
      : 'Medium'
    const location = String(payload.location || '').trim()
    const description = String(payload.description || '').trim()

    if (location.length < 3) {
      return { success: false, error: 'Please specify a valid road or intersection location.' }
    }
    if (description.length < 10) {
      return { success: false, error: 'Incident description must be at least 10 characters.' }
    }

    try {
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const incidentId = genId('INC')
      const lat =
        payload.latitude !== '' && payload.latitude != null && Number.isFinite(Number(payload.latitude))
          ? Number(Number(payload.latitude).toFixed(6))
          : null
      const lng =
        payload.longitude !== '' && payload.longitude != null && Number.isFinite(Number(payload.longitude))
          ? Number(Number(payload.longitude).toFixed(6))
          : null

      const docData = {
        incidentId,
        reporterId: uid,
        reporterRole: actingUser.roleKey || 'citizen',
        reporterName: actingUser.fullName || 'Platform User',
        category,
        severity,
        location,
        latitude: lat,
        longitude: lng,
        description,
        evidenceHash: String(payload.evidenceHash || ''),
        evidenceFileName: String(payload.evidenceFileName || ''),
        status: 'Submitted',
        assignedOfficerId: null,
        assignedOfficerName: '',
        resolutionNotes: '',
        isPublicAdvisory: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
      await setDoc(doc(db, COLS.INCIDENTS, incidentId), docData)

      await logMobilityActivityAndNotice(db, {
        actorId: uid,
        actorRole: actingUser.roleKey || 'citizen',
        actorName: actingUser.fullName || 'Platform User',
        action: 'Incident Reported',
        targetId: incidentId,
        targetType: 'Incident Management',
        description: `${category} (${severity}) reported at ${location} [${incidentId}].`,
        notification: {
          userId: uid,
          title: `Incident Logged: ${incidentId}`,
          message: `Your ${category} report at ${location} has been submitted for administrative triage.`,
          type: 'info',
        },
      })

      return {
        success: true,
        data: docData,
        message: `Incident ${incidentId} submitted cleanly.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async assignIncident(incidentId, officerObj, adminUser, options = {}) {
    if (adminUser?.roleKey !== 'admin') {
      return { success: false, error: 'Unauthorized: Administrator access required to assign incidents.' }
    }
    if (!officerObj?.id) {
      return { success: false, error: 'Please select a valid Traffic Officer.' }
    }
    try {
      const db = requireDb()
      const ref = doc(db, COLS.INCIDENTS, incidentId)
      const snap = await getDoc(ref)
      if (!snap.exists()) return { success: false, error: 'Incident record not found.' }
      const d = snap.data()

      if (d.reporterId && d.reporterId === officerObj.id) {
        return {
          success: false,
          error: 'Conflict of interest: an officer cannot be assigned to an incident they reported.',
        }
      }

      const isReassign = Boolean(d.assignedOfficerId && d.assignedOfficerId !== officerObj.id)
      const overrideReason = String(options.overrideReason || '').trim()

      await updateDoc(ref, {
        assignedOfficerId: officerObj.id,
        assignedOfficerName: officerObj.fullName || officerObj.name || 'Traffic Officer',
        status: d.status === 'Submitted' || d.status === 'Under Review' ? 'Assigned' : d.status,
        updatedAt: serverTimestamp(),
      })

      const baseDesc = `${isReassign ? 'Reassigned' : 'Assigned'} incident ${incidentId} (${d.category}) to ${officerObj.fullName || officerObj.name}.`
      const fullDesc = overrideReason
        ? `${baseDesc} Override rationale: ${overrideReason}`.slice(0, 490)
        : baseDesc

      await logMobilityActivityAndNotice(db, {
        actorId: adminUser.uid || adminUser.id,
        actorRole: 'admin',
        actorName: adminUser.fullName || 'Administrator',
        action: isReassign ? 'Incident Reassigned' : 'Incident Assigned',
        targetId: incidentId,
        targetType: 'Incident Management',
        description: fullDesc,
        notification: {
          userId: officerObj.id,
          title: `Incident ${isReassign ? 'Reassigned' : 'Assigned'}: ${incidentId}`,
          message: `You have been assigned ${d.severity} incident ${incidentId} (${d.category}) at ${d.location}.`,
          type: 'warning',
        },
      })
      return {
        success: true,
        message: `Incident ${incidentId} ${isReassign ? 'reassigned' : 'assigned'} to ${officerObj.fullName || officerObj.name}.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async updateIncidentStatus(incidentId, { status, resolutionNotes = '', isPublicAdvisory }, actingUser) {
    const isAdmin = actingUser?.roleKey === 'admin'
    const isOffice = actingUser?.roleKey === 'office'
    if (!isAdmin && !isOffice) {
      return { success: false, error: 'Unauthorized: only Administrators and assigned Officers can update incidents.' }
    }
    if (!INCIDENT_STATUSES.includes(status)) {
      return { success: false, error: 'Invalid incident status.' }
    }
    try {
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const ref = doc(db, COLS.INCIDENTS, incidentId)
      const snap = await getDoc(ref)
      if (!snap.exists()) return { success: false, error: 'Incident record not found.' }
      const existing = snap.data()
      if (isOffice && existing.assignedOfficerId !== uid) {
        return { success: false, error: 'Unauthorized: you may only update incidents assigned to you.' }
      }

      const patch = {
        status,
        resolutionNotes: String(resolutionNotes || existing.resolutionNotes || '').trim(),
        updatedAt: serverTimestamp(),
      }
      if (isAdmin && typeof isPublicAdvisory === 'boolean') {
        patch.isPublicAdvisory = isPublicAdvisory
      }

      await updateDoc(ref, patch)

      // Sync anonymized public notice if Admin marks/unmarks public advisory
      if (isAdmin && typeof isPublicAdvisory === 'boolean') {
        const noticeRef = doc(db, COLS.PUBLIC_NOTICES, `PUB-${incidentId}`)
        if (isPublicAdvisory && status !== 'Rejected') {
          const isPublishable = ['In Progress', 'Active', 'Approved', 'PUBLISHED'].includes(status)
          const lifecycleStatus =
            status === 'Resolved'
              ? 'ARCHIVED'
              : status === 'Under Review' || status === 'Submitted' || status === 'Pending'
                ? 'UNDER_REVIEW'
                : isPublishable
                  ? 'PUBLISHED'
                  : 'DRAFT'
          const noticePayload = {
            noticeId: `PUB-${incidentId}`,
            sourceIncidentId: incidentId,
            category: existing.category,
            severity: existing.severity,
            location: existing.location,
            latitude: existing.latitude ?? null,
            longitude: existing.longitude ?? null,
            advisoryStatus: lifecycleStatus,
            summary: `${existing.category} reported around ${existing.location} (Status: ${lifecycleStatus}).`,
            active: lifecycleStatus === 'PUBLISHED',
            updatedAt: serverTimestamp(),
          }
          if (lifecycleStatus === 'PUBLISHED') {
            noticePayload.publishedAt = serverTimestamp()
            await setDoc(noticeRef, noticePayload)
          } else {
            // Preserve any existing publishedAt when archiving; omit publishedAt for DRAFT/UNDER_REVIEW
            await setDoc(noticeRef, noticePayload, { merge: true })
          }
        } else {
          await setDoc(
            noticeRef,
            {
              noticeId: `PUB-${incidentId}`,
              sourceIncidentId: incidentId,
              category: existing.category,
              severity: existing.severity,
              location: existing.location,
              advisoryStatus: 'ARCHIVED',
              summary: `Advisory archived.`,
              active: false,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          )
        }
      }

      await logMobilityActivityAndNotice(db, {
        actorId: uid,
        actorRole: actingUser.roleKey,
        actorName: actingUser.fullName || 'Operator',
        action: `Incident ${status}`,
        targetId: incidentId,
        targetType: 'Incident Management',
        description: `Updated incident ${incidentId} status to ${status}.`,
        notification: existing.reporterId
          ? {
              userId: existing.reporterId,
              title: `Incident Update: ${incidentId}`,
              message: `Your incident at ${existing.location} is now ${status}.`,
              type: status === 'Resolved' ? 'success' : status === 'Rejected' ? 'warning' : 'info',
            }
          : null,
      })

      return { success: true, message: `Incident ${incidentId} updated to ${status}.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  // ---------------- EMERGENCY CORRIDORS (STAGE 3) ----------------
  async getEmergencyOperations() {
    try {
      const db = requireDb()
      const snap = await getDocs(
        query(
          collection(db, COLS.EMERGENCIES),
          orderBy('createdAt', 'desc'),
          limit(LIMITS.DEFAULT_LIST_LIMIT)
        )
      )
      return snap.docs.map(mapEmergencyDoc)
    } catch {
      return []
    }
  },

  async createEmergencyOperation(payload, actingUser) {
    if (!['admin', 'office'].includes(actingUser?.roleKey)) {
      return {
        success: false,
        error: 'Unauthorized: Citizens cannot operate traffic signals or launch emergency corridors.',
      }
    }
    const vehicleCategory = EMERGENCY_VEHICLE_CATEGORIES.includes(payload.vehicleCategory)
      ? payload.vehicleCategory
      : 'Ambulance'
    const originName = String(payload.originName || '').trim()
    const destinationName = String(payload.destinationName || '').trim()
    if (originName.length < 2 || destinationName.length < 2) {
      return { success: false, error: 'Origin and destination labels are required.' }
    }

    try {
      const db = requireDb()
      const emergencyId = genId('EMG')
      const docData = {
        emergencyId,
        vehicleCategory,
        originName,
        originLat: Number(payload.originLat ?? 22.5726),
        originLng: Number(payload.originLng ?? 88.3639),
        destinationName,
        destinationLat: Number(payload.destinationLat ?? 22.5488),
        destinationLng: Number(payload.destinationLng ?? 88.3992),
        junctionIds: Array.isArray(payload.junctionIds) ? payload.junctionIds : [],
        junctionNames: Array.isArray(payload.junctionNames) ? payload.junctionNames : [],
        routeCoordinates: Array.isArray(payload.routeCoordinates)
          ? payload.routeCoordinates
              .slice(0, 120)
              .map((pt) =>
                Array.isArray(pt)
                  ? { lat: Number(pt[0]), lng: Number(pt[1]) }
                  : pt && pt.lat != null && pt.lng != null
                    ? { lat: Number(pt.lat), lng: Number(pt.lng) }
                    : null
              )
              .filter(Boolean)
          : [],
        distanceKm: Number(payload.distanceKm ?? 0),
        estimatedMinutes: Number(payload.estimatedMinutes ?? 0),
        routingSource: String(payload.routingSource || 'OSRM / Simulated Corridor'),
        status: 'Active',
        createdBy: actingUser.uid || actingUser.id,
        createdByName: actingUser.fullName || 'Operator',
        prioritySimulationOnly: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
      await setDoc(doc(db, COLS.EMERGENCIES, emergencyId), docData)

      await logMobilityActivityAndNotice(db, {
        actorId: actingUser.uid || actingUser.id,
        actorRole: actingUser.roleKey,
        actorName: actingUser.fullName || 'Operator',
        action: 'Emergency Corridor Created',
        targetId: emergencyId,
        targetType: 'Emergency Operations',
        description: `Launched ${vehicleCategory} priority corridor (${originName} -> ${destinationName}) [Simulation].`,
      })

      return {
        success: true,
        data: docData,
        message: `Emergency corridor ${emergencyId} active (Simulated signal priority).`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async updateEmergencyStatus(emergencyId, status, actingUser) {
    if (!['admin', 'office'].includes(actingUser?.roleKey)) {
      return { success: false, error: 'Unauthorized: Operator role required.' }
    }
    if (!EMERGENCY_STATUSES.includes(status)) {
      return { success: false, error: 'Invalid emergency operation status.' }
    }
    try {
      const db = requireDb()
      await updateDoc(doc(db, COLS.EMERGENCIES, emergencyId), {
        status,
        updatedAt: serverTimestamp(),
      })
      await logMobilityActivityAndNotice(db, {
        actorId: actingUser.uid || actingUser.id,
        actorRole: actingUser.roleKey,
        actorName: actingUser.fullName || 'Operator',
        action: `Emergency Corridor ${status}`,
        targetId: emergencyId,
        targetType: 'Emergency Operations',
        description: `Marked emergency corridor ${emergencyId} as ${status}.`,
      })
      return { success: true, message: `Emergency operation ${emergencyId} marked ${status}.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  // ---------------- DIGITAL EVIDENCE VAULT (STAGE 4) ----------------
  async getEvidenceVaultRecords(actingUser) {
    if (!['admin', 'office'].includes(actingUser?.roleKey)) {
      return []
    }
    try {
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const q =
        actingUser.roleKey === 'admin'
          ? query(
              collection(db, COLS.EVIDENCE_VAULT),
              orderBy('createdAt', 'desc'),
              limit(LIMITS.DEFAULT_LIST_LIMIT)
            )
          : query(
              collection(db, COLS.EVIDENCE_VAULT),
              where('uploadedBy', '==', uid),
              limit(LIMITS.DEFAULT_LIST_LIMIT)
            )
      const snap = await getDocs(q)
      return snap.docs.map(mapEvidenceDoc)
    } catch {
      return []
    }
  },

  async recordEvidenceMetadata(payload, actingUser) {
    if (!['admin', 'office'].includes(actingUser?.roleKey)) {
      return { success: false, error: 'Unauthorized: only Officers and Administrators may log evidence vault records.' }
    }
    if (!payload.relatedId || !payload.fileName || !payload.sha256Hash) {
      return { success: false, error: 'Related case ID, file name, and SHA-256 hash are required.' }
    }
    try {
      const db = requireDb()
      const uid = actingUser.uid || actingUser.id
      const evidenceId = genId('EVD')
      const docData = {
        evidenceId,
        relatedType: payload.relatedType || 'Violation',
        relatedId: String(payload.relatedId).trim(),
        fileName: String(payload.fileName).trim(),
        fileType: String(payload.fileType || 'image/jpeg'),
        fileSize: Number(payload.fileSize || 0),
        sha256Hash: String(payload.sha256Hash).trim(),
        capturedLat:
          payload.capturedLat != null && Number.isFinite(Number(payload.capturedLat))
            ? Number(payload.capturedLat)
            : null,
        capturedLng:
          payload.capturedLng != null && Number.isFinite(Number(payload.capturedLng))
            ? Number(payload.capturedLng)
            : null,
        uploadedBy: uid,
        uploadedByRole: actingUser.roleKey,
        uploadedByName: actingUser.fullName || 'Officer',
        verificationStatus: 'Recorded (SHA-256 Metadata Only)',
        storageNote:
          'Firebase Spark Storage disabled: SHA-256 integrity hash & metadata logged cleanly; raw file stays on operator device.',
        accessCount: 0,
        lastAccessedAt: null,
        createdAt: serverTimestamp(),
      }
      await setDoc(doc(db, COLS.EVIDENCE_VAULT, evidenceId), docData)
      await logMobilityActivityAndNotice(db, {
        actorId: uid,
        actorRole: actingUser.roleKey,
        actorName: actingUser.fullName || 'Officer',
        action: 'Evidence Hash Recorded',
        targetId: evidenceId,
        targetType: 'Digital Evidence Vault',
        description: `Recorded SHA-256 checksum for ${docData.fileName} (${docData.relatedType} ${docData.relatedId}).`,
      })
      return {
        success: true,
        data: docData,
        message: `Evidence vault entry ${evidenceId} recorded cleanly.`,
      }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async logEvidenceAccess(evidenceId, actingUser) {
    if (!['admin', 'office'].includes(actingUser?.roleKey)) {
      return { success: false, error: 'Unauthorized evidence access.' }
    }
    try {
      const db = requireDb()
      const ref = doc(db, COLS.EVIDENCE_VAULT, evidenceId)
      const snap = await getDoc(ref)
      if (!snap.exists()) return { success: false, error: 'Evidence record not found.' }
      const currentCount = Number(snap.data().accessCount || 0)
      await updateDoc(ref, {
        accessCount: currentCount + 1,
        lastAccessedAt: serverTimestamp(),
      })
      await logMobilityActivityAndNotice(db, {
        actorId: actingUser.uid || actingUser.id,
        actorRole: actingUser.roleKey,
        actorName: actingUser.fullName || 'Operator',
        action: 'Evidence Metadata Inspected',
        targetId: evidenceId,
        targetType: 'Digital Evidence Vault',
        description: `Inspected evidence record ${evidenceId} (${snap.data().fileName}).`,
      })
      return { success: true }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  // ---------------- CHALLAN APPEALS / DISPUTES (STAGE 4) ----------------
  async getAppeals(viewerUser) {
    try {
      const db = requireDb()
      const uid = viewerUser?.uid || viewerUser?.id
      const q =
        viewerUser?.roleKey === 'admin'
          ? query(
              collection(db, COLS.APPEALS),
              orderBy('createdAt', 'desc'),
              limit(LIMITS.DEFAULT_LIST_LIMIT)
            )
          : query(
              collection(db, COLS.APPEALS),
              where('ownerId', '==', uid),
              limit(LIMITS.DEFAULT_LIST_LIMIT)
            )
      const snap = await getDocs(q)
      return snap.docs.map(mapAppealDoc)
    } catch {
      return []
    }
  },

  async submitChallanAppeal(payload, citizenUser) {
    if (citizenUser?.roleKey !== 'citizen') {
      return { success: false, error: 'Only registered Citizens may submit a challan appeal.' }
    }
    const reason = String(payload.reason || '').trim()
    if (reason.length < 15) {
      return { success: false, error: 'Please explain your appeal reason in at least 15 characters.' }
    }
    try {
      const db = requireDb()
      const uid = citizenUser.uid || citizenUser.id
      const cSnap = await getDoc(doc(db, COLS.CHALLANS, payload.challanId))
      if (!cSnap.exists()) {
        return { success: false, error: 'Referenced E-Challan record not found.' }
      }
      const ch = cSnap.data()
      if (ch.ownerId !== uid) {
        return { success: false, error: 'Unauthorized: you may only appeal E-Challans linked to your vehicles.' }
      }
      if (ch.status === 'Cancelled') {
        return { success: false, error: 'Cancelled E-Challans do not require an appeal.' }
      }

      const appealId = genId('APL')
      const docData = {
        appealId,
        challanId: ch.challanId,
        challanNumber: ch.challanNumber,
        violationId: ch.violationId,
        ownerId: uid,
        ownerName: citizenUser.fullName || 'Citizen Owner',
        registrationNumber: ch.registrationNumber,
        reason,
        evidenceReference: String(payload.evidenceReference || '').trim(),
        evidenceHash: String(payload.evidenceHash || '').trim(),
        status: 'Submitted',
        adminDecisionNotes: '',
        reviewedBy: null,
        reviewedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
      await setDoc(doc(db, COLS.APPEALS, appealId), docData)

      await logMobilityActivityAndNotice(db, {
        actorId: uid,
        actorRole: 'citizen',
        actorName: citizenUser.fullName || 'Citizen',
        action: 'Challan Appeal Submitted',
        targetId: appealId,
        targetType: 'E-Challan Appeals',
        description: `Citizen appealed challan ${ch.challanNumber} (${appealId}).`,
        notification: {
          userId: uid,
          title: `Appeal Submitted: ${appealId}`,
          message: `Your dispute for E-Challan ${ch.challanNumber} has been logged for administrative review.`,
          type: 'info',
        },
      })

      return { success: true, data: docData, message: `Appeal ${appealId} submitted for ${ch.challanNumber}.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  async resolveChallanAppeal(appealId, { decision, adminDecisionNotes }, adminUser) {
    if (adminUser?.roleKey !== 'admin') {
      return { success: false, error: 'Unauthorized: only Administrators can resolve challan appeals.' }
    }
    if (!APPEAL_STATUSES.includes(decision) || !['Approved - Waived', 'Rejected', 'Under Review'].includes(decision)) {
      return { success: false, error: 'Invalid appeal resolution decision.' }
    }
    const cleanNotes = String(adminDecisionNotes || '').trim()
    if (cleanNotes.length < 5) {
      return { success: false, error: 'Administrative decision rationale (at least 5 characters) is required.' }
    }

    try {
      const db = requireDb()
      const adminUid = adminUser.uid || adminUser.id
      const appealRef = doc(db, COLS.APPEALS, appealId)

      const resolved = await runTransaction(db, async (tx) => {
        const aSnap = await tx.get(appealRef)
        if (!aSnap.exists()) throw new Error('Appeal record not found.')
        const aData = aSnap.data()
        if (['Approved - Waived', 'Rejected'].includes(aData.status)) {
          throw new Error(`Appeal ${appealId} is already finalized (${aData.status}).`)
        }

        const cRef = doc(db, COLS.CHALLANS, aData.challanId)
        const cSnap = await tx.get(cRef)
        if (!cSnap.exists()) throw new Error('Linked E-Challan not found.')
        const ch = cSnap.data()

        if (decision === 'Approved - Waived') {
          if (ch.status !== 'Pending Payment') {
            throw new Error(
              `Cannot waive challan ${ch.challanNumber} because current status is ${ch.status}.`
            )
          }
          tx.update(cRef, {
            status: 'Cancelled',
            cancellationReason: `Appeal ${appealId} approved: ${cleanNotes}`,
            cancelledBy: adminUid,
            cancelledAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        }

        tx.update(appealRef, {
          status: decision,
          adminDecisionNotes: cleanNotes,
          reviewedBy: adminUid,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })

        return { ...aData, challanNumber: ch.challanNumber }
      })

      await logMobilityActivityAndNotice(db, {
        actorId: adminUid,
        actorRole: 'admin',
        actorName: adminUser.fullName || 'Administrator',
        action: `Appeal ${decision}`,
        targetId: appealId,
        targetType: 'E-Challan Appeals',
        description: `Resolved appeal ${appealId} for ${resolved.challanNumber} as ${decision}.`,
        notification: {
          userId: resolved.ownerId,
          title: `Appeal Update: ${resolved.challanNumber}`,
          message:
            decision === 'Approved - Waived'
              ? `Your appeal ${appealId} was approved and E-Challan ${resolved.challanNumber} was waived/cancelled.`
              : `Your appeal ${appealId} status is now ${decision}: ${cleanNotes}`,
          type: decision === 'Approved - Waived' ? 'success' : 'info',
        },
      })

      return { success: true, message: `Appeal ${appealId} marked ${decision}.` }
    } catch (error) {
      return { success: false, error: mapFirestoreError(error) }
    }
  },

  // ---------------- PUBLIC TRANSPARENCY & AUDIT LOGS (STAGE 5) ----------------
  async getPublicTransparencyData() {
    try {
      const db = requireDb()
      const hasSignedInUser = Boolean(getFirebaseAuth()?.currentUser)
      const [noticesSnap, typesSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, COLS.PUBLIC_NOTICES),
            where('advisoryStatus', 'in', ['PUBLISHED', 'Active']),
            where('active', '==', true),
            limit(50)
          )
        ).catch(() => ({
          docs: [],
        })),
        hasSignedInUser
          ? getDocs(query(collection(db, COLS.VIOLATION_TYPES), limit(50))).catch(() => ({
              docs: [],
            }))
          : Promise.resolve({ docs: [] }),
      ])
      const notices = noticesSnap.docs
        .map((s) => {
          const d = s.data()
          return {
            id: d.noticeId || s.id,
            category: d.category || 'Traffic Advisory',
            severity: d.severity || 'Medium',
            location: d.location || 'City Corridor',
            advisoryStatus: d.advisoryStatus || 'PUBLISHED',
            summary: d.summary || '',
            active: Boolean(d.active),
            updatedAt: timestampToLabel(d.updatedAt) || '',
          }
        })
        .filter((n) => ['PUBLISHED', 'Active'].includes(n.advisoryStatus) && n.active)
      const activeViolationRules = typesSnap.docs
        .map((s) => s.data())
        .filter((t) => t.status === 'Active')
        .map((t) => ({
          id: t.typeId || t.violationTypeId,
          name: t.name,
          vehicleCategory: t.vehicleCategory,
          defaultFineAmount: Number(t.defaultFineAmount ?? t.fineAmount ?? 0),
          legalReference: t.legalReference || '',
          severity: t.severity || 'Medium',
        }))
      return { notices, activeViolationRules }
    } catch {
      return { notices: [], activeViolationRules: [] }
    }
  },

  async getAllAuditLogs(limitCount = 120) {
    try {
      const db = requireDb()
      const snap = await getDocs(
        query(
          collection(db, COLS.ACTIVITIES),
          orderBy('createdAt', 'desc'),
          limit(limitCount)
        )
      )
      return snap.docs.map((dSnap) => {
        const d = dSnap.data()
        return {
          id: d.activityId || dSnap.id,
          actorId: d.actorId || '',
          actorRole: d.actorRole || '',
          actorName: d.actorName || '',
          action: d.action || '',
          targetId: d.targetId || '',
          targetType: d.targetType || '',
          description: d.description || '',
          timestamp: timestampToLabel(d.createdAt) || '',
        }
      })
    } catch (error) {
      throw new Error(mapFirestoreError(error, 'Failed to load audit logs.'))
    }
  },

  /**
   * Role-authenticated non-PII QR reference verifier:
   * Never exposes owner phone, email, address, or internal investigation notes.
   */
  async verifyQrReference(kind, recordId, viewerUser) {
    if (!viewerUser) {
      return {
        success: false,
        restricted: true,
        error: 'Sign in with an authorized SmartTraffic account to verify QR records.',
      }
    }
    try {
      const db = requireDb()
      if (kind === 'vehicle') {
        const snap = await getDoc(doc(db, COLS.VEHICLES, recordId))
        if (!snap.exists()) return { success: false, error: 'Vehicle QR reference not found.' }
        const d = snap.data()
        return {
          success: true,
          kind: 'vehicle',
          record: {
            vehicleId: d.vehicleId || snap.id,
            registrationNumber: d.registrationNumber,
            vehicleType: d.vehicleType,
            manufacturer: d.manufacturer,
            model: d.model,
            color: d.color,
            fuelType: d.fuelType,
            status: d.status,
            verifiedAt: timestampToLabel(d.verifiedAt) || '',
          },
        }
      }
      if (kind === 'challan') {
        const snap = await getDoc(doc(db, COLS.CHALLANS, recordId))
        if (!snap.exists()) return { success: false, error: 'E-Challan QR reference not found.' }
        const d = snap.data()
        return {
          success: true,
          kind: 'challan',
          record: {
            challanId: d.challanId || snap.id,
            challanNumber: d.challanNumber,
            registrationNumber: d.registrationNumber,
            violationType: d.violationType,
            fineAmount: Number(d.fineAmount ?? 0),
            status: d.status,
            issuedAt: timestampToLabel(d.issuedAt) || '',
            dueAt: d.dueAt || '',
            demoNotice: 'Academic Prototype Verification — Non-PII Summary Only',
          },
        }
      }
      return { success: false, error: 'Unsupported QR verification type.' }
    } catch (error) {
      return {
        success: false,
        restricted: true,
        error: mapFirestoreError(
          error,
          'Access restricted: your current role does not permit viewing this QR record.'
        ),
      }
    }
  },
}

function filterIncidentsList(list, { search = '', category = 'all', severity = 'all', status = 'all' } = {}) {
  const q = search.trim().toLowerCase()
  return list.filter((item) => {
    const matchesCategory = category === 'all' || item.category === category
    const matchesSeverity = severity === 'all' || item.severity === severity
    const matchesStatus = status === 'all' || item.status === status
    const matchesSearch =
      !q ||
      item.incidentId.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.reporterName.toLowerCase().includes(q)
    return matchesCategory && matchesSeverity && matchesStatus && matchesSearch
  })
}
