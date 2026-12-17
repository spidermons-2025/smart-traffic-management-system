import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { DEFAULT_ESCALATION_POLICY } from '../constants/emergencyConstants.js'
import { hasPermission } from '../constants/rbacConstants.js'
import { getFirebaseAuth } from '../firebase/firebaseAuth.js'
import {
  getFirebaseDb,
  mapFirestoreError,
  timestampToLabel,
} from '../firebase/firebaseFirestore.js'
import {
  getActivityDocRef,
  getIncidentDocRef,
  getNotificationDocRef,
  getNotificationsCollection,
} from '../firebase/firebasePaths.js'

export const NOTIFICATION_TYPES = {
  EMERGENCY_CREATED: 'EMERGENCY_CREATED',
  REPORT_LINKED: 'REPORT_LINKED',
  PRIORITY_ELEVATED: 'PRIORITY_ELEVATED',
  ASSIGNMENT_OFFER: 'ASSIGNMENT_OFFER',
  ASSIGNMENT_ACCEPTED: 'ASSIGNMENT_ACCEPTED',
  ASSIGNMENT_REJECTED: 'ASSIGNMENT_REJECTED',
  ASSIGNMENT_EXPIRED: 'ASSIGNMENT_EXPIRED',
  REASSIGNMENT_REQUIRED: 'REASSIGNMENT_REQUIRED',
  DEADLINE_MISSED: 'DEADLINE_MISSED',
  ESCALATION_L1: 'ESCALATION_L1',
  ESCALATION_L2: 'ESCALATION_L2',
  ESCALATION_L3: 'ESCALATION_L3',
  ESCALATION_L4: 'ESCALATION_L4',
  INCIDENT_RESOLVED: 'INCIDENT_RESOLVED',
  CITIZEN_OFFICER_BROADCAST: 'CITIZEN_OFFICER_BROADCAST',
  SYSTEM: 'SYSTEM',
}

/**
 * Pure role-based notification router.
 * Ensures every event routes ONLY to authorized recipients and never sends
 * officer-only dispatch internals to Citizens.
 */
