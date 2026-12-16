import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { emergencyNotificationService } from '../../emergencyNotificationService.js'
import {
  ACTIVE_EMERGENCY_STATUSES,
  ASSIGNMENT_STATUS,
  canTransitionAssignmentStatus,
  canTransitionEmergencyStatus,
  computeTrustedEmergencyPriority,
  DUPLICATE_CONFIDENCE,
  DUPLICATE_MATCH_STATUS,
  DUPLICATE_REVIEW_DECISION_LIST,
  DUPLICATE_REVIEW_DECISIONS,
  EMERGENCY_AUDIT_ACTIONS,
  EMERGENCY_RESPONSE_ROLE_LIST,
  EMERGENCY_RESPONSE_ROLE_MAP,
  EMERGENCY_STATUS,
  generateEmergencyAssignmentId,
  generateEmergencyAuditLogId,
  generateEmergencyReportId,
  generateMasterIncidentId,
  isValidGeoCoordinates,
  MAX_OFFICER_WORKLOAD_LIMIT,
  MIN_OFFICER_WORKLOAD_LIMIT,
  OFFICER_AVAILABILITY_STATUS,
  OFFICER_AVAILABILITY_STATUS_LIST,
  resolveNonDowngradingPriority,
  TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES,
  validateCitizenSosInput,
  validateEmergencyReportInput,
  validateMasterIncidentInput,
} from '../../../constants/emergencyConstants.js'
import {
  canApproveOrCloseIncident,
  isValidGeoCoordinate,
  RESOLUTION_APPROVAL_STATUS,
  validateResolutionSubmission,
} from '../../emergencyTrackingEngine.js'
import {
  getEmergencyAssignmentDocRef,
  getEmergencyAssignmentsCollection,
  getEmergencyAuditLogDocRef,
  getEmergencyAuditLogsCollection,
  getEmergencyIncidentDocRef,
  getEmergencyIncidentsCollection,
  getEmergencyReportDocRef,
  getEmergencyReportsCollection,
  getRoleIndexDocRef,
  getUserDocRef,
  getUsersCollection,
} from '../../../firebase/firebasePaths.js'
import { getFirebaseAuth } from '../../../firebase/firebaseAuth.js'
import { getFirebaseDb } from '../../../firebase/firebaseFirestore.js'
import { evidenceStorageService } from '../../evidenceStorageService.js'
import { detectDuplicateEmergency } from '../../emergencyDuplicateEngine.js'
import {
  evaluateOfficerEligibility,
  resolveOfficerMaxWorkload,
} from '../../emergencyDispatchEngine.js'
import { normalizeRoleKey } from '../../../utils/roleUtils.js'

// Idempotency registries to prevent accidental duplicate submissions from rapid clicks
const inFlightSosSubmissions = new Map()
const completedSosByKey = new Map()

function sanitizeStringList(items, maxItems = 20, maxLen = 300) {
  if (!Array.isArray(items)) return []
  const unique = []
  for (const raw of items) {
    const cleaned = String(raw || '').trim().slice(0, maxLen)
    if (cleaned && !unique.includes(cleaned)) {
      unique.push(cleaned)
    }
    if (unique.length >= maxItems) break
  }
  return unique
}

function sanitizeAdditionalDetails(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const entries = Object.entries(raw).slice(0, 10)
  const clean = {}
  for (const [key, val] of entries) {
    const k = String(key || '').trim().slice(0, 50)
    const v = String(val || '').trim().slice(0, 200)
    if (k && v) clean[k] = v
  }
  return clean
}

function resolveActorRole(currentUser) {
  const roleKey = normalizeRoleKey(currentUser?.roleKey || currentUser?.role)
  if (roleKey === 'admin' || roleKey === 'office' || roleKey === 'citizen') {
    return roleKey
  }
  return ''
}

function isDispatchSupervisor(currentUser) {
  const actorRole = resolveActorRole(currentUser)
  if (actorRole === 'admin') return true
  if (actorRole === 'office' && currentUser?.staffRole === 'department_manager') return true
  return false
}

async function resolveOfficerProfileRef(db, officerUid) {
  const roleIdxSnap = await getDoc(getRoleIndexDocRef(db, officerUid))
  const profileDocId = roleIdxSnap.exists() ? roleIdxSnap.data()?.profileDocId : null
  if (profileDocId) {
    return getUserDocRef(db, 'office', profileDocId)
  }
  const directRef = getUserDocRef(db, 'office', officerUid)
  const directSnap = await getDoc(directRef)
  if (directSnap.exists()) return directRef
  const qSnap = await getDocs(query(getUsersCollection(db, 'office'), where('uid', '==', officerUid)))
  if (!qSnap.empty) return qSnap.docs[0].ref
  return null
}

function buildAuditLogRecord({
  logId,
  incidentId,
  action,
  performedBy,
  performedByRole,
  previousValue = null,
  newValue = null,
  metadata = null,
  timestampFn = serverTimestamp,
}) {
  const record = {
    logId,
    incidentId: incidentId || null,
    action,
    performedBy,
    performedByRole,
    previousValue:
      previousValue === null || previousValue === undefined
        ? ''
        : String(previousValue).slice(0, 500),
    newValue:
      newValue === null || newValue === undefined ? '' : String(newValue).slice(0, 500),
    timestamp: timestampFn(),
  }
  if (metadata && typeof metadata === 'object') {
    record.metadata = metadata
  }
  return record
}

/**
 * Calls the trusted server-side `/api/emergency-admin` endpoint when Firebase Auth
 * has a signed-in user. Returns `{ fallback: true }` if the backend Admin SDK is
 * unconfigured (503) or unreachable in Spark-only local mode.
 */
async function callEmergencyBackendApi(action, payload = {}, activeAuth = getFirebaseAuth()) {
  if (typeof fetch !== 'function' || !activeAuth?.currentUser) {
    return { fallback: true }
  }
  try {
    const idToken = await activeAuth.currentUser.getIdToken()
    const response = await fetch('/api/emergency-admin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ action, ...payload }),
    })

    if (response.status === 404 || response.status === 503) {
      return { fallback: true }
    }

    const parsed = await response.json().catch(() => null)
    if (parsed?.code === 'ADMIN_SDK_NOT_CONFIGURED') {
      return { fallback: true }
    }
    if (!parsed) {
      return { fallback: true }
    }
    return { fallback: false, status: response.status, body: parsed }
  } catch {
    return { fallback: true }
  }
}

export function resetSosIdempotencyCache() {
  inFlightSosSubmissions.clear()
  completedSosByKey.clear()
}

/**
 * Emergency Data Service (Steps 2, 3 & 4).
 *
 * Provides strictly role-checked, atomic Firestore & trusted backend operations for:
 * - emergencyIncidents/{incidentId}
 * - emergencyReports/{reportId}
 * - emergencyAuditLogs/{logId}
 *
 * Step 4 integrates backend Smart Duplicate Detection, Admin Duplicate Review Queue,
 * Manual Master Incident Merge, and Incorrect Report Link Correction — without
 * starting automatic officer dispatch.
 */