export function buildRoutedNotificationPayloads({
  eventType,
  incidentId = null,
  assignmentId = null,
  priority = 'Medium',
  title = '',
  message = '',
  adminUids = [],
  seniorOfficerUids = [],
  assignedOfficerUid = null,
  citizenReporterUid = null,
  idempotencyPrefix = '',
}) {
  const recipients = new Map()
  const add = (uid, role, targetPath, customTitle = title, customMsg = message) => {
    if (!uid) return
    if (!recipients.has(uid)) {
      recipients.set(uid, {
        userId: uid,
        recipientRole: role,
        targetPath,
        title: customTitle,
        message: customMsg,
      })
    }
  }

  switch (eventType) {
    case NOTIFICATION_TYPES.EMERGENCY_CREATED:
      if (priority === 'Critical' || priority === 'High') {
        adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
        seniorOfficerUids.forEach((uid) => add(uid, 'senior_officer', '/dashboard/office/incidents'))
      }
      add(
        citizenReporterUid,
        'citizen',
        '/dashboard/citizen/incidents',
        'Report Confirmation',
        `Your report ${incidentId || ''} has been logged for traffic command review.`
      )
      break

    case NOTIFICATION_TYPES.REPORT_LINKED:
      adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
      add(assignedOfficerUid, 'office', '/dashboard/office/incidents')
      add(
        citizenReporterUid,
        'citizen',
        '/dashboard/citizen/incidents',
        'Report Linked to Active Incident',
        'Your report has been linked to an active traffic incident.'
      )
      break

    case NOTIFICATION_TYPES.PRIORITY_ELEVATED:
      adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
      seniorOfficerUids.forEach((uid) => add(uid, 'senior_officer', '/dashboard/office/incidents'))
      add(assignedOfficerUid, 'office', '/dashboard/office/incidents')
      break

    case NOTIFICATION_TYPES.ASSIGNMENT_OFFER:
      add(assignedOfficerUid, 'office', '/dashboard/office/incidents')
      seniorOfficerUids.forEach((uid) => add(uid, 'senior_officer', '/dashboard/office/incidents'))
      add(
        citizenReporterUid,
        'citizen',
        '/dashboard/citizen/incidents',
        'Officer Assignment Initiated',
        `An enforcement unit is being assigned to ${incidentId || 'your report'}.`
      )
      break

    case NOTIFICATION_TYPES.ASSIGNMENT_ACCEPTED:
      adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
      add(assignedOfficerUid, 'office', '/dashboard/office/incidents')
      add(
        citizenReporterUid,
        'citizen',
        '/dashboard/citizen/incidents',
        'Officer Assigned',
        `A traffic officer has accepted dispatch for ${incidentId || 'your report'}.`
      )
      break

    case NOTIFICATION_TYPES.ASSIGNMENT_REJECTED:
    case NOTIFICATION_TYPES.ASSIGNMENT_EXPIRED:
    case NOTIFICATION_TYPES.REASSIGNMENT_REQUIRED:
    case NOTIFICATION_TYPES.DEADLINE_MISSED:
      adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
      seniorOfficerUids.forEach((uid) => add(uid, 'senior_officer', '/dashboard/office/incidents'))
      if (eventType !== NOTIFICATION_TYPES.ASSIGNMENT_REJECTED) {
        add(assignedOfficerUid, 'office', '/dashboard/office/incidents')
      }
      break

    case NOTIFICATION_TYPES.INCIDENT_RESOLVED:
      adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
      add(assignedOfficerUid, 'office', '/dashboard/office/incidents')
      add(
        citizenReporterUid,
        'citizen',
        '/dashboard/citizen/incidents',
        'Incident Resolved',
        `Incident ${incidentId || ''} has been marked Resolved.`
      )
      break

    default:
      adminUids.forEach((uid) => add(uid, 'admin', '/dashboard/admin/incidents'))
      break
  }

  const type = priority === 'Critical' ? 'error' : priority === 'High' ? 'warning' : 'info'
  return Array.from(recipients.values()).map((r) => {
    const idemp = idempotencyPrefix ? `${idempotencyPrefix}-${r.userId.slice(0, 12)}` : null
    const notificationId =
      idemp || `NTF-${Date.now().toString(36).toUpperCase()}-${r.userId.slice(0, 6)}`
    return {
      notificationId,
      userId: r.userId,
      recipientRole: r.recipientRole,
      relatedIncidentId: incidentId || null,
      relatedAssignmentId: assignmentId || null,
      notificationType: eventType,
      priority,
      title: String(r.title || 'Traffic Notification').slice(0, 120),
      message: String(r.message || '').slice(0, 500),
      type,
      read: false,
      acknowledged: false,
      targetPath: r.targetPath,
      idempotencyKey: idemp,
    }
  })
}

export function mergeNotificationsWithBroadcasts(broadcastItems = [], userItems = []) {
  return [...(Array.isArray(broadcastItems) ? broadcastItems : []), ...(Array.isArray(userItems) ? userItems : [])].sort(
    (a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)
  )
}

export function resolveNotificationTargetPath(item) {
  const rawPath = String(item?.targetPath || '').trim()
  if (!rawPath) return ''
  if (item?.isBroadcast && !rawPath.includes('#')) {
    return `${rawPath}#active-citizen-alerts`
  }
  return rawPath
}

function mapNotificationDoc(snap) {
  const d = snap.data() || {}
  return {
    ...d,
    id: d.notificationId || snap.id,
    notificationId: d.notificationId || snap.id,
    priority: d.priority || (d.type === 'error' ? 'Critical' : d.type === 'warning' ? 'High' : 'Medium'),
    notificationType: d.notificationType || 'SYSTEM',
    timestamp: timestampToLabel(d.createdAt) || 'Just now',
    read: Boolean(d.read),
    acknowledged: Boolean(d.acknowledged),
  }
}

export const emergencyNotificationService = {
  /**
   * Real-time Firestore onSnapshot listener strictly scoped to recipient UID.
   */
  subscribeToUserNotifications(uid, onData, onError) {
    const db = getFirebaseDb()
    if (!db || !uid) return () => {}
    const q = query(
      getNotificationsCollection(db),
      where('userId', '==', uid),
      limit(60)
    )
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map(mapNotificationDoc)
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
        onData?.(rows)
      },
      (err) => {
        onError?.(mapFirestoreError(err, 'Unable to stream real-time notifications.'))
      }
    )
  },

  async createRoutedNotifications(params) {
    const db = getFirebaseDb()
    if (!db) return { success: false, count: 0 }
    const payloads = buildRoutedNotificationPayloads(params)
    if (payloads.length === 0) return { success: true, count: 0 }
    const batch = writeBatch(db)
    for (const p of payloads) {
      batch.set(
        getNotificationDocRef(db, p.notificationId),
        {
          ...p,
          createdAt: serverTimestamp(),
        },
        { merge: true }
      )
    }
    await batch.commit()
    return { success: true, count: payloads.length }
  },

  async markAsRead(notificationId) {
    const db = getFirebaseDb()
    if (!db || !notificationId) return
    await updateDoc(getNotificationDocRef(db, notificationId), { read: true })
  },

  async markAllAsRead(uid) {
    const db = getFirebaseDb()
    if (!db || !uid) return
    const snap = await getDocs(
      query(getNotificationsCollection(db), where('userId', '==', uid), where('read', '==', false), limit(60))
    )
    if (snap.empty) return
    const batch = writeBatch(db)
    snap.docs.forEach((d) => batch.update(d.ref, { read: true }))
    await batch.commit()
  },

  async acknowledgeAlert(notificationId, uid) {
    const db = getFirebaseDb()
    if (!db || !notificationId || !uid) return
    await updateDoc(getNotificationDocRef(db, notificationId), {
      read: true,
      acknowledged: true,
      acknowledgedBy: uid,
      acknowledgedAt: serverTimestamp(),
    })
  },

  async getEscalationPolicy() {
    const db = getFirebaseDb()
    if (!db) return DEFAULT_ESCALATION_POLICY
    const snap = await getDoc(doc(db, 'users', 'admin', 'escalationPolicies', 'default'))
    return snap.exists()
      ? { ...DEFAULT_ESCALATION_POLICY, ...snap.data() }
      : DEFAULT_ESCALATION_POLICY
  },

  async saveEscalationPolicy(policyValues, actorUser) {
    if (!hasPermission(actorUser, 'admin.portal') && !hasPermission(actorUser, 'violations.review')) {
      return { success: false, error: 'Unauthorized: Admin or Senior Officer required.' }
    }
    try {
      const db = getFirebaseDb()
      await setDoc(doc(db, 'users', 'admin', 'escalationPolicies', 'default'), {
        ...DEFAULT_ESCALATION_POLICY,
        ...policyValues,
        policyId: 'default',
        updatedBy: actorUser.uid || actorUser.id,
        updatedAt: serverTimestamp(),
      })
      return { success: true, message: 'Escalation policy saved to Firestore.' }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Unable to save escalation policy.') }
    }
  },

  async acknowledgeIncidentEscalation(incidentId, note, actorUser) {
    try {
      const db = getFirebaseDb()
      await updateDoc(getIncidentDocRef(db, incidentId), {
        escalationAcknowledged: true,
        escalationAcknowledgedBy: actorUser.uid || actorUser.id,
        escalationNote: String(note || '').trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      })
      const actId = `ACT-ESC-ACK-${Date.now()}`
      await setDoc(getActivityDocRef(db, actId), {
        activityId: actId,
        actorId: actorUser.uid || actorUser.id,
        actorRole: actorUser.roleKey || 'admin',
        actorName: actorUser.fullName || 'Administrator',
        action: 'Escalation Acknowledged',
        targetId: incidentId,
        targetType: 'Emergency Escalation',
        description: `Acknowledged escalation for ${incidentId} (incident remains open until resolved). ${note || ''}`,
        createdAt: serverTimestamp(),
      }).catch(() => {})
      return { success: true, message: `Escalation acknowledged for ${incidentId}.` }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Failed to acknowledge escalation.') }
    }
  },

  async sendOfficerEmergencyBroadcast({
    citizenUid,
    incidentId = null,
    category = 'Citizen Urgent Alert',
    priority = 'Critical',
    locationLabel = '',
    latitude = null,
    longitude = null,
  } = {}) {
    const db = getFirebaseDb()
    const cleanUid = String(citizenUid || '').trim()
    if (!db || !cleanUid) {
      return { success: false, error: 'Authenticated session required to inform officers.' }
    }
    const latNum = latitude !== null && latitude !== '' && Number.isFinite(Number(latitude)) ? Number(latitude) : null
    const lngNum = longitude !== null && longitude !== '' && Number.isFinite(Number(longitude)) ? Number(longitude) : null
    const validLat = latNum !== null && latNum >= -90 && latNum <= 90 ? latNum : null
    const validLng = lngNum !== null && lngNum >= -180 && lngNum <= 180 ? lngNum : null
    const safeLocation =
      String(locationLabel || '').trim().slice(0, 200) ||
      (validLat !== null && validLng !== null
        ? `GPS Location (${validLat.toFixed(5)}, ${validLng.toFixed(5)})`
        : 'Citizen Quick Emergency Alert')
    const alertId = `BRD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    try {
      await setDoc(doc(db, 'officerEmergencyBroadcasts', alertId), {
        alertId,
        incidentId: incidentId ? String(incidentId).slice(0, 64) : null,
        category: String(category || 'Citizen Urgent Alert').trim().slice(0, 80) || 'Citizen Urgent Alert',
        priority: priority === 'High' ? 'High' : 'Critical',
        locationLabel: safeLocation.length >= 2 ? safeLocation : 'Citizen SOS Location',
        latitude: validLat,
        longitude: validLng,
        createdByUid: cleanUid,
        status: 'ACTIVE',
        acknowledgedBy: null,
        acknowledgedAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return {
        success: true,
        data: { alertId, locationLabel: safeLocation },
        message: 'Urgent emergency beep alert sent to all active Traffic Officers and Command Center.',
      }
    } catch (err) {
      return { success: false, error: mapFirestoreError(err, 'Unable to send officer emergency alert.') }
    }
  },

  subscribeToOfficerEmergencyBroadcasts(role = 'office', onData, onError) {
    const db = getFirebaseDb()
    if (!db) return () => {}
    const q = query(
      collection(db, 'officerEmergencyBroadcasts'),
      where('status', '==', 'ACTIVE'),
      limit(25)
    )
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => {
            const data = d.data() || {}
            const alertId = data.alertId || d.id
            const locText = String(data.locationLabel || '').trim()
            const hasCoordsInLabel = /\(-?\d+\.\d+,\s*-?\d+\.\d+\)/.test(locText)
            const coordText =
              !hasCoordsInLabel &&
              typeof data.latitude === 'number' &&
              typeof data.longitude === 'number'
                ? ` (${data.latitude.toFixed(5)}, ${data.longitude.toFixed(5)})`
                : ''
            return {
              id: `BRD:${alertId}`,
              notificationId: `BRD:${alertId}`,
              broadcastAlertId: alertId,
              isBroadcast: true,
              category: data.category || 'Citizen Urgent Alert',
              locationLabel: locText || 'Citizen Location',
              latitude: typeof data.latitude === 'number' ? data.latitude : null,
              longitude: typeof data.longitude === 'number' ? data.longitude : null,
              relatedIncidentId: data.incidentId || null,
              notificationType: NOTIFICATION_TYPES.CITIZEN_OFFICER_BROADCAST,
              priority: data.priority || 'Critical',
              title: 'Citizen Emergency Alert — Officer Needed',
              message: `${data.category || 'Urgent Alert'} at ${locText || 'Citizen Location'}${coordText}.`,
              type: 'error',
              read: false,
              acknowledged: data.status === 'ACKNOWLEDGED',
              targetPath:
                role === 'admin'
                  ? '/dashboard/admin/emergency-management'
                  : '/dashboard/office/emergency-dispatch',
              timestamp: timestampToLabel(data.createdAt) || 'Just now',
              createdAt: data.createdAt,
            }
          })
          .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0))
        onData?.(rows)
      },
      (err) => {
        onError?.(mapFirestoreError(err, 'Unable to stream citizen officer broadcasts.'))
      }
    )
  },

  async acknowledgeOfficerBroadcast(alertId, officerUid) {
    const db = getFirebaseDb()
    if (!db || !alertId || !officerUid) return
    await updateDoc(doc(db, 'officerEmergencyBroadcasts', alertId), {
      status: 'ACKNOWLEDGED',
      acknowledgedBy: officerUid,
      acknowledgedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  },

  async triggerBackendEscalationCheck() {
    if (typeof window === 'undefined' || !/^https?:/i.test(window.location?.protocol || '')) {
      return { success: false, error: 'Browser environment required.' }
    }
    try {
      const auth = getFirebaseAuth()
      const token = await auth?.currentUser?.getIdToken?.()
      if (!token) return { success: false, error: 'Signed-in session required.' }
      const res = await fetch('/api/escalations-process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      })
      return await res.json()
    } catch (err) {
      return { success: false, error: err?.message || 'Escalation endpoint unreachable.' }
    }
  },
}