export const emergencyDataService = {
  /**
   * Step 3 & Step 4: Citizen Emergency SOS atomic submission.
   *
   * Prefers the trusted backend `/api/emergency-admin` endpoint (which runs
   * server-side Smart Duplicate Detection across active Master Incidents).
   * Falls back cleanly to Step 3 direct atomic Firestore batch commit when
   * running on Spark free tier without server-side Admin SDK credentials.
   */
  async submitCitizenEmergencySos(payload = {}, currentUser = null, options = {}) {
    const deps = options._deps || {}
    const hasInjectedDeps = Object.keys(deps).length > 0
    const activeDb = 'db' in deps ? deps.db : getFirebaseDb()
    const activeAuth = 'auth' in deps ? deps.auth : getFirebaseAuth()
    const createBatch = deps.writeBatch || writeBatch
    const tsFn = deps.serverTimestamp || serverTimestamp
    const incidentRefFn = deps.getIncidentRef || ((d, id) => getEmergencyIncidentDocRef(d, id))
    const reportRefFn = deps.getReportRef || ((d, id) => getEmergencyReportDocRef(d, id))
    const auditRefFn = deps.getAuditRef || ((d, id) => getEmergencyAuditLogDocRef(d, id))
    const permanentStorageSupported =
      typeof deps.permanentStorageSupported === 'boolean'
        ? deps.permanentStorageSupported
        : evidenceStorageService.isPermanentUploadSupported()
    const storageProviderId =
      deps.storageProviderId || evidenceStorageService.getActiveStorageProvider().id

    if (!activeDb) {
      return {
        success: false,
        code: 'FIRESTORE_UNAVAILABLE',
        retryable: true,
        error: 'Cloud Firestore is not configured. Please try again later.',
      }
    }

    const actorRole = resolveActorRole(currentUser)
    const uid = String(currentUser?.uid || currentUser?.id || '').trim()
    if (!uid || actorRole !== 'citizen') {
      return {
        success: false,
        code: 'UNAUTHENTICATED',
        retryable: false,
        error: 'You must be signed in as an authenticated Citizen to submit an Emergency SOS report.',
      }
    }

    const liveAuthUid = activeAuth?.currentUser?.uid
    if (liveAuthUid && liveAuthUid !== uid) {
      return {
        success: false,
        code: 'IDENTITY_MISMATCH',
        retryable: false,
        error: 'Authenticated session mismatch. You cannot submit a report under another citizen identity.',
      }
    }
    if (payload.citizenId && String(payload.citizenId).trim() !== uid) {
      return {
        success: false,
        code: 'IDENTITY_SPOOF_BLOCKED',
        retryable: false,
        error: 'Submitting an emergency report under another citizen identity is strictly prohibited.',
      }
    }

    const validation = validateCitizenSosInput(payload)
    if (!validation.valid) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        retryable: false,
        error: 'Please complete all required emergency details and valid coordinates before submitting.',
        fieldErrors: validation.errors,
      }
    }

    const idempotencyKey = String(options.idempotencyKey || payload.idempotencyKey || '').trim()
    if (idempotencyKey) {
      if (completedSosByKey.has(idempotencyKey)) {
        const cached = completedSosByKey.get(idempotencyKey)
        return { ...cached, deduplicated: true }
      }
      if (inFlightSosSubmissions.has(idempotencyKey)) {
        return inFlightSosSubmissions.get(idempotencyKey)
      }
    }

    const executeSubmission = async () => {
      const incidentType = String(payload.incidentType).trim()
      const description = String(payload.description).trim()
      const address = String(payload.address).trim().slice(0, 300)
      const hasLat =
        payload.latitude !== null &&
        payload.latitude !== undefined &&
        String(payload.latitude).trim() !== '' &&
        Number.isFinite(Number(payload.latitude))
      const hasLng =
        payload.longitude !== null &&
        payload.longitude !== undefined &&
        String(payload.longitude).trim() !== '' &&
        Number.isFinite(Number(payload.longitude))
      const latitude = hasLat ? Number(payload.latitude) : null
      const longitude = hasLng ? Number(payload.longitude) : null
      const locationSource = payload.locationSource === 'gps' ? 'gps' : 'manual'
      const rawAccuracy = payload.locationAccuracyMeters
      const locationAccuracyMeters =
        rawAccuracy !== null &&
        rawAccuracy !== undefined &&
        String(rawAccuracy).trim() !== '' &&
        Number.isFinite(Number(rawAccuracy)) &&
        Number(rawAccuracy) >= 0
          ? Math.round(Number(rawAccuracy))
          : null
      const additionalDetails = sanitizeAdditionalDetails(payload.additionalDetails)
      const trustedPriority = computeTrustedEmergencyPriority(incidentType, additionalDetails)
      const imageReferences = permanentStorageSupported
        ? sanitizeStringList(payload.imageReferences, 10, 300)
        : []
      const submittedAtIso = new Date().toISOString()
      const incidentOccurredAt = String(payload.incidentOccurredAt || submittedAtIso)
        .trim()
        .slice(0, 64)

      // Step 4: Prefer trusted backend duplicate detection when available
      if (!hasInjectedDeps && options.useBackend !== false) {
        const backendRes = await callEmergencyBackendApi(
          'submitCitizenEmergencySos',
          {
            incidentType,
            description,
            address,
            latitude,
            longitude,
            locationSource,
            locationAccuracyMeters,
            incidentOccurredAt,
            additionalDetails,
            imageReferences,
            idempotencyKey,
            storageProvider: storageProviderId,
          },
          activeAuth
        )
        if (!backendRes.fallback) {
          if (backendRes.body?.success) {
            const enriched = {
              ...backendRes.body,
              data: {
                ...backendRes.body.data,
                permanentStorageSupported,
              },
            }
            if (idempotencyKey) {
              completedSosByKey.set(idempotencyKey, enriched)
            }
            return enriched
          }
          return {
            success: false,
            code: backendRes.body?.code || 'BACKEND_SUBMISSION_FAILED',
            retryable: Boolean(backendRes.body?.retryable ?? backendRes.status >= 500),
            error:
              backendRes.body?.error ||
              'Failed to submit your emergency report. Please retry or call 112 immediately.',
            fieldErrors: backendRes.body?.fieldErrors,
          }
        }
      }

      // Spark-compatible atomic Firestore fallback (Step 3 architecture)
      const reportId = generateEmergencyReportId()
      const incidentId = generateMasterIncidentId()
      const logId = generateEmergencyAuditLogId()
      const incidentTitle = `${incidentType} — ${address}`.slice(0, 160)

      const masterIncidentDoc = {
        incidentId,
        incidentType,
        title: incidentTitle.length >= 4 ? incidentTitle : `${incidentType} Alert`,
        description,
        priority: trustedPriority,
        status: EMERGENCY_STATUS.REPORTED,
        latitude,
        longitude,
        address,
        createdAt: tsFn(),
        updatedAt: tsFn(),
        firstReportedAt: tsFn(),
        totalReports: 1,
        linkedReportIds: [reportId],
        originalReportTimestamps: [submittedAtIso],
        evidenceReferences: imageReferences,
        assignedOfficers: [],
        assignedTeams: [],
        verifiedBy: null,
        resolutionDetails: '',
      }

      const citizenReportDoc = {
        reportId,
        incidentId,
        citizenId: uid,
        incidentType,
        description,
        imageReferences,
        latitude,
        longitude,
        address,
        submittedAt: tsFn(),
        verificationStatus: 'LINKED',
        linkedAt: tsFn(),
        linkedBy: null,
        priority: trustedPriority,
        incidentStatus: EMERGENCY_STATUS.REPORTED,
        statusUpdatedAt: tsFn(),
        responseSummary: '',
        locationAccuracyMeters,
        locationSource,
        incidentOccurredAt,
        reporterName: String(currentUser.fullName || currentUser.name || 'Citizen').slice(0, 100),
        reporterEmail: String(currentUser.email || '').slice(0, 254),
        reporterPhone: String(currentUser.phone || '').slice(0, 30),
        additionalDetails,
        idempotencyKey: idempotencyKey.slice(0, 128),
        storageProvider: storageProviderId.slice(0, 64),
        duplicateMatchStatus: DUPLICATE_MATCH_STATUS.UNIQUE,
        duplicateConfidence: DUPLICATE_CONFIDENCE.LOW,
      }

      const auditLogDoc = buildAuditLogRecord({
        logId,
        incidentId,
        action: EMERGENCY_AUDIT_ACTIONS.REPORT_SUBMITTED,
        performedBy: uid,
        performedByRole: 'citizen',
        previousValue: '',
        newValue: `reportId=${reportId}; incidentId=${incidentId}; type=${incidentType}; priority=${trustedPriority}`,
        timestampFn: tsFn,
      })

      try {
        const batch = createBatch(activeDb)
        batch.set(incidentRefFn(activeDb, incidentId), masterIncidentDoc)
        batch.set(reportRefFn(activeDb, reportId), citizenReportDoc)
        batch.set(auditRefFn(activeDb, logId), auditLogDoc)
        await batch.commit()

        if (!deps.writeBatch) {
          emergencyNotificationService
            .sendOfficerEmergencyBroadcast({
              citizenUid: uid,
              incidentId,
              category: incidentType,
              priority: trustedPriority === 'Critical' ? 'Critical' : 'High',
              locationLabel: address,
              latitude,
              longitude,
            })
            .catch(() => {})
        }

        const successResult = {
          success: true,
          data: {
            reportId,
            incidentId,
            logId,
            incidentType,
            priority: trustedPriority,
            status: EMERGENCY_STATUS.REPORTED,
            verificationStatus: 'LINKED',
            duplicateMatchStatus: DUPLICATE_MATCH_STATUS.UNIQUE,
            duplicateConfidence: DUPLICATE_CONFIDENCE.LOW,
            address,
            latitude,
            longitude,
            locationSource,
            locationAccuracyMeters,
            incidentOccurredAt,
            submittedAtIso,
            imageReferences,
            permanentStorageSupported,
          },
          message: `Emergency report ${reportId} submitted and linked to Master Incident ${incidentId}.`,
        }

        if (idempotencyKey) {
          completedSosByKey.set(idempotencyKey, successResult)
        }
        return successResult
      } catch (err) {
        return {
          success: false,
          code: 'DATABASE_COMMIT_FAILED',
          retryable: true,
          error:
            err?.message ||
            'Failed to save your emergency report to Firestore. Your draft is preserved — please retry or call 112 immediately.',
        }
      } finally {
        if (idempotencyKey) {
          inFlightSosSubmissions.delete(idempotencyKey)
        }
      }
    }

    const promise = executeSubmission()
    if (idempotencyKey) {
      inFlightSosSubmissions.set(idempotencyKey, promise)
    }
    return promise
  },

  /**
   * Step 2 primitive: Citizen submits an unlinked emergency report with a unique Report ID.
   */
  async submitCitizenReport(payload, currentUser) {
    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }
    const actorRole = resolveActorRole(currentUser)
    const uid = String(currentUser?.uid || currentUser?.id || '').trim()
    if (actorRole !== 'citizen' || !uid) {
      return {
        success: false,
        error: 'Only authenticated citizens can submit citizen emergency reports.',
      }
    }

    const validation = validateEmergencyReportInput(payload)
    if (!validation.valid) {
      return {
        success: false,
        error: 'Please correct the emergency report fields before submitting.',
        fieldErrors: validation.errors,
      }
    }

    const reportId = generateEmergencyReportId()
    const logId = generateEmergencyAuditLogId()
    const reportDoc = {
      reportId,
      incidentId: null,
      citizenId: uid,
      incidentType: String(payload.incidentType).trim(),
      description: String(payload.description).trim(),
      imageReferences: sanitizeStringList(payload.imageReferences, 10, 300),
      latitude: Number(payload.latitude),
      longitude: Number(payload.longitude),
      address: String(payload.address || '').trim().slice(0, 300),
      submittedAt: serverTimestamp(),
      verificationStatus: 'PENDING',
      linkedAt: null,
      linkedBy: null,
    }

    const batch = writeBatch(db)
    batch.set(getEmergencyReportDocRef(db, reportId), reportDoc)
    batch.set(
      getEmergencyAuditLogDocRef(db, logId),
      buildAuditLogRecord({
        logId,
        incidentId: null,
        action: EMERGENCY_AUDIT_ACTIONS.REPORT_SUBMITTED,
        performedBy: uid,
        performedByRole: 'citizen',
        previousValue: '',
        newValue: `reportId=${reportId}; type=${reportDoc.incidentType}`,
      })
    )
    await batch.commit()

    return {
      success: true,
      data: { reportId, ...reportDoc },
      message: `Emergency report ${reportId} submitted successfully.`,
    }
  },

  /**
   * Admin creates a new Master Emergency Incident with a unique Master Incident ID.
   */
  async createMasterIncident(payload, currentUser) {
    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' || !currentUser?.uid) {
      return {
        success: false,
        error: 'Only administrators can create Master Emergency Incidents.',
      }
    }

    const validation = validateMasterIncidentInput(payload)
    if (!validation.valid) {
      return {
        success: false,
        error: 'Invalid Master Incident payload.',
        fieldErrors: validation.errors,
      }
    }

    const incidentId = generateMasterIncidentId()
    const logId = generateEmergencyAuditLogId()
    const initialStatus =
      payload.status &&
      ['REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'PENDING_ASSIGNMENT'].includes(payload.status)
        ? payload.status
        : EMERGENCY_STATUS.REPORTED

    const incidentDoc = {
      incidentId,
      incidentType: String(payload.incidentType).trim(),
      title: String(payload.title).trim(),
      description: String(payload.description).trim(),
      priority: String(payload.priority).trim().toLowerCase(),
      status: initialStatus,
      latitude: Number(payload.latitude),
      longitude: Number(payload.longitude),
      address: String(payload.address).trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      firstReportedAt: serverTimestamp(),
      totalReports: 0,
      linkedReportIds: [],
      originalReportTimestamps: [],
      evidenceReferences: sanitizeStringList(payload.evidenceReferences, 50, 300),
      assignedOfficers: [],
      assignedTeams: [],
      verifiedBy: initialStatus === EMERGENCY_STATUS.VERIFIED ? currentUser.uid : null,
      resolutionDetails: '',
      mergedInto: null,
      mergedFromIncidentIds: [],
      duplicateReviewCount: 0,
    }

    const batch = writeBatch(db)
    batch.set(getEmergencyIncidentDocRef(db, incidentId), incidentDoc)
    batch.set(
      getEmergencyAuditLogDocRef(db, logId),
      buildAuditLogRecord({
        logId,
        incidentId,
        action: EMERGENCY_AUDIT_ACTIONS.INCIDENT_CREATED,
        performedBy: currentUser.uid,
        performedByRole: 'admin',
        previousValue: '',
        newValue: `status=${initialStatus}; priority=${incidentDoc.priority}`,
      })
    )
    await batch.commit()

    return {
      success: true,
      data: { incidentId, ...incidentDoc },
      message: `Master Incident ${incidentId} created.`,
    }
  },

  /**
   * Links an individual Citizen Emergency Report to a Master Emergency Incident
   * inside an atomic Firestore transaction.
   */
  async linkReportToIncident(reportId, incidentId, currentUser) {
    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' || !currentUser?.uid) {
      return {
        success: false,
        error: 'Only administrators can link citizen reports to Master Incidents.',
      }
    }

    const reportRef = getEmergencyReportDocRef(db, reportId)
    const incidentRef = getEmergencyIncidentDocRef(db, incidentId)
    const logId = generateEmergencyAuditLogId()
    const logRef = getEmergencyAuditLogDocRef(db, logId)

    const result = await runTransaction(db, async (tx) => {
      const [reportSnap, incidentSnap] = await Promise.all([
        tx.get(reportRef),
        tx.get(incidentRef),
      ])

      if (!reportSnap.exists()) {
        throw new Error(`Emergency report ${reportId} was not found.`)
      }
      if (!incidentSnap.exists()) {
        throw new Error(`Master Incident ${incidentId} was not found.`)
      }

      const reportData = reportSnap.data()
      const incidentData = incidentSnap.data()

      if (reportData.incidentId && reportData.incidentId !== incidentId) {
        throw new Error(
          `Report ${reportId} is already linked to incident ${reportData.incidentId}.`
        )
      }
      if (reportData.incidentId === incidentId) {
        return { alreadyLinked: true, totalReports: incidentData.totalReports || 0 }
      }

      const existingLinked = Array.isArray(incidentData.linkedReportIds)
        ? incidentData.linkedReportIds
        : []
      const nextLinkedReportIds = existingLinked.includes(reportId)
        ? existingLinked
        : [...existingLinked, reportId].slice(0, 200)

      const mergedEvidence = sanitizeStringList(
        [
          ...(Array.isArray(incidentData.evidenceReferences)
            ? incidentData.evidenceReferences
            : []),
          ...(Array.isArray(reportData.imageReferences)
            ? reportData.imageReferences
            : []),
        ],
        50,
        300
      )

      const nextPriority = resolveNonDowngradingPriority(
        incidentData.priority,
        reportData.priority || 'medium'
      )

      tx.update(reportRef, {
        incidentId,
        verificationStatus: 'LINKED',
        incidentStatus: incidentData.status || EMERGENCY_STATUS.REPORTED,
        statusUpdatedAt: serverTimestamp(),
        linkedAt: serverTimestamp(),
        linkedBy: currentUser.uid,
        duplicateMatchStatus: DUPLICATE_MATCH_STATUS.MANUAL_LINKED,
      })

      tx.update(incidentRef, {
        totalReports: increment(1),
        linkedReportIds: nextLinkedReportIds,
        evidenceReferences: mergedEvidence,
        priority: nextPriority,
        updatedAt: serverTimestamp(),
      })

      tx.set(
        logRef,
        buildAuditLogRecord({
          logId,
          incidentId,
          action: EMERGENCY_AUDIT_ACTIONS.REPORT_LINKED,
          performedBy: currentUser.uid,
          performedByRole: 'admin',
          previousValue: `totalReports=${incidentData.totalReports || 0}`,
          newValue: `reportId=${reportId}; totalReports=${(incidentData.totalReports || 0) + 1}`,
        })
      )

      return {
        alreadyLinked: false,
        totalReports: (incidentData.totalReports || 0) + 1,
      }
    })

    return {
      success: true,
      data: result,
      message: result.alreadyLinked
        ? `Report ${reportId} is already linked to ${incidentId}.`
        : `Linked report ${reportId} to Master Incident ${incidentId}.`,
    }
  },

  /**
   * Step 4 Admin Action: Review a possible duplicate report in the Duplicate Review Queue.
   * Decisions: CONFIRM_MATCH | REJECT_MATCH | LINK_EXISTING | KEEP_SEPARATE
   */
  async reviewDuplicateReport(
    { reportId, decision, targetIncidentId = '', reviewNotes = '' },
    currentUser
  ) {
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' || !currentUser?.uid) {
      return {
        success: false,
        error: 'Only Administrators may review duplicate emergency reports.',
      }
    }
    if (!reportId || !DUPLICATE_REVIEW_DECISION_LIST.includes(decision)) {
      return {
        success: false,
        error: 'Valid reportId and review decision are required.',
      }
    }

    const backendRes = await callEmergencyBackendApi('reviewDuplicateReport', {
      reportId,
      decision,
      targetIncidentId,
      reviewNotes,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    // Spark-compatible Admin Firestore transaction fallback
    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }

    const isLinkingDecision =
      decision === DUPLICATE_REVIEW_DECISIONS.CONFIRM_MATCH ||
      decision === DUPLICATE_REVIEW_DECISIONS.LINK_EXISTING

    if (isLinkingDecision && !targetIncidentId) {
      return {
        success: false,
        error: 'Select a target Master Incident to confirm or link this report.',
      }
    }

    const logId = generateEmergencyAuditLogId()
    try {
      const outcome = await runTransaction(db, async (tx) => {
        const reportRef = getEmergencyReportDocRef(db, reportId)
        const reportSnap = await tx.get(reportRef)
        if (!reportSnap.exists()) {
          throw new Error(`Emergency report ${reportId} not found.`)
        }
        const reportData = reportSnap.data()
        const oldIncidentId = reportData.incidentId || null

        if (isLinkingDecision) {
          const targetRef = getEmergencyIncidentDocRef(db, targetIncidentId)
          const targetSnap = await tx.get(targetRef)
          if (!targetSnap.exists()) {
            throw new Error(`Target Master Incident ${targetIncidentId} not found.`)
          }
          const targetData = targetSnap.data()
          if (targetData.mergedInto) {
            throw new Error(
              `Target incident ${targetIncidentId} was already merged into ${targetData.mergedInto}.`
            )
          }

          let oldIncSnap = null
          const oldIncRef =
            oldIncidentId && oldIncidentId !== targetIncidentId
              ? getEmergencyIncidentDocRef(db, oldIncidentId)
              : null
          if (oldIncRef) {
            oldIncSnap = await tx.get(oldIncRef)
          }

          const existingLinked = Array.isArray(targetData.linkedReportIds)
            ? targetData.linkedReportIds
            : []
          const nextLinked = existingLinked.includes(reportId)
            ? existingLinked
            : [...existingLinked, reportId].slice(0, 200)
          const mergedEvidence = sanitizeStringList(
            [
              ...(Array.isArray(targetData.evidenceReferences) ? targetData.evidenceReferences : []),
              ...(Array.isArray(reportData.imageReferences) ? reportData.imageReferences : []),
            ],
            50,
            300
          )
          const nextPriority = resolveNonDowngradingPriority(
            targetData.priority,
            reportData.priority || 'medium'
          )

          tx.update(targetRef, {
            linkedReportIds: nextLinked,
            totalReports: nextLinked.length,
            evidenceReferences: mergedEvidence,
            priority: nextPriority,
            updatedAt: serverTimestamp(),
          })

          if (oldIncSnap?.exists() && oldIncRef) {
            const oldData = oldIncSnap.data()
            const remaining = (Array.isArray(oldData.linkedReportIds)
              ? oldData.linkedReportIds
              : []
            ).filter((id) => id !== reportId)
            const oldUpdates = {
              linkedReportIds: remaining,
              totalReports: remaining.length,
              duplicateReviewCount: 0,
              updatedAt: serverTimestamp(),
            }
            if (
              remaining.length === 0 &&
              (!Array.isArray(oldData.assignedOfficers) || oldData.assignedOfficers.length === 0)
            ) {
              oldUpdates.mergedInto = targetIncidentId
              oldUpdates.mergedBy = currentUser.uid
              oldUpdates.mergedAt = serverTimestamp()
              oldUpdates.mergeReason =
                String(reviewNotes || '').trim().slice(0, 500) ||
                `Admin ${decision} linked sole report ${reportId} into ${targetIncidentId}`
              if (!TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(oldData.status)) {
                oldUpdates.status = EMERGENCY_STATUS.CANCELLED
              }
            }
            tx.update(oldIncRef, oldUpdates)
          }

          const nextStatus =
            decision === DUPLICATE_REVIEW_DECISIONS.CONFIRM_MATCH
              ? DUPLICATE_MATCH_STATUS.CONFIRMED_MATCH
              : DUPLICATE_MATCH_STATUS.MANUAL_LINKED

          tx.update(reportRef, {
            incidentId: targetIncidentId,
            verificationStatus: 'LINKED',
            incidentStatus: targetData.status || EMERGENCY_STATUS.REPORTED,
            linkedAt: serverTimestamp(),
            linkedBy: currentUser.uid,
            duplicateMatchStatus: nextStatus,
            reviewedBy: currentUser.uid,
            reviewedAt: serverTimestamp(),
            reviewDecision: decision,
            reviewNotes: String(reviewNotes || '').trim().slice(0, 500),
          })

          tx.set(
            getEmergencyAuditLogDocRef(db, logId),
            buildAuditLogRecord({
              logId,
              incidentId: targetIncidentId,
              action: EMERGENCY_AUDIT_ACTIONS.DUPLICATE_REVIEW_CONFIRMED,
              performedBy: currentUser.uid,
              performedByRole: 'admin',
              previousValue: `reportId=${reportId}; oldIncidentId=${oldIncidentId || 'none'}`,
              newValue: `decision=${decision}; targetIncidentId=${targetIncidentId}; totalReports=${nextLinked.length}`,
            })
          )

          return { reportId, incidentId: targetIncidentId, decision, duplicateMatchStatus: nextStatus }
        }

        // REJECT_MATCH or KEEP_SEPARATE
        const nextStatus =
          decision === DUPLICATE_REVIEW_DECISIONS.REJECT_MATCH
            ? DUPLICATE_MATCH_STATUS.REJECTED_MATCH
            : DUPLICATE_MATCH_STATUS.SEPARATE_INCIDENT

        if (oldIncidentId) {
          const curIncRef = getEmergencyIncidentDocRef(db, oldIncidentId)
          const curIncSnap = await tx.get(curIncRef)
          if (curIncSnap.exists()) {
            tx.update(curIncRef, {
              duplicateReviewCount: 0,
              updatedAt: serverTimestamp(),
            })
          }
        }

        tx.update(reportRef, {
          duplicateMatchStatus: nextStatus,
          reviewedBy: currentUser.uid,
          reviewedAt: serverTimestamp(),
          reviewDecision: decision,
          reviewNotes: String(reviewNotes || '').trim().slice(0, 500),
        })

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: oldIncidentId,
            action: EMERGENCY_AUDIT_ACTIONS.DUPLICATE_REVIEW_REJECTED,
            performedBy: currentUser.uid,
            performedByRole: 'admin',
            previousValue: `reportId=${reportId}; status=${reportData.duplicateMatchStatus || ''}`,
            newValue: `decision=${decision}; keptIncidentId=${oldIncidentId || 'none'}`,
          })
        )

        return { reportId, incidentId: oldIncidentId, decision, duplicateMatchStatus: nextStatus }
      })

      return {
        success: true,
        data: outcome,
        message: `Duplicate review decision "${decision}" saved for ${reportId}.`,
      }
    } catch (err) {
      return {
        success: false,
        error: err?.message || 'Failed to save duplicate review decision.',
      }
    }
  },

  /**
   * Step 4 Admin Action: Manually merge a duplicate Master Incident into a canonical Master Incident.
   */
  async mergeMasterIncidents(
    { canonicalIncidentId, duplicateIncidentId, mergeReason = '', confirmResolvedOverride = false },
    currentUser
  ) {
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' || !currentUser?.uid) {
      return {
        success: false,
        error: 'Only Administrators may merge Master Emergency Incidents.',
      }
    }
    if (!canonicalIncidentId || !duplicateIncidentId || canonicalIncidentId === duplicateIncidentId) {
      return {
        success: false,
        error: 'Select two distinct Master Incidents to merge.',
      }
    }

    const backendRes = await callEmergencyBackendApi('mergeMasterIncidents', {
      canonicalIncidentId,
      duplicateIncidentId,
      mergeReason,
      confirmResolvedOverride,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }

    const logId = generateEmergencyAuditLogId()
    try {
      const outcome = await runTransaction(db, async (tx) => {
        const canonicalRef = getEmergencyIncidentDocRef(db, canonicalIncidentId)
        const duplicateRef = getEmergencyIncidentDocRef(db, duplicateIncidentId)
        const [canonicalSnap, duplicateSnap] = await Promise.all([
          tx.get(canonicalRef),
          tx.get(duplicateRef),
        ])

        if (!canonicalSnap.exists()) throw new Error(`Canonical incident ${canonicalIncidentId} not found.`)
        if (!duplicateSnap.exists()) throw new Error(`Duplicate incident ${duplicateIncidentId} not found.`)

        const canonical = canonicalSnap.data()
        const duplicate = duplicateSnap.data()

        if (canonical.mergedInto) {
          throw new Error(`Canonical incident ${canonicalIncidentId} is already merged into ${canonical.mergedInto}.`)
        }
        if (duplicate.mergedInto) {
          throw new Error(`Incident ${duplicateIncidentId} is already merged into ${duplicate.mergedInto}.`)
        }

        const involvesResolved =
          TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(canonical.status) ||
          TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(duplicate.status)
        if (involvesResolved && !confirmResolvedOverride) {
          throw new Error(
            'Merging a resolved, closed, or cancelled incident requires explicit Admin override confirmation.'
          )
        }

        const duplicateReportIds = Array.isArray(duplicate.linkedReportIds)
          ? duplicate.linkedReportIds
          : []
        const reportSnaps = await Promise.all(
          duplicateReportIds.map((rId) => tx.get(getEmergencyReportDocRef(db, rId)))
        )

        const mergedReportIds = sanitizeStringList(
          [...(canonical.linkedReportIds || []), ...duplicateReportIds],
          200,
          64
        )
        const mergedEvidence = sanitizeStringList(
          [...(canonical.evidenceReferences || []), ...(duplicate.evidenceReferences || [])],
          50,
          300
        )
        const mergedTimestamps = [
          ...(Array.isArray(canonical.originalReportTimestamps) ? canonical.originalReportTimestamps : []),
          ...(Array.isArray(duplicate.originalReportTimestamps) ? duplicate.originalReportTimestamps : []),
        ].slice(0, 200)
        const mergedOfficers = sanitizeStringList(
          [...(canonical.assignedOfficers || []), ...(duplicate.assignedOfficers || [])],
          50,
          128
        )
        const mergedTeams = sanitizeStringList(
          [...(canonical.assignedTeams || []), ...(duplicate.assignedTeams || [])],
          20,
          100
        )
        const mergedFromIds = sanitizeStringList(
          [...(canonical.mergedFromIncidentIds || []), duplicateIncidentId],
          50,
          64
        )
        const nextPriority = resolveNonDowngradingPriority(canonical.priority, duplicate.priority)

        tx.update(canonicalRef, {
          linkedReportIds: mergedReportIds,
          totalReports: mergedReportIds.length,
          evidenceReferences: mergedEvidence,
          originalReportTimestamps: mergedTimestamps,
          assignedOfficers: mergedOfficers,
          assignedTeams: mergedTeams,
          mergedFromIncidentIds: mergedFromIds,
          priority: nextPriority,
          updatedAt: serverTimestamp(),
        })

        tx.update(duplicateRef, {
          mergedInto: canonicalIncidentId,
          mergedBy: currentUser.uid,
          mergedAt: serverTimestamp(),
          mergeReason:
            String(mergeReason || '').trim().slice(0, 500) ||
            `Merged into canonical incident ${canonicalIncidentId}`,
          linkedReportIds: [],
          totalReports: 0,
          status: TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(duplicate.status)
            ? duplicate.status
            : EMERGENCY_STATUS.CANCELLED,
          updatedAt: serverTimestamp(),
        })

        for (let i = 0; i < duplicateReportIds.length; i += 1) {
          if (reportSnaps[i]?.exists()) {
            tx.update(getEmergencyReportDocRef(db, duplicateReportIds[i]), {
              incidentId: canonicalIncidentId,
              incidentStatus: canonical.status || EMERGENCY_STATUS.REPORTED,
              linkedBy: currentUser.uid,
              linkedAt: serverTimestamp(),
              duplicateMatchStatus: DUPLICATE_MATCH_STATUS.MANUAL_LINKED,
              reviewedBy: currentUser.uid,
              reviewedAt: serverTimestamp(),
            })
          }
        }

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: canonicalIncidentId,
            action: EMERGENCY_AUDIT_ACTIONS.INCIDENT_MERGED,
            performedBy: currentUser.uid,
            performedByRole: 'admin',
            previousValue: `duplicateId=${duplicateIncidentId}; duplicateReports=${duplicateReportIds.length}`,
            newValue: `canonicalId=${canonicalIncidentId}; totalReports=${mergedReportIds.length}; priority=${nextPriority}`,
          })
        )

        return {
          canonicalIncidentId,
          duplicateIncidentId,
          movedReportCount: duplicateReportIds.length,
          totalReports: mergedReportIds.length,
          priority: nextPriority,
        }
      })

      return {
        success: true,
        data: outcome,
        message: `Merged ${duplicateIncidentId} into ${canonicalIncidentId} (${outcome.totalReports} total reports).`,
      }
    } catch (err) {
      return {
        success: false,
        error: err?.message || 'Failed to merge Master Incidents.',
      }
    }
  },

  /**
   * Step 4 Admin Action: Unlink or move an incorrectly linked Citizen Report to
   * another Master Incident or a new separate Master Incident.
   */
  async relinkEmergencyReport(
    { reportId, targetIncidentId = '', createNewIncident = false, reason = '' },
    currentUser
  ) {
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' || !currentUser?.uid) {
      return {
        success: false,
        error: 'Only Administrators may unlink or relink citizen reports.',
      }
    }
    if (!reportId || (!createNewIncident && !targetIncidentId)) {
      return {
        success: false,
        error: 'reportId and either targetIncidentId or createNewIncident are required.',
      }
    }

    const backendRes = await callEmergencyBackendApi('relinkEmergencyReport', {
      reportId,
      targetIncidentId,
      createNewIncident,
      reason,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }

    const logId = generateEmergencyAuditLogId()
    try {
      const outcome = await runTransaction(db, async (tx) => {
        const reportRef = getEmergencyReportDocRef(db, reportId)
        const reportSnap = await tx.get(reportRef)
        if (!reportSnap.exists()) throw new Error(`Emergency report ${reportId} not found.`)
        const reportData = reportSnap.data()
        const oldIncidentId = reportData.incidentId || null

        if (!createNewIncident && oldIncidentId === targetIncidentId) {
          throw new Error(`Report ${reportId} is already linked to ${targetIncidentId}.`)
        }

        const oldIncRef = oldIncidentId ? getEmergencyIncidentDocRef(db, oldIncidentId) : null
        const oldIncSnap = oldIncRef ? await tx.get(oldIncRef) : null

        const destIncidentId = createNewIncident ? generateMasterIncidentId() : targetIncidentId
        const destIncRef = getEmergencyIncidentDocRef(db, destIncidentId)
        const destIncSnap = createNewIncident ? null : await tx.get(destIncRef)

        if (!createNewIncident) {
          if (!destIncSnap.exists()) {
            throw new Error(`Target Master Incident ${destIncidentId} not found.`)
          }
          if (destIncSnap.data().mergedInto) {
            throw new Error(
              `Target Master Incident ${destIncidentId} is already merged into ${destIncSnap.data().mergedInto}.`
            )
          }
        }

        if (oldIncSnap?.exists() && oldIncRef) {
          const oldData = oldIncSnap.data()
          const remaining = (Array.isArray(oldData.linkedReportIds)
            ? oldData.linkedReportIds
            : []
          ).filter((id) => id !== reportId)
          tx.update(oldIncRef, {
            linkedReportIds: remaining,
            totalReports: remaining.length,
            updatedAt: serverTimestamp(),
          })
        }

        let destStatus = EMERGENCY_STATUS.REPORTED
        if (createNewIncident) {
          const title = `${reportData.incidentType || 'Emergency'} — ${reportData.address || 'Reported Location'}`.slice(0, 160)
          tx.set(destIncRef, {
            incidentId: destIncidentId,
            incidentType: reportData.incidentType || 'Other Emergency',
            title: title.length >= 4 ? title : 'Emergency Incident',
            description: reportData.description || 'Citizen emergency report.',
            priority: reportData.priority || 'medium',
            status: EMERGENCY_STATUS.REPORTED,
            latitude: Number(reportData.latitude),
            longitude: Number(reportData.longitude),
            address: reportData.address || 'Reported Location',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            firstReportedAt: serverTimestamp(),
            totalReports: 1,
            linkedReportIds: [reportId],
            evidenceReferences: Array.isArray(reportData.imageReferences) ? reportData.imageReferences : [],
            assignedOfficers: [],
            assignedTeams: [],
            verifiedBy: null,
            resolutionDetails: '',
            mergedInto: null,
            mergedFromIncidentIds: [],
            duplicateReviewCount: 0,
          })
        } else {
          const destData = destIncSnap.data()
          destStatus = destData.status || EMERGENCY_STATUS.REPORTED
          const nextLinked = sanitizeStringList(
            [...(destData.linkedReportIds || []), reportId],
            200,
            64
          )
          const mergedEvidence = sanitizeStringList(
            [...(destData.evidenceReferences || []), ...(reportData.imageReferences || [])],
            50,
            300
          )
          tx.update(destIncRef, {
            linkedReportIds: nextLinked,
            totalReports: nextLinked.length,
            evidenceReferences: mergedEvidence,
            priority: resolveNonDowngradingPriority(destData.priority, reportData.priority || 'medium'),
            updatedAt: serverTimestamp(),
          })
        }

        tx.update(reportRef, {
          incidentId: destIncidentId,
          incidentStatus: destStatus,
          linkedAt: serverTimestamp(),
          linkedBy: currentUser.uid,
          duplicateMatchStatus: createNewIncident
            ? DUPLICATE_MATCH_STATUS.SEPARATE_INCIDENT
            : DUPLICATE_MATCH_STATUS.MANUAL_LINKED,
          reviewedBy: currentUser.uid,
          reviewedAt: serverTimestamp(),
          reviewNotes: String(reason || '').trim().slice(0, 500),
        })

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: destIncidentId,
            action: createNewIncident
              ? EMERGENCY_AUDIT_ACTIONS.REPORT_UNLINKED
              : EMERGENCY_AUDIT_ACTIONS.REPORT_RELINKED,
            performedBy: currentUser.uid,
            performedByRole: 'admin',
            previousValue: `reportId=${reportId}; oldIncidentId=${oldIncidentId || 'none'}`,
            newValue: `newIncidentId=${destIncidentId}; reason=${String(reason || 'Admin correction').slice(0, 200)}`,
          })
        )

        return {
          reportId,
          previousIncidentId: oldIncidentId,
          newIncidentId: destIncidentId,
          createdNewIncident: createNewIncident,
        }
      })

      return {
        success: true,
        data: outcome,
        message: createNewIncident
          ? `Report ${reportId} separated into new Master Incident ${outcome.newIncidentId}.`
          : `Report ${reportId} moved to Master Incident ${outcome.newIncidentId}.`,
      }
    } catch (err) {
      return {
        success: false,
        error: err?.message || 'Failed to unlink or relink report.',
      }
    }
  },

  /**
   * Admin-only on-demand duplicate scan across active Master Incidents.
   * Useful when citizen reports were submitted in Spark-only fallback mode
   * (without server-side Admin SDK) so Admins can still surface possible
   * duplicates in the Duplicate Review Queue.
   */
  async scanActiveReportsForDuplicates(currentUser) {
    const db = getFirebaseDb()
    const actorRole = resolveActorRole(currentUser)
    if (!db || actorRole !== 'admin' || !currentUser?.uid) {
      return { success: false, error: 'Only Administrators can run duplicate scans.' }
    }

    const [incidents, reports] = await Promise.all([
      this.getIncidents(currentUser),
      this.getAllEmergencyReports(currentUser),
    ])

    const activeIncidents = incidents.filter(
      (inc) => !inc.mergedInto && ACTIVE_EMERGENCY_STATUSES.includes(inc.status)
    )
    let flaggedCount = 0

    for (const report of reports) {
      if (
        report.reviewedBy ||
        report.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE ||
        report.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.AUTO_LINKED ||
        report.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.CONFIRMED_MATCH ||
        report.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.REJECTED_MATCH ||
        report.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.SEPARATE_INCIDENT
      ) {
        continue
      }

      const otherActive = activeIncidents.filter((inc) => inc.incidentId !== report.incidentId)
      if (!otherActive.length) continue

      const detection = detectDuplicateEmergency(report, otherActive)
      if (
        detection.confidence === DUPLICATE_CONFIDENCE.HIGH ||
        detection.confidence === DUPLICATE_CONFIDENCE.MEDIUM
      ) {
        const batch = writeBatch(db)
        batch.update(getEmergencyReportDocRef(db, report.reportId || report.id), {
          duplicateMatchStatus: DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE,
          duplicateConfidence: detection.confidence,
          duplicateScore: detection.bestMatch?.score ?? 0,
          duplicateReasons: detection.reasons.slice(0, 10),
          candidateIncidentIds: detection.candidates.map((c) => c.incidentId).slice(0, 10),
          candidateMatches: detection.candidates.slice(0, 5).map((c) => ({
            incidentId: c.incidentId,
            incidentType: c.incidentType,
            incidentTitle: String(c.incidentTitle || '').slice(0, 120),
            incidentAddress: String(c.incidentAddress || '').slice(0, 160),
            incidentStatus: c.incidentStatus,
            incidentPriority: c.incidentPriority,
            distanceMeters: c.distanceMeters,
            timeDiffMinutes: c.timeDiffMinutes,
            score: c.score,
            reasons: c.reasons.slice(0, 5),
          })),
        })
        const logId = generateEmergencyAuditLogId()
        batch.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: report.incidentId || null,
            action: EMERGENCY_AUDIT_ACTIONS.DUPLICATE_FLAGGED_FOR_REVIEW,
            performedBy: currentUser.uid,
            performedByRole: 'admin',
            previousValue: `reportId=${report.reportId}`,
            newValue: `confidence=${detection.confidence}; candidates=${detection.candidates.map((c) => c.incidentId).join(',')}`,
          })
        )
        await batch.commit()
        flaggedCount += 1
      }
    }

    return {
      success: true,
      data: { flaggedCount },
      message:
        flaggedCount > 0
          ? `Duplicate scan flagged ${flaggedCount} report(s) for Admin review.`
          : 'Duplicate scan complete — no new unreviewed duplicates detected.',
    }
  },

  /**
   * Transitions a Master Incident's status with strict state-machine and role checks,
   * and propagates authorized status updates to linked citizen reports.
   */
  async updateIncidentStatus(incidentId, nextStatus, { resolutionDetails, responseSummary } = {}, currentUser) {
    const db = getFirebaseDb()
    if (!db) {
      return { success: false, error: 'Cloud Firestore is not configured.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (!actorRole || actorRole === 'citizen' || !currentUser?.uid) {
      return {
        success: false,
        error: 'Citizens are not permitted to modify Master Incident statuses.',
      }
    }

    const incidentRef = getEmergencyIncidentDocRef(db, incidentId)
    const logId = generateEmergencyAuditLogId()
    const logRef = getEmergencyAuditLogDocRef(db, logId)

    const outcome = await runTransaction(db, async (tx) => {
      const snap = await tx.get(incidentRef)
      if (!snap.exists()) {
        throw new Error(`Master Incident ${incidentId} was not found.`)
      }
      const data = snap.data()

      if (
        actorRole === 'office' &&
        (!Array.isArray(data.assignedOfficers) ||
          !data.assignedOfficers.includes(currentUser.uid))
      ) {
        throw new Error('Only officers assigned to this incident may update its field status.')
      }

      if (!canTransitionEmergencyStatus(data.status, nextStatus, actorRole)) {
        throw new Error(
          `Status transition ${data.status} -> ${nextStatus} is not permitted for role ${actorRole}.`
        )
      }

      const updates = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      }
      if (actorRole === 'admin' && nextStatus === EMERGENCY_STATUS.VERIFIED) {
        updates.verifiedBy = currentUser.uid
      }
      if (typeof resolutionDetails === 'string' && resolutionDetails.trim()) {
        updates.resolutionDetails = resolutionDetails.trim().slice(0, 1500)
      }

      tx.update(incidentRef, updates)
      tx.set(
        logRef,
        buildAuditLogRecord({
          logId,
          incidentId,
          action: EMERGENCY_AUDIT_ACTIONS.STATUS_UPDATED,
          performedBy: currentUser.uid,
          performedByRole: actorRole,
          previousValue: data.status,
          newValue: nextStatus,
        })
      )

      return {
        previousStatus: data.status,
        nextStatus,
        linkedReportIds: Array.isArray(data.linkedReportIds) ? data.linkedReportIds : [],
      }
    })

    if (outcome.linkedReportIds.length > 0) {
      try {
        const syncBatch = writeBatch(db)
        const reportUpdate = {
          incidentStatus: nextStatus,
          statusUpdatedAt: serverTimestamp(),
        }
        if (actorRole === 'admin' && nextStatus === EMERGENCY_STATUS.VERIFIED) {
          reportUpdate.verificationStatus = 'VERIFIED'
        }
        const cleanSummary = String(responseSummary || resolutionDetails || '').trim().slice(0, 500)
        if (cleanSummary) {
          reportUpdate.responseSummary = cleanSummary
        }
        for (const rptId of outcome.linkedReportIds.slice(0, 200)) {
          syncBatch.update(getEmergencyReportDocRef(db, rptId), reportUpdate)
        }
        await syncBatch.commit()
      } catch {
        // Non-blocking sync; Master Incident transaction already committed
      }
    }

    return {
      success: true,
      data: { previousStatus: outcome.previousStatus, nextStatus: outcome.nextStatus },
      message: `Incident ${incidentId} transitioned from ${outcome.previousStatus} to ${outcome.nextStatus}.`,
    }
  },

  async getIncidents(currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (isDispatchSupervisor(currentUser)) {
      const snap = await getDocs(
        query(getEmergencyIncidentsCollection(db), orderBy('createdAt', 'desc'))
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }
    if (actorRole === 'office') {
      try {
        const snap = await getDocs(
          query(
            getEmergencyIncidentsCollection(db),
            where('assignedOfficers', 'array-contains', currentUser.uid),
            orderBy('updatedAt', 'desc')
          )
        )
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      } catch {
        const snap = await getDocs(
          query(
            getEmergencyIncidentsCollection(db),
            where('assignedOfficers', 'array-contains', currentUser.uid)
          )
        )
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      }
    }
    return []
  },

  // ==========================================================================
  // Step 5: Officer Availability, Dispatch Assignments & Workload Management
  // ==========================================================================

  async getAllAssignments(currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid || !isDispatchSupervisor(currentUser)) return []
    try {
      const snap = await getDocs(
        query(getEmergencyAssignmentsCollection(db), orderBy('offeredAt', 'desc'))
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const snap = await getDocs(getEmergencyAssignmentsCollection(db))
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }
  },

  async getAssignmentsForIncident(incidentId, currentUser) {
    const db = getFirebaseDb()
    if (!db || !incidentId || !currentUser?.uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' && actorRole !== 'office') return []
    try {
      const snap = await getDocs(
        query(
          getEmergencyAssignmentsCollection(db),
          where('incidentId', '==', incidentId),
          orderBy('offeredAt', 'desc')
        )
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const snap = await getDocs(
        query(getEmergencyAssignmentsCollection(db), where('incidentId', '==', incidentId))
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }
  },

  async getOfficerAssignments(currentUser) {
    const db = getFirebaseDb()
    const uid = String(currentUser?.uid || currentUser?.id || '').trim()
    if (!db || !uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'office' && actorRole !== 'admin') return []
    try {
      const snap = await getDocs(
        query(
          getEmergencyAssignmentsCollection(db),
          where('officerId', '==', uid),
          orderBy('offeredAt', 'desc')
        )
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const snap = await getDocs(
        query(getEmergencyAssignmentsCollection(db), where('officerId', '==', uid))
      )
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const aMs = a.offeredAt?.toMillis ? a.offeredAt.toMillis() : Date.parse(a.offeredAt || 0) || 0
          const bMs = b.offeredAt?.toMillis ? b.offeredAt.toMillis() : Date.parse(b.offeredAt || 0) || 0
          return bMs - aMs
        })
    }
  },

  /**
   * Updates an officer's availability status (self-service for officers, or
   * supervisor/admin update including configurable maxEmergencyWorkload).
   * If an assigned officer switches to OFF_DUTY or UNAVAILABLE, active ACCEPTED
   * assignments are flagged REASSIGNMENT_REQUIRED without deleting history.
   */
  async updateOfficerAvailability(
    {
      officerId = '',
      availabilityStatus,
      availabilityNote = '',
      maxEmergencyWorkload = undefined,
      currentLatitude = undefined,
      currentLongitude = undefined,
    } = {},
    currentUser = null
  ) {
    const actorRole = resolveActorRole(currentUser)
    const actorUid = String(currentUser?.uid || currentUser?.id || '').trim()
    if (!actorUid || (actorRole !== 'admin' && actorRole !== 'office')) {
      return { success: false, error: 'Only authenticated officials or administrators may update availability.' }
    }
    const targetOfficerId = String(officerId || actorUid).trim()
    const isSupervisor = isDispatchSupervisor(currentUser)
    if (!isSupervisor && targetOfficerId !== actorUid) {
      return { success: false, error: 'Officers may only update their own availability status.' }
    }

    const nextStatus = String(availabilityStatus || '').trim().toUpperCase()
    if (!OFFICER_AVAILABILITY_STATUS_LIST.includes(nextStatus)) {
      return {
        success: false,
        error: `Invalid availability status. Allowed: ${OFFICER_AVAILABILITY_STATUS_LIST.join(', ')}.`,
      }
    }

    if (maxEmergencyWorkload !== undefined && maxEmergencyWorkload !== null && !isSupervisor) {
      return { success: false, error: 'Only Administrators or Department Managers may configure workload limits.' }
    }

    const backendRes = await callEmergencyBackendApi('updateOfficerAvailability', {
      officerId: targetOfficerId,
      availabilityStatus: nextStatus,
      availabilityNote,
      maxEmergencyWorkload,
      currentLatitude,
      currentLongitude,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    // Spark-compatible Firestore transaction fallback
    const db = getFirebaseDb()
    if (!db) return { success: false, error: 'Cloud Firestore is not configured.' }

    try {
      const profileRef = await resolveOfficerProfileRef(db, targetOfficerId)
      if (!profileRef) {
        return { success: false, error: 'Officer profile was not found in Official Management.' }
      }

      const activeAcceptedSnap = await getDocs(
        query(
          getEmergencyAssignmentsCollection(db),
          where('officerId', '==', targetOfficerId),
          where('status', '==', ASSIGNMENT_STATUS.ACCEPTED)
        )
      )
      const activeAssignmentRefs = activeAcceptedSnap.docs.map((d) => d.ref)

      const logId = generateEmergencyAuditLogId()
      const outcome = await runTransaction(db, async (tx) => {
        const profileSnap = await tx.get(profileRef)
        if (!profileSnap.exists()) throw new Error('Officer profile not found.')
        const officerData = profileSnap.data()

        const assignmentSnaps = await Promise.all(activeAssignmentRefs.map((ref) => tx.get(ref)))
        const previousStatus = String(officerData.availabilityStatus || OFFICER_AVAILABILITY_STATUS.UNAVAILABLE)

        const profileUpdates = {
          availabilityStatus: nextStatus,
          availabilityUpdatedAt: serverTimestamp(),
          availabilityNote: String(availabilityNote || '').trim().slice(0, 200),
          updatedAt: serverTimestamp(),
        }

        if (isSupervisor && maxEmergencyWorkload !== undefined && maxEmergencyWorkload !== null) {
          const parsedMax = Number(maxEmergencyWorkload)
          if (!Number.isInteger(parsedMax) || parsedMax < MIN_OFFICER_WORKLOAD_LIMIT || parsedMax > MAX_OFFICER_WORKLOAD_LIMIT) {
            throw new Error(
              `Workload limit must be an integer between ${MIN_OFFICER_WORKLOAD_LIMIT} and ${MAX_OFFICER_WORKLOAD_LIMIT}.`
            )
          }
          profileUpdates.maxEmergencyWorkload = parsedMax
        }

        if (currentLatitude !== undefined && currentLongitude !== undefined && currentLatitude !== '' && currentLongitude !== '') {
          const lat = Number(currentLatitude)
          const lng = Number(currentLongitude)
          if (!isValidGeoCoordinates(lat, lng)) {
            throw new Error('Invalid officer coordinates provided.')
          }
          profileUpdates.currentLatitude = lat
          profileUpdates.currentLongitude = lng
        }

        tx.update(profileRef, profileUpdates)

        const flaggedAssignments = []
        if (
          isSupervisor &&
          (nextStatus === OFFICER_AVAILABILITY_STATUS.OFF_DUTY ||
            nextStatus === OFFICER_AVAILABILITY_STATUS.UNAVAILABLE) &&
          assignmentSnaps.length > 0
        ) {
          for (const aSnap of assignmentSnaps) {
            if (!aSnap.exists()) continue
            const aData = aSnap.data()
            if (aData.status !== ASSIGNMENT_STATUS.ACCEPTED) continue
            tx.update(aSnap.ref, {
              status: ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
              reassignmentReason: `Officer switched availability to ${nextStatus}`,
              updatedAt: serverTimestamp(),
            })
            if (aData.incidentId) {
              tx.update(getEmergencyIncidentDocRef(db, aData.incidentId), {
                reassignmentRequired: true,
                leadOfficerId: null,
                updatedAt: serverTimestamp(),
              })
            }
            flaggedAssignments.push(aData.assignmentId || aSnap.id)
          }
        }

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: null,
            action: EMERGENCY_AUDIT_ACTIONS.OFFICER_AVAILABILITY_UPDATED,
            performedBy: actorUid,
            performedByRole: actorRole,
            previousValue: `officerId=${targetOfficerId}; availability=${previousStatus}`,
            newValue: `availability=${nextStatus}; flaggedReassignments=${flaggedAssignments.length}`,
          })
        )

        return {
          officerId: targetOfficerId,
          previousStatus,
          availabilityStatus: nextStatus,
          flaggedAssignments,
        }
      })

      return {
        success: true,
        data: outcome,
        message:
          outcome.flaggedAssignments.length > 0
            ? `Availability updated to ${nextStatus}. ${outcome.flaggedAssignments.length} active assignment(s) flagged for supervisor reassignment.`
            : `Availability updated to ${nextStatus}.`,
      }
    } catch (err) {
      return { success: false, error: err?.message || 'Failed to update officer availability.' }
    }
  },

  /**
   * Admin / Department Manager creates a manual assignment offer for an eligible officer.
   */
  async createEmergencyAssignment(
    {
      incidentId,
      officerId,
      assignedRole = 'Lead Traffic Officer',
      overrideWorkloadLimit = false,
      overrideReason = '',
      idempotencyKey = '',
    } = {},
    currentUser = null
  ) {
    if (!isDispatchSupervisor(currentUser) || !currentUser?.uid) {
      return { success: false, error: 'Only Administrators or Department Managers may assign officers.' }
    }
    if (!incidentId || !officerId) {
      return { success: false, error: 'incidentId and officerId are required.' }
    }
    if (!EMERGENCY_RESPONSE_ROLE_LIST.includes(assignedRole)) {
      return { success: false, error: `Invalid response role: ${assignedRole}` }
    }
    const cleanOverrideReason = String(overrideReason || '').trim().slice(0, 400)
    if (overrideWorkloadLimit && cleanOverrideReason.length < 5) {
      return {
        success: false,
        error: 'A supervisor override reason (at least 5 characters) is mandatory when overriding workload capacity.',
      }
    }

    const backendRes = await callEmergencyBackendApi('createEmergencyAssignment', {
      incidentId,
      officerId,
      assignedRole,
      overrideWorkloadLimit,
      overrideReason: cleanOverrideReason,
      idempotencyKey,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    const db = getFirebaseDb()
    if (!db) return { success: false, error: 'Cloud Firestore is not configured.' }

    try {
      const [profileRef, allAssignmentsSnap] = await Promise.all([
        resolveOfficerProfileRef(db, officerId),
        getDocs(getEmergencyAssignmentsCollection(db)),
      ])
      if (!profileRef) {
        return { success: false, error: 'Selected officer profile was not found.' }
      }
      const allAssignments = allAssignmentsSnap.docs.map((d) => ({ id: d.id, ...d.data() }))

      const assignmentId = generateEmergencyAssignmentId()
      const logId = generateEmergencyAuditLogId()
      const actorRole = resolveActorRole(currentUser)
      const roleSpec = EMERGENCY_RESPONSE_ROLE_MAP[assignedRole]

      const outcome = await runTransaction(db, async (tx) => {
        const incidentRef = getEmergencyIncidentDocRef(db, incidentId)
        const [incSnap, officerSnap] = await Promise.all([
          tx.get(incidentRef),
          tx.get(profileRef),
        ])
        if (!incSnap.exists()) throw new Error(`Master Incident ${incidentId} not found.`)
        if (!officerSnap.exists()) throw new Error('Officer profile not found.')

        const incData = incSnap.data()
        const officerData = { uid: officerId, ...officerSnap.data() }

        if (incData.mergedInto) {
          throw new Error(`Incident ${incidentId} was merged into ${incData.mergedInto} and cannot be dispatched.`)
        }
        if (TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(incData.status)) {
          throw new Error(`Cannot assign officers to an incident in ${incData.status} status.`)
        }
        if ([EMERGENCY_STATUS.REPORTED, EMERGENCY_STATUS.UNDER_REVIEW].includes(incData.status)) {
          throw new Error('Incident must be Verified before creating officer assignment offers.')
        }
        if (roleSpec.isLead && incData.leadOfficerId) {
          throw new Error(`Lead Traffic Officer (${incData.leadOfficerId}) is already assigned to ${incidentId}.`)
        }

        const evaluation = evaluateOfficerEligibility(officerData, incData, allAssignments, {
          requiredRole: assignedRole,
          allowWorkloadOverride: Boolean(overrideWorkloadLimit),
        })
        if (!evaluation.eligible) {
          throw new Error(evaluation.blockingReasons.join(' '))
        }

        const assignmentDoc = {
          assignmentId,
          incidentId,
          incidentTitle: String(incData.title || incData.incidentType || '').slice(0, 160),
          incidentType: String(incData.incidentType || '').slice(0, 80),
          incidentPriority: String(incData.priority || 'medium').toLowerCase(),
          incidentAddress: String(incData.address || '').slice(0, 300),
          incidentDescription: String(incData.description || '').slice(0, 500),
          linkedReportCount: Number(incData.totalReports || 0),
          incidentTotalReports: Number(incData.totalReports || 0),
          officerId,
          officerName: String(officerData.fullName || officerData.name || 'Traffic Official').slice(0, 100),
          officerEmployeeId: String(officerData.employeeId || officerData.badgeNumber || '').slice(0, 40),
          officerDesignation: String(officerData.designation || 'Traffic Police Officer').slice(0, 80),
          officerDepartment: String(officerData.department || 'Traffic Enforcement').slice(0, 80),
          officerZone: String(officerData.assignedZone || '').slice(0, 120),
          assignedRole,
          isLeadRole: Boolean(roleSpec.isLead),
          status: ASSIGNMENT_STATUS.OFFERED,
          assignedBy: currentUser.uid,
          assignedByName: String(currentUser.fullName || currentUser.name || 'Supervisor').slice(0, 100),
          assignedByRole: actorRole,
          offeredAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          respondedAt: null,
          completedAt: null,
          updatedAt: serverTimestamp(),
          rejectionReason: '',
          cancellationReason: '',
          reassignmentReason: '',
          recommendationScore: evaluation.score,
          recommendationReasons: evaluation.reasons.slice(0, 8),
          workloadOverrideUsed: Boolean(overrideWorkloadLimit && evaluation.requiresWorkloadOverride),
          workloadOverrideReason: overrideWorkloadLimit ? cleanOverrideReason : '',
          overrideWorkloadLimit: Boolean(overrideWorkloadLimit && evaluation.requiresWorkloadOverride),
          overrideReason: overrideWorkloadLimit ? cleanOverrideReason : '',
          idempotencyKey: String(idempotencyKey || '').trim().slice(0, 128),
        }

        const nextOffered = sanitizeStringList(
          [...(incData.offeredOfficerIds || []), officerId],
          50,
          128
        )
        const nextStatus =
          incData.status === EMERGENCY_STATUS.VERIFIED
            ? EMERGENCY_STATUS.PENDING_ASSIGNMENT
            : incData.status

        tx.set(getEmergencyAssignmentDocRef(db, assignmentId), assignmentDoc)
        tx.update(incidentRef, {
          offeredOfficerIds: nextOffered,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        })
        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId,
            action: assignmentDoc.workloadOverrideUsed
              ? EMERGENCY_AUDIT_ACTIONS.WORKLOAD_LIMIT_OVERRIDDEN
              : EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_OFFERED,
            performedBy: currentUser.uid,
            performedByRole: actorRole,
            previousValue: `incidentStatus=${incData.status}`,
            newValue: `assignmentId=${assignmentId}; officerId=${officerId}; role=${assignedRole}`,
          })
        )

        return assignmentDoc
      })

      return {
        success: true,
        data: outcome,
        message: `Assignment offer ${outcome.assignmentId} sent to ${outcome.officerName} (${assignedRole}).`,
      }
    } catch (err) {
      return { success: false, error: err?.message || 'Failed to create assignment offer.' }
    }
  },

  /**
   * Officer accepts an OFFERED assignment. Uses transactional lead-lock on
   * emergencyIncidents/{incidentId} so simultaneous contenders receive a conflict.
   * Acceptance NEVER marks the incident RESOLVED.
   */
  async acceptEmergencyAssignment(assignmentId, currentUser = null) {
    const actorRole = resolveActorRole(currentUser)
    const uid = String(currentUser?.uid || currentUser?.id || '').trim()
    if (!uid || (actorRole !== 'office' && actorRole !== 'admin')) {
      return { success: false, error: 'Only authenticated officers may accept assignments.' }
    }
    if (!assignmentId) {
      return { success: false, error: 'assignmentId is required.' }
    }

    const backendRes = await callEmergencyBackendApi('acceptEmergencyAssignment', { assignmentId })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    const db = getFirebaseDb()
    if (!db) return { success: false, error: 'Cloud Firestore is not configured.' }

    try {
      const [profileRef, officerAssignments] = await Promise.all([
        resolveOfficerProfileRef(db, uid),
        this.getOfficerAssignments(currentUser),
      ])
      const logId = generateEmergencyAuditLogId()

      const outcome = await runTransaction(db, async (tx) => {
        const asnRef = getEmergencyAssignmentDocRef(db, assignmentId)
        const asnSnap = await tx.get(asnRef)
        if (!asnSnap.exists()) throw new Error(`Assignment ${assignmentId} not found.`)
        const asnData = asnSnap.data()

        if (asnData.officerId !== uid) {
          throw new Error('You may only accept assignments offered to your own account.')
        }
        if (asnData.status === ASSIGNMENT_STATUS.ACCEPTED) {
          return { assignmentId, incidentId: asnData.incidentId, idempotent: true }
        }
        if (asnData.status !== ASSIGNMENT_STATUS.OFFERED) {
          throw new Error(`Assignment ${assignmentId} is in ${asnData.status} status and cannot be accepted.`)
        }

        const incidentRef = getEmergencyIncidentDocRef(db, asnData.incidentId)
        const [incSnap, officerSnap] = await Promise.all([
          tx.get(incidentRef),
          profileRef ? tx.get(profileRef) : Promise.resolve(null),
        ])
        if (!incSnap.exists()) throw new Error(`Master Incident ${asnData.incidentId} not found.`)
        const incData = incSnap.data()

        if (TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(incData.status) || incData.mergedInto) {
          throw new Error(`Incident ${asnData.incidentId} is no longer open for dispatch.`)
        }

        if (asnData.isLeadRole && incData.leadOfficerId && incData.leadOfficerId !== uid) {
          const err = new Error('This lead assignment has already been accepted by another officer.')
          err.code = 'ASSIGNMENT_ALREADY_TAKEN'
          throw err
        }

        const officerData = officerSnap?.exists() ? officerSnap.data() : {}
        const activeCount = officerAssignments.filter((a) => a.status === ASSIGNMENT_STATUS.ACCEPTED).length
        const maxWorkload = resolveOfficerMaxWorkload(officerData)
        if (!asnData.workloadOverrideUsed && activeCount >= maxWorkload) {
          throw new Error(`Acceptance blocked: you have reached your active workload limit (${activeCount}/${maxWorkload}).`)
        }

        const nextAssignedOfficers = sanitizeStringList(
          [...(incData.assignedOfficers || []), uid],
          50,
          128
        )
        const nextActiveAssignmentIds = sanitizeStringList(
          [...(incData.activeAssignmentIds || []), assignmentId],
          50,
          64
        )
        const nextIncidentStatus = [
          EMERGENCY_STATUS.VERIFIED,
          EMERGENCY_STATUS.PENDING_ASSIGNMENT,
          EMERGENCY_STATUS.ASSIGNED,
        ].includes(incData.status)
          ? EMERGENCY_STATUS.ACCEPTED
          : incData.status

        tx.update(asnRef, {
          status: ASSIGNMENT_STATUS.ACCEPTED,
          respondedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })

        const incidentUpdates = {
          assignedOfficers: nextAssignedOfficers,
          activeAssignmentIds: nextActiveAssignmentIds,
          status: nextIncidentStatus,
          reassignmentRequired: false,
          updatedAt: serverTimestamp(),
        }
        if (asnData.isLeadRole) {
          incidentUpdates.leadOfficerId = uid
          incidentUpdates.leadAssignmentId = assignmentId
        }
        tx.update(incidentRef, incidentUpdates)

        if (profileRef && officerSnap?.exists()) {
          const newActiveCount = activeCount + 1
          tx.update(profileRef, {
            availabilityStatus:
              newActiveCount >= maxWorkload
                ? OFFICER_AVAILABILITY_STATUS.BUSY
                : officerData.availabilityStatus || OFFICER_AVAILABILITY_STATUS.ON_DUTY,
            availabilityUpdatedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        }

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: asnData.incidentId,
            action: EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_ACCEPTED,
            performedBy: uid,
            performedByRole: actorRole,
            previousValue: `assignmentStatus=OFFERED; incidentStatus=${incData.status}`,
            newValue: `assignmentId=${assignmentId}; role=${asnData.assignedRole}; incidentStatus=${nextIncidentStatus}`,
          })
        )

        return {
          assignmentId,
          incidentId: asnData.incidentId,
          incidentStatus: nextIncidentStatus,
          idempotent: false,
        }
      })

      return {
        success: true,
        data: outcome,
        message: outcome.idempotent
          ? `Assignment ${assignmentId} was already accepted.`
          : `Accepted assignment ${assignmentId} for incident ${outcome.incidentId}.`,
      }
    } catch (err) {
      return {
        success: false,
        code: err?.code || 'ACCEPT_FAILED',
        error: err?.message || 'Failed to accept assignment.',
      }
    }
  },

  /**
   * Officer rejects an OFFERED assignment with a mandatory rejection reason.
   * Preserves assignment history and keeps the incident open for reassignment.
   */
  async rejectEmergencyAssignment(assignmentId, rejectionReason, currentUser = null) {
    const actorRole = resolveActorRole(currentUser)
    const uid = String(currentUser?.uid || currentUser?.id || '').trim()
    if (!uid || (actorRole !== 'office' && actorRole !== 'admin')) {
      return { success: false, error: 'Only authenticated officers may reject assignments.' }
    }
    const cleanReason = String(rejectionReason || '').trim().slice(0, 500)
    if (cleanReason.length < 5) {
      return { success: false, error: 'Please provide a rejection reason (at least 5 characters).' }
    }

    const backendRes = await callEmergencyBackendApi('rejectEmergencyAssignment', {
      assignmentId,
      rejectionReason: cleanReason,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    const db = getFirebaseDb()
    if (!db) return { success: false, error: 'Cloud Firestore is not configured.' }

    try {
      const logId = generateEmergencyAuditLogId()
      const outcome = await runTransaction(db, async (tx) => {
        const asnRef = getEmergencyAssignmentDocRef(db, assignmentId)
        const asnSnap = await tx.get(asnRef)
        if (!asnSnap.exists()) throw new Error(`Assignment ${assignmentId} not found.`)
        const asnData = asnSnap.data()

        if (asnData.officerId !== uid) {
          throw new Error('You may only reject assignments offered to your own account.')
        }
        if (asnData.status !== ASSIGNMENT_STATUS.OFFERED) {
          throw new Error(`Assignment ${assignmentId} is in ${asnData.status} status and cannot be rejected.`)
        }

        const incidentRef = getEmergencyIncidentDocRef(db, asnData.incidentId)
        const incSnap = await tx.get(incidentRef)

        tx.update(asnRef, {
          status: ASSIGNMENT_STATUS.REJECTED,
          rejectionReason: cleanReason,
          respondedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })

        if (incSnap.exists()) {
          const incData = incSnap.data() || {}
          const nextOffered = (incData.offeredOfficerIds || []).filter((id) => id !== uid)
          const incPatch = {
            offeredOfficerIds: nextOffered,
            reassignmentRequired: true,
            updatedAt: serverTimestamp(),
          }
          if (incData.status === EMERGENCY_STATUS.ASSIGNED) {
            incPatch.status = EMERGENCY_STATUS.PENDING_ASSIGNMENT
          }
          tx.update(incidentRef, incPatch)
        }

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: asnData.incidentId,
            action: EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_REJECTED,
            performedBy: uid,
            performedByRole: actorRole,
            previousValue: 'assignmentStatus=OFFERED',
            newValue: `assignmentId=${assignmentId}; reason=${cleanReason.slice(0, 200)}`,
          })
        )

        return { assignmentId, incidentId: asnData.incidentId, status: ASSIGNMENT_STATUS.REJECTED }
      })

      return {
        success: true,
        data: outcome,
        message: `Assignment ${assignmentId} rejected. Incident ${outcome.incidentId} remains open in the Dispatch Center.`,
      }
    } catch (err) {
      return { success: false, error: err?.message || 'Failed to reject assignment.' }
    }
  },

  /**
   * Supervisor / Admin transitions an assignment to CANCELLED, REASSIGNMENT_REQUIRED, or COMPLETED.
   * Preserves complete history and releases lead-lock when cancelling/reassigning a lead.
   */
  async updateAssignmentLifecycle(assignmentId, nextStatus, reason = '', currentUser = null) {
    if (!isDispatchSupervisor(currentUser) || !currentUser?.uid) {
      return { success: false, error: 'Only Administrators or Department Managers may update assignment lifecycle.' }
    }
    const targetStatus = String(nextStatus || '').trim().toUpperCase()
    const cleanReason = String(reason || '').trim().slice(0, 500)

    const backendRes = await callEmergencyBackendApi('updateAssignmentLifecycle', {
      assignmentId,
      nextStatus: targetStatus,
      reason: cleanReason,
    })
    if (!backendRes.fallback) {
      return backendRes.body
    }

    const db = getFirebaseDb()
    if (!db) return { success: false, error: 'Cloud Firestore is not configured.' }

    try {
      const logId = generateEmergencyAuditLogId()
      const actorRole = resolveActorRole(currentUser)
      const outcome = await runTransaction(db, async (tx) => {
        const asnRef = getEmergencyAssignmentDocRef(db, assignmentId)
        const asnSnap = await tx.get(asnRef)
        if (!asnSnap.exists()) throw new Error(`Assignment ${assignmentId} not found.`)
        const asnData = asnSnap.data()

        if (!canTransitionAssignmentStatus(asnData.status, targetStatus)) {
          throw new Error(`Transition ${asnData.status} -> ${targetStatus} is not permitted.`)
        }

        const incidentRef = getEmergencyIncidentDocRef(db, asnData.incidentId)
        const incSnap = await tx.get(incidentRef)

        const asnUpdates = {
          status: targetStatus,
          updatedAt: serverTimestamp(),
        }
        if (targetStatus === ASSIGNMENT_STATUS.CANCELLED) {
          asnUpdates.cancellationReason = cleanReason || 'Cancelled by supervisor'
        } else if (targetStatus === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED) {
          asnUpdates.reassignmentReason = cleanReason || 'Flagged for reassignment by supervisor'
        } else if (targetStatus === ASSIGNMENT_STATUS.COMPLETED) {
          asnUpdates.completedAt = serverTimestamp()
        }
        tx.update(asnRef, asnUpdates)

        if (incSnap.exists()) {
          const incData = incSnap.data()
          const nextActiveIds = (incData.activeAssignmentIds || []).filter((id) => id !== assignmentId)
          const nextAssigned = (incData.assignedOfficers || []).filter((id) => id !== asnData.officerId)
          const incUpdates = {
            activeAssignmentIds: nextActiveIds,
            updatedAt: serverTimestamp(),
          }
          if (targetStatus === ASSIGNMENT_STATUS.CANCELLED || targetStatus === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED) {
            incUpdates.assignedOfficers = nextAssigned
            if (incData.leadAssignmentId === assignmentId || incData.leadOfficerId === asnData.officerId) {
              incUpdates.leadOfficerId = null
              incUpdates.leadAssignmentId = null
            }
            if (targetStatus === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED) {
              incUpdates.reassignmentRequired = true
            }
            if (nextAssigned.length === 0 && !TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(incData.status)) {
              incUpdates.status = EMERGENCY_STATUS.PENDING_ASSIGNMENT
            }
          }
          tx.update(incidentRef, incUpdates)
        }

        const auditAction =
          targetStatus === ASSIGNMENT_STATUS.CANCELLED
            ? EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_CANCELLED
            : targetStatus === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED
              ? EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_REASSIGNMENT_REQUIRED
              : EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_COMPLETED

        tx.set(
          getEmergencyAuditLogDocRef(db, logId),
          buildAuditLogRecord({
            logId,
            incidentId: asnData.incidentId,
            action: auditAction,
            performedBy: currentUser.uid,
            performedByRole: actorRole,
            previousValue: `assignmentStatus=${asnData.status}`,
            newValue: `assignmentId=${assignmentId}; nextStatus=${targetStatus}; reason=${cleanReason.slice(0, 200)}`,
          })
        )

        return { assignmentId, incidentId: asnData.incidentId, status: targetStatus }
      })

      return {
        success: true,
        data: outcome,
        message: `Assignment ${assignmentId} updated to ${targetStatus}.`,
      }
    } catch (err) {
      return { success: false, error: err?.message || 'Failed to update assignment lifecycle.' }
    }
  },

  async getAllEmergencyReports(currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin') return []
    try {
      const snap = await getDocs(
        query(getEmergencyReportsCollection(db), orderBy('submittedAt', 'desc'))
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const snap = await getDocs(getEmergencyReportsCollection(db))
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }
  },

  async getDuplicateReviewQueue(currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin') return []
    try {
      const snap = await getDocs(
        query(
          getEmergencyReportsCollection(db),
          where('duplicateMatchStatus', '==', DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE),
          orderBy('submittedAt', 'desc')
        )
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const all = await this.getAllEmergencyReports(currentUser)
      return all.filter(
        (r) => r.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE
      )
    }
  },

  async getCitizenOwnReports(currentUser, options = {}) {
    const deps = options._deps || {}
    const activeDb = 'db' in deps ? deps.db : getFirebaseDb()
    const uid = String(currentUser?.uid || currentUser?.id || '').trim()
    const actorRole = resolveActorRole(currentUser)
    if (!activeDb || !uid || actorRole !== 'citizen') return []

    const getDocsFn = deps.getDocs || getDocs
    const queryFn = deps.query || query
    const whereFn = deps.where || where
    const orderByFn = deps.orderBy || orderBy
    const colFn = deps.getCollection || getEmergencyReportsCollection

    try {
      const snap = await getDocsFn(
        queryFn(colFn(activeDb), whereFn('citizenId', '==', uid), orderByFn('submittedAt', 'desc'))
      )
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.citizenId === uid)
    } catch {
      const snap = await getDocsFn(
        queryFn(colFn(activeDb), whereFn('citizenId', '==', uid))
      )
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((r) => r.citizenId === uid)
        .sort((a, b) => {
          const aMs = a.submittedAt?.toMillis ? a.submittedAt.toMillis() : Date.parse(a.submittedAt || 0) || 0
          const bMs = b.submittedAt?.toMillis ? b.submittedAt.toMillis() : Date.parse(b.submittedAt || 0) || 0
          return bMs - aMs
        })
    }
  },

  async getReportsForIncident(incidentId, currentUser) {
    const db = getFirebaseDb()
    if (!db || !incidentId || !currentUser?.uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' && actorRole !== 'office') return []
    try {
      const snap = await getDocs(
        query(
          getEmergencyReportsCollection(db),
          where('incidentId', '==', incidentId),
          orderBy('submittedAt', 'asc')
        )
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const snap = await getDocs(
        query(getEmergencyReportsCollection(db), where('incidentId', '==', incidentId))
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }
  },

  async getAuditLogsForIncident(incidentId, currentUser) {
    const db = getFirebaseDb()
    if (!db || !incidentId || !currentUser?.uid) return []
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' && actorRole !== 'office') return []
    try {
      const snap = await getDocs(
        query(
          getEmergencyAuditLogsCollection(db),
          where('incidentId', '==', incidentId),
          orderBy('timestamp', 'desc')
        )
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      const snap = await getDocs(
        query(getEmergencyAuditLogsCollection(db), where('incidentId', '==', incidentId))
      )
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    }
  },

  /**
   * Append-only audit log writer for explicit operational events.
   */
  async appendAuditLog({ incidentId, action, previousValue = '', newValue = '' }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) {
      return { success: false, error: 'Authentication and Firestore configuration required.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (!actorRole) {
      return { success: false, error: 'Invalid caller role.' }
    }
    const logId = generateEmergencyAuditLogId()
    await setDoc(
      getEmergencyAuditLogDocRef(db, logId),
      buildAuditLogRecord({
        logId,
        incidentId: incidentId || null,
        action,
        performedBy: currentUser.uid,
        performedByRole: actorRole,
        previousValue,
        newValue,
      })
    )
    return { success: true, data: { logId } }
  },

  /**
   * Step 7: Consolidated real-time Firestore subscription for Admin Emergency Command Center.
   * Prevents duplicate listeners and reports honest connection state ('live' | 'unavailable').
   */
  subscribeToEmergencyCommandCenter(currentUser, { onData, onError } = {}) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) {
      if (typeof onError === 'function') {
        onError(new Error('Firestore or authenticated user session unavailable.'))
      }
      return () => {}
    }
    const actorRole = resolveActorRole(currentUser)
    const staffRole = String(currentUser?.staffRole || '').toLowerCase()
    const isDispatchSupervisor =
      actorRole === 'admin' ||
      ['super_admin', 'admin', 'department_manager', 'senior_officer'].includes(staffRole)
    if (!isDispatchSupervisor) {
      if (typeof onError === 'function') {
        onError(new Error('Unauthorized: Admin or Dispatch Supervisor role required.'))
      }
      return () => {}
    }

    let latestIncidents = []
    let latestAssignments = []

    const emit = () => {
      if (typeof onData === 'function') {
        onData({
          incidents: latestIncidents,
          assignments: latestAssignments,
          lastUpdatedAt: new Date().toISOString(),
          connectionState: 'live',
        })
      }
    }

    const unsubIncidents = onSnapshot(
      query(getEmergencyIncidentsCollection(db), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        latestIncidents = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        emit()
      },
      (err) => {
        if (typeof onError === 'function') onError(err)
      }
    )

    const isAdminOrDeptMgr =
      actorRole === 'admin' || ['super_admin', 'admin', 'department_manager'].includes(staffRole)
    const assignmentsQuery = isAdminOrDeptMgr
      ? query(getEmergencyAssignmentsCollection(db), orderBy('createdAt', 'desc'), limit(200))
      : query(
          getEmergencyAssignmentsCollection(db),
          where('officerId', '==', currentUser.uid),
          orderBy('createdAt', 'desc'),
          limit(100)
        )

    const unsubAssignments = onSnapshot(
      assignmentsQuery,
      (snap) => {
        latestAssignments = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        emit()
      },
      (err) => {
        if (typeof onError === 'function') onError(err)
      }
    )

    return () => {
      unsubIncidents()
      unsubAssignments()
    }
  },

  /**
   * Step 7: Real-time subscription for Citizen Emergency Tracking (strictly scoped to caller UID).
   */
  subscribeToCitizenEmergencyTracking(citizenUid, { onData, onError } = {}) {
    const db = getFirebaseDb()
    if (!db || !citizenUid) {
      if (typeof onError === 'function') {
        onError(new Error('Authenticated citizen session required.'))
      }
      return () => {}
    }

    return onSnapshot(
      query(
        getEmergencyReportsCollection(db),
        where('citizenId', '==', citizenUid),
        orderBy('submittedAt', 'desc'),
        limit(50)
      ),
      async (snap) => {
        try {
          const reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          const incidentIds = [
            ...new Set(reports.map((r) => r.incidentId || r.masterIncidentId).filter(Boolean)),
          ]
          const incidentsById = {}
          await Promise.all(
            incidentIds.map(async (incId) => {
              try {
                const incSnap = await getDoc(getEmergencyIncidentDocRef(db, incId))
                if (incSnap.exists()) {
                  const data = incSnap.data()
                  // Strip any private internal fields before returning to Citizen UI
                  incidentsById[incId] = {
                    id: incSnap.id,
                    title: data.title,
                    category: data.incidentType || data.category,
                    incidentType: data.incidentType || data.category,
                    priority: data.priority,
                    status: data.status,
                    address: data.address || data.locationName || '',
                    zone: data.assignedZone || data.zone || '',
                    totalReports: data.totalReports || 1,
                    assignedOfficerId: data.leadOfficerId || data.assignedOfficerId || null,
                    assignedOfficerName: data.assignedOfficerName || null,
                    assignedAt: data.assignedAt || null,
                    acceptedAt: data.acceptedAt || null,
                    respondingAt: data.respondingAt || null,
                    onSceneAt: data.onSceneAt || null,
                    handlingStartedAt: data.handlingStartedAt || null,
                    verifiedAt: data.verifiedAt || null,
                    reviewedAt: data.reviewedAt || null,
                    resolvedAt: data.resolvedAt || null,
                    closedAt: data.closedAt || null,
                    resolutionCategory: data.resolutionCategory || null,
                    resolutionApprovalStatus: data.resolutionApprovalStatus || null,
                    createdAt: data.createdAt || null,
                    updatedAt: data.updatedAt || null,
                  }
                }
              } catch {
                // Ignore inaccessible incident docs gracefully
              }
            })
          )
          if (typeof onData === 'function') {
            onData({
              reports,
              incidentsById,
              lastUpdatedAt: new Date().toISOString(),
              connectionState: 'live',
            })
          }
        } catch (err) {
          if (typeof onError === 'function') onError(err)
        }
      },
      (err) => {
        if (typeof onError === 'function') onError(err)
      }
    )
  },

  /**
   * Step 7: Officer response progress transitions (RESPONDING, ON_SCENE, HANDLING, REQUEST_ASSISTANCE).
   */
  async updateOfficerResponseProgress(
    { incidentId, assignmentId, stage, note = '' },
    currentUser
  ) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) {
      return { success: false, error: 'Authentication and Firestore required.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'office' && actorRole !== 'admin') {
      return { success: false, error: 'Unauthorized: Officer or Admin role required.' }
    }
    if (!incidentId || !assignmentId) {
      return { success: false, error: 'Incident ID and Assignment ID are required.' }
    }

    const incRef = getEmergencyIncidentDocRef(db, incidentId)
    const asnRef = getEmergencyAssignmentDocRef(db, assignmentId)
    const logId = generateEmergencyAuditLogId()
    const logRef = getEmergencyAuditLogDocRef(db, logId)

    try {
      const result = await runTransaction(db, async (tx) => {
        const [incSnap, asnSnap] = await Promise.all([tx.get(incRef), tx.get(asnRef)])
        if (!incSnap.exists()) throw new Error('Master incident not found.')
        if (!asnSnap.exists()) throw new Error('Assignment record not found.')

        const incData = incSnap.data()
        const asnData = asnSnap.data()

        if (actorRole !== 'admin' && asnData.officerId !== currentUser.uid) {
          throw new Error('Unauthorized: You can only update your own assigned case.')
        }
        if (asnData.status !== ASSIGNMENT_STATUS.ACCEPTED) {
          throw new Error('Assignment must be ACCEPTED before updating response progress.')
        }
        if (
          [EMERGENCY_STATUS.RESOLVED, EMERGENCY_STATUS.CLOSED, EMERGENCY_STATUS.CANCELLED].includes(
            incData.status
          )
        ) {
          throw new Error(`Incident is already ${incData.status}.`)
        }

        const incUpdate = { updatedAt: serverTimestamp() }
        const asnUpdate = { updatedAt: serverTimestamp() }
        let auditAction = 'OFFICER_RESPONSE_PROGRESS'

        if (stage === 'RESPONDING') {
          if (incData.respondingAt) {
            return { idempotent: true, status: incData.status }
          }
          incUpdate.status = EMERGENCY_STATUS.RESPONDING
          incUpdate.respondingAt = serverTimestamp()
          asnUpdate.respondingAt = serverTimestamp()
          auditAction = 'OFFICER_STARTED_RESPONDING'
        } else if (stage === 'ON_SCENE') {
          if (incData.onSceneAt) {
            return { idempotent: true, status: incData.status }
          }
          incUpdate.status = EMERGENCY_STATUS.ON_SCENE
          incUpdate.onSceneAt = serverTimestamp()
          asnUpdate.onSceneAt = serverTimestamp()
          auditAction = 'OFFICER_REACHED_LOCATION'
        } else if (stage === 'HANDLING') {
          incUpdate.handlingStartedAt = serverTimestamp()
          asnUpdate.handlingStartedAt = serverTimestamp()
          auditAction = 'OFFICER_HANDLING_STARTED'
        } else if (stage === 'REQUEST_ASSISTANCE') {
          incUpdate.additionalAssistanceRequested = true
          incUpdate.additionalAssistanceNote = String(note || 'Additional support requested.').trim()
          asnUpdate.additionalAssistanceRequested = true
          asnUpdate.additionalAssistanceNote = incUpdate.additionalAssistanceNote
          auditAction = 'ADDITIONAL_ASSISTANCE_REQUESTED'
        } else {
          throw new Error('Unsupported response progress stage.')
        }

        tx.update(incRef, incUpdate)
        tx.update(asnRef, asnUpdate)
        tx.set(
          logRef,
          buildAuditLogRecord({
            logId,
            incidentId,
            action: auditAction,
            performedBy: currentUser.uid,
            performedByRole: actorRole,
            previousValue: incData.status,
            newValue: incUpdate.status || incData.status,
            metadata: { assignmentId, stage, note: String(note || '').trim().slice(0, 500) },
          })
        )
        return { idempotent: false, status: incUpdate.status || incData.status }
      })

      return { success: true, data: result }
    } catch (err) {
      return { success: false, error: err?.message || 'Unable to update response progress.' }
    }
  },

  /**
   * Step 7: Officer submits resolution details (marks RESOLVED + PENDING_REVIEW; never CLOSED).
   */
  async submitIncidentResolution(
    {
      incidentId,
      assignmentId,
      resolutionCategory,
      workPerformed,
      actionTaken,
      resolutionNotes = '',
    },
    currentUser
  ) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) {
      return { success: false, error: 'Authentication and Firestore required.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'office' && actorRole !== 'admin') {
      return { success: false, error: 'Unauthorized: Officer or Admin role required.' }
    }

    const validation = validateResolutionSubmission({
      resolutionCategory,
      workPerformed,
      actionTaken,
      resolutionNotes,
    })
    if (!validation.valid) {
      return { success: false, error: validation.error }
    }

    const incRef = getEmergencyIncidentDocRef(db, incidentId)
    const asnRef = getEmergencyAssignmentDocRef(db, assignmentId)
    const logId = generateEmergencyAuditLogId()
    const logRef = getEmergencyAuditLogDocRef(db, logId)

    try {
      await runTransaction(db, async (tx) => {
        const [incSnap, asnSnap] = await Promise.all([tx.get(incRef), tx.get(asnRef)])
        if (!incSnap.exists()) throw new Error('Master incident not found.')
        if (!asnSnap.exists()) throw new Error('Assignment record not found.')

        const incData = incSnap.data()
        const asnData = asnSnap.data()
        if (actorRole !== 'admin' && asnData.officerId !== currentUser.uid) {
          throw new Error('Unauthorized: Cannot resolve an unrelated incident.')
        }
        if (incData.status === EMERGENCY_STATUS.CLOSED) {
          throw new Error('Incident is already closed.')
        }

        tx.update(incRef, {
          status: EMERGENCY_STATUS.RESOLVED,
          ...validation.clean,
          resolutionSubmittedBy: currentUser.uid,
          resolutionSubmittedAt: serverTimestamp(),
          resolutionApprovalStatus: RESOLUTION_APPROVAL_STATUS.PENDING_REVIEW,
          resolvedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
        tx.update(asnRef, {
          status: ASSIGNMENT_STATUS.COMPLETED,
          resolutionSubmittedAt: serverTimestamp(),
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
        tx.set(
          logRef,
          buildAuditLogRecord({
            logId,
            incidentId,
            action: 'RESOLUTION_SUBMITTED',
            performedBy: currentUser.uid,
            performedByRole: actorRole,
            previousValue: incData.status,
            newValue: EMERGENCY_STATUS.RESOLVED,
            metadata: { assignmentId, resolutionCategory: validation.clean.resolutionCategory },
          })
        )
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err?.message || 'Unable to submit resolution.' }
    }
  },

  /**
   * Step 7: Supervisor / Admin reviews and approves, rejects, or closes a resolved incident.
   */
  async reviewIncidentResolution({ incidentId, decision, reviewNotes = '' }, currentUser) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) {
      return { success: false, error: 'Authentication and Firestore required.' }
    }
    const effectiveRole = currentUser.staffRole || currentUser.role
    if (!canApproveOrCloseIncident(effectiveRole)) {
      return {
        success: false,
        error: 'Unauthorized: Supervisor or Admin role required to approve or close incidents.',
      }
    }

    const incRef = getEmergencyIncidentDocRef(db, incidentId)
    const logId = generateEmergencyAuditLogId()
    const logRef = getEmergencyAuditLogDocRef(db, logId)

    try {
      await runTransaction(db, async (tx) => {
        const incSnap = await tx.get(incRef)
        if (!incSnap.exists()) throw new Error('Master incident not found.')
        const incData = incSnap.data()

        const update = {
          resolutionReviewedBy: currentUser.uid,
          resolutionReviewedAt: serverTimestamp(),
          resolutionReviewNotes: String(reviewNotes || '').trim(),
          updatedAt: serverTimestamp(),
        }

        if (decision === 'APPROVE_AND_CLOSE') {
          update.resolutionApprovalStatus = RESOLUTION_APPROVAL_STATUS.APPROVED
          update.status = EMERGENCY_STATUS.CLOSED
          update.closedAt = serverTimestamp()
          update.closedBy = currentUser.uid
        } else if (decision === 'APPROVE_KEEP_OPEN') {
          update.resolutionApprovalStatus = RESOLUTION_APPROVAL_STATUS.APPROVED
        } else if (decision === 'REQUEST_INFO') {
          update.resolutionApprovalStatus = RESOLUTION_APPROVAL_STATUS.INFO_REQUESTED
          update.status = EMERGENCY_STATUS.ON_SCENE
        } else if (decision === 'REJECT_COMPLETION') {
          update.resolutionApprovalStatus = RESOLUTION_APPROVAL_STATUS.REJECTED
          update.status = EMERGENCY_STATUS.ON_SCENE
        } else {
          throw new Error('Invalid resolution review decision.')
        }

        tx.update(incRef, update)
        tx.set(
          logRef,
          buildAuditLogRecord({
            logId,
            incidentId,
            action: `RESOLUTION_${decision}`,
            performedBy: currentUser.uid,
            performedByRole: resolveActorRole(currentUser),
            previousValue: incData.status,
            newValue: update.status || incData.status,
            metadata: { reviewNotes: String(update.resolutionReviewNotes || '').slice(0, 1000) },
          })
        )
      })
      return { success: true }
    } catch (err) {
      return { success: false, error: err?.message || 'Unable to review resolution.' }
    }
  },

  /**
   * Step 7: Optional, permission-based Officer Operational Location Sharing (off by default).
   */
  async updateOfficerOperationalLocation(
    {
      sharingEnabled = false,
      activeIncidentId = null,
      activeAssignmentId = null,
      lat = null,
      lng = null,
      accuracyMeters = null,
      shareApproximateWithCitizen = false,
    },
    currentUser
  ) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) {
      return { success: false, error: 'Authentication and Firestore required.' }
    }
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'office') {
      return { success: false, error: 'Unauthorized: Officer role required for field location sharing.' }
    }

    const locRef = doc(db, 'officerOperationalLocations', currentUser.uid)
    if (!sharingEnabled) {
      await deleteDoc(locRef).catch(() => {})
      return { success: true, sharingEnabled: false }
    }

    if (!isValidGeoCoordinate(lat, lng)) {
      return { success: false, error: 'Valid GPS coordinates are required.' }
    }

    await setDoc(locRef, {
      officerId: currentUser.uid,
      sharingEnabled: true,
      activeIncidentId: activeIncidentId || null,
      activeAssignmentId: activeAssignmentId || null,
      lat: Number(lat),
      lng: Number(lng),
      accuracyMeters: Number.isFinite(Number(accuracyMeters)) ? Math.round(Number(accuracyMeters)) : null,
      shareApproximateWithCitizen: Boolean(shareApproximateWithCitizen),
      updatedAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000),
    })

    return { success: true, sharingEnabled: true }
  },

  /**
   * Step 7: Admin / Supervisor subscription to optional officer operational locations.
   */
  subscribeToOfficerOperationalLocations(currentUser, { onData, onError } = {}) {
    const db = getFirebaseDb()
    if (!db || !currentUser?.uid) return () => {}
    const actorRole = resolveActorRole(currentUser)
    if (actorRole !== 'admin' && actorRole !== 'office') return () => {}

    return onSnapshot(
      collection(db, 'officerOperationalLocations'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        if (typeof onData === 'function') onData(list)
      },
      (err) => {
        if (typeof onError === 'function') onError(err)
      }
    )
  },
}
