import { FieldValue } from 'firebase-admin/firestore'
import { getSharedAdminServices, isFirebaseAdminConfigured } from './_firebaseAdmin.js'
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
  EMERGENCY_COLLECTIONS,
  EMERGENCY_RESPONSE_ROLE_LIST,
  EMERGENCY_RESPONSE_ROLE_MAP,
  EMERGENCY_STATUS,
  generateEmergencyAssignmentId,
  generateEmergencyAuditLogId,
  generateEmergencyReportId,
  generateMasterIncidentId,
  MAX_OFFICER_WORKLOAD_LIMIT,
  MIN_OFFICER_WORKLOAD_LIMIT,
  OFFICER_AVAILABILITY_STATUS,
  OFFICER_AVAILABILITY_STATUS_LIST,
  resolveNonDowngradingPriority,
  TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES,
  validateCitizenSosInput,
  validateMasterIncidentInput,
} from '../src/constants/emergencyConstants.js'
import {
  getPermissionsForStaffRole,
  resolveStaffRole,
} from '../src/constants/rbacConstants.js'
import {
  FIELD_DISPATCH_DEPARTMENTS,
  normalizeOfficerAvailability,
  resolveOfficerMaxWorkload,
} from '../src/services/emergencyDispatchEngine.js'
import { detectDuplicateEmergency } from '../src/services/emergencyDuplicateEngine.js'

const ADMIN_APP_NAME = 'stms-backend-admin'

export function isEmergencyAdminSdkConfigured(envSource = process.env) {
  return isFirebaseAdminConfigured(envSource)
}

function getAdminServices(envSource = process.env) {
  return getSharedAdminServices(envSource, ADMIN_APP_NAME)
}

async function resolveCallerContext(adminDb, callerUid) {
  const indexSnap = await adminDb.collection('roleIndex').doc(callerUid).get()
  if (!indexSnap.exists) return null
  const idx = indexSnap.data() || {}
  const roleDir = idx.role
  const profileDocId = idx.profileDocId
  if (!roleDir || !profileDocId) return null

  const profileSnap = await adminDb
    .collection('users')
    .doc(roleDir)
    .collection('users')
    .doc(profileDocId)
    .get()
  if (!profileSnap.exists) return null

  const profile = profileSnap.data() || {}
  if (profile.accountStatus !== 'active' || profile.uid !== callerUid) return null

  const staffRole = resolveStaffRole({
    staffRole: profile.staffRole,
    roleKey: roleDir,
  })
  return {
    uid: callerUid,
    roleDir,
    profileDocId,
    name: profile.name || profile.email || callerUid,
    email: profile.email || '',
    phone: profile.phone || '',
    staffRole,
    permissions: getPermissionsForStaffRole(staffRole),
  }
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > 256 * 1024) {
      const err = new Error('Request payload exceeds 256 KB limit.')
      err.statusCode = 413
      throw err
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    const err = new Error('Malformed JSON request body.')
    err.statusCode = 400
    throw err
  }
}

function sanitizeEvidenceList(items = [], maxItems = 50) {
  if (!Array.isArray(items)) return []
  const out = []
  for (const raw of items) {
    const cleaned = String(raw || '').trim().slice(0, 300)
    if (cleaned && !out.includes(cleaned)) out.push(cleaned)
    if (out.length >= maxItems) break
  }
  return out
}

function sanitizeStringArray(items = [], maxItems = 200, maxLen = 128) {
  if (!Array.isArray(items)) return []
  const out = []
  for (const raw of items) {
    const cleaned = String(raw || '').trim().slice(0, maxLen)
    if (cleaned && !out.includes(cleaned)) out.push(cleaned)
    if (out.length >= maxItems) break
  }
  return out
}

function sanitizeAdditionalDetails(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const clean = {}
  for (const [k, v] of Object.entries(raw).slice(0, 10)) {
    const key = String(k || '').trim().slice(0, 50)
    const val = String(v || '').trim().slice(0, 200)
    if (key && val) clean[key] = val
  }
  return clean
}

function buildCompactCandidateMatches(candidates = []) {
  return candidates.slice(0, 5).map((c) => ({
    incidentId: c.incidentId,
    incidentType: c.incidentType,
    incidentTitle: String(c.incidentTitle || '').slice(0, 120),
    incidentAddress: String(c.incidentAddress || '').slice(0, 160),
    incidentStatus: c.incidentStatus,
    incidentPriority: c.incidentPriority,
    distanceMeters: c.distanceMeters,
    timeDiffMinutes: c.timeDiffMinutes,
    score: c.score,
    reasons: Array.isArray(c.reasons) ? c.reasons.slice(0, 5) : [],
  }))
}

/**
 * Step 4 Core Backend Operation:
 * Concurrency-safe Citizen Emergency SOS submission with Smart Duplicate Detection,
 * idempotency protection, and atomic Master Incident linking or creation.
 */
export async function processCitizenSosWithDuplicateDetection({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
  matchingConfig = {},
  nowIso = new Date().toISOString(),
}) {
  if (!caller || caller.roleDir !== 'citizen' || !caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Only authenticated Citizens may submit Emergency SOS reports.',
      },
    }
  }

  if (payload.citizenId && String(payload.citizenId).trim() !== caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'IDENTITY_SPOOF_BLOCKED',
        error: 'Forbidden: Cannot submit an emergency report under another citizen identity.',
      },
    }
  }

  const validation = validateCitizenSosInput(payload)
  if (!validation.valid) {
    return {
      statusCode: 400,
      body: {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Invalid Citizen Emergency SOS payload.',
        fieldErrors: validation.errors,
      },
    }
  }

  const idempotencyKey = String(payload.idempotencyKey || '').trim().slice(0, 128)
  const reportsCol = db.collection(EMERGENCY_COLLECTIONS.REPORTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)

  // Idempotency guard: if this citizen already submitted this exact key, return existing record
  if (idempotencyKey) {
    const existingSnap = await reportsCol
      .where('citizenId', '==', caller.uid)
      .where('idempotencyKey', '==', idempotencyKey)
      .limit(1)
      .get()
    if (!existingSnap.empty) {
      const existing = existingSnap.docs[0].data() || {}
      return {
        statusCode: 200,
        body: {
          success: true,
          deduplicated: true,
          data: {
            reportId: existing.reportId,
            incidentId: existing.incidentId,
            incidentType: existing.incidentType,
            priority: existing.priority,
            status: existing.incidentStatus || EMERGENCY_STATUS.REPORTED,
            verificationStatus: existing.verificationStatus || 'LINKED',
            duplicateMatchStatus: existing.duplicateMatchStatus || DUPLICATE_MATCH_STATUS.UNIQUE,
            duplicateConfidence: existing.duplicateConfidence || DUPLICATE_CONFIDENCE.LOW,
            address: existing.address,
            latitude: existing.latitude,
            longitude: existing.longitude,
          },
          message: `Duplicate submission ignored; returning existing report ${existing.reportId}.`,
        },
      }
    }
  }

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
  const additionalDetails = sanitizeAdditionalDetails(payload.additionalDetails)
  const trustedPriority = computeTrustedEmergencyPriority(incidentType, additionalDetails)
  const imageReferences = sanitizeEvidenceList(payload.imageReferences, 10)
  const locationSource = payload.locationSource === 'gps' ? 'gps' : 'manual'
  const rawAcc = payload.locationAccuracyMeters
  const locationAccuracyMeters =
    rawAcc !== null && rawAcc !== undefined && String(rawAcc).trim() !== '' && Number.isFinite(Number(rawAcc)) && Number(rawAcc) >= 0
      ? Math.round(Number(rawAcc))
      : null
  const incidentOccurredAt = String(payload.incidentOccurredAt || nowIso).trim().slice(0, 64)

  // Query active Master Incidents for duplicate detection
  const activeSnap = await incidentsCol
    .where('status', 'in', ACTIVE_EMERGENCY_STATUSES)
    .get()
  const activeIncidents = activeSnap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }))

  const incomingForDetection = {
    incidentType,
    description,
    address,
    latitude,
    longitude,
    submittedAt: nowIso,
    incidentOccurredAt,
    additionalDetails,
  }

  const detection = detectDuplicateEmergency(
    incomingForDetection,
    activeIncidents,
    matchingConfig
  )

  const reportId = generateEmergencyReportId()
  const logId = generateEmergencyAuditLogId()

  try {
    const txResult = await db.runTransaction(async (tx) => {
      // Re-verify idempotency inside transaction if supported or handle high-confidence target
      if (detection.confidence === DUPLICATE_CONFIDENCE.HIGH && detection.bestMatch?.incidentId) {
        let targetIncidentId = detection.bestMatch.incidentId
        let targetRef = incidentsCol.doc(targetIncidentId)
        let targetSnap = await tx.get(targetRef)

        // If target was merged concurrently, follow mergedInto once to canonical incident
        if (targetSnap.exists && targetSnap.data()?.mergedInto) {
          targetIncidentId = targetSnap.data().mergedInto
          targetRef = incidentsCol.doc(targetIncidentId)
          targetSnap = await tx.get(targetRef)
        }

        if (
          targetSnap.exists &&
          !targetSnap.data()?.mergedInto &&
          ACTIVE_EMERGENCY_STATUSES.includes(targetSnap.data()?.status)
        ) {
          const targetData = targetSnap.data() || {}
          const existingLinked = Array.isArray(targetData.linkedReportIds)
            ? targetData.linkedReportIds
            : []
          const alreadyLinked = existingLinked.includes(reportId)
          const nextLinked = alreadyLinked
            ? existingLinked
            : [...existingLinked, reportId].slice(0, 200)
          const nextTotalReports = alreadyLinked
            ? targetData.totalReports || nextLinked.length
            : (targetData.totalReports || existingLinked.length) + 1
          const existingTimestamps = Array.isArray(targetData.originalReportTimestamps)
            ? targetData.originalReportTimestamps
            : []
          const nextTimestamps = [...existingTimestamps, nowIso].slice(0, 200)
          const mergedEvidence = sanitizeEvidenceList(
            [
              ...(Array.isArray(targetData.evidenceReferences) ? targetData.evidenceReferences : []),
              ...imageReferences,
            ],
            50
          )
          // Never downgrade existing Master Incident priority
          const nextPriority = resolveNonDowngradingPriority(
            targetData.priority,
            trustedPriority
          )

          const citizenReportDoc = {
            reportId,
            incidentId: targetIncidentId,
            citizenId: caller.uid,
            incidentType,
            description,
            imageReferences,
            latitude,
            longitude,
            address,
            submittedAt: serverTimestampFn(),
            verificationStatus: 'LINKED',
            linkedAt: serverTimestampFn(),
            linkedBy: 'system:duplicate-engine',
            priority: trustedPriority,
            incidentStatus: targetData.status || EMERGENCY_STATUS.REPORTED,
            statusUpdatedAt: serverTimestampFn(),
            responseSummary: '',
            locationAccuracyMeters,
            locationSource,
            incidentOccurredAt,
            reporterName: String(caller.name || 'Citizen').slice(0, 100),
            reporterEmail: String(caller.email || '').slice(0, 254),
            reporterPhone: String(caller.phone || '').slice(0, 30),
            additionalDetails,
            idempotencyKey,
            storageProvider: String(payload.storageProvider || 'none').slice(0, 64),
            duplicateMatchStatus: DUPLICATE_MATCH_STATUS.AUTO_LINKED,
            duplicateConfidence: DUPLICATE_CONFIDENCE.HIGH,
            duplicateScore: detection.bestMatch.score,
            duplicateReasons: detection.reasons.slice(0, 10),
            candidateIncidentIds: detection.candidates.map((c) => c.incidentId).slice(0, 10),
            candidateMatches: buildCompactCandidateMatches(detection.candidates),
          }

          tx.set(reportsCol.doc(reportId), citizenReportDoc)
          tx.update(targetRef, {
            totalReports: nextTotalReports,
            linkedReportIds: nextLinked,
            originalReportTimestamps: nextTimestamps,
            evidenceReferences: mergedEvidence,
            priority: nextPriority,
            updatedAt: serverTimestampFn(),
          })
          tx.set(auditCol.doc(logId), {
            logId,
            incidentId: targetIncidentId,
            action: EMERGENCY_AUDIT_ACTIONS.DUPLICATE_AUTO_LINKED,
            performedBy: caller.uid,
            performedByRole: 'citizen',
            previousValue: `totalReports=${targetData.totalReports || 0}; priority=${targetData.priority}`,
            newValue: `reportId=${reportId}; score=${detection.bestMatch.score}; totalReports=${nextTotalReports}; priority=${nextPriority}`,
            timestamp: serverTimestampFn(),
          })

          return {
            reportId,
            incidentId: targetIncidentId,
            logId,
            incidentType,
            priority: nextPriority,
            status: targetData.status || EMERGENCY_STATUS.REPORTED,
            verificationStatus: 'LINKED',
            duplicateMatchStatus: DUPLICATE_MATCH_STATUS.AUTO_LINKED,
            duplicateConfidence: DUPLICATE_CONFIDENCE.HIGH,
            duplicateScore: detection.bestMatch.score,
            duplicateReasons: detection.reasons,
            candidateIncidentIds: detection.candidates.map((c) => c.incidentId),
            totalReports: nextTotalReports,
            address,
            latitude,
            longitude,
            locationSource,
            locationAccuracyMeters,
            incidentOccurredAt,
            submittedAtIso: nowIso,
            imageReferences,
          }
        }
      }

      // MEDIUM or LOW confidence (or HIGH fallback if target became inactive concurrently):
      // Always create a visible Master Incident so no emergency is ever hidden!
      const isPossibleDuplicate = detection.confidence === DUPLICATE_CONFIDENCE.MEDIUM
      const newIncidentId = generateMasterIncidentId()
      const incidentTitle = `${incidentType} — ${address}`.slice(0, 160)

      const masterIncidentDoc = {
        incidentId: newIncidentId,
        incidentType,
        title: incidentTitle.length >= 4 ? incidentTitle : `${incidentType} Alert`,
        description,
        priority: trustedPriority,
        status: EMERGENCY_STATUS.REPORTED,
        latitude,
        longitude,
        address,
        createdAt: serverTimestampFn(),
        updatedAt: serverTimestampFn(),
        firstReportedAt: serverTimestampFn(),
        totalReports: 1,
        linkedReportIds: [reportId],
        originalReportTimestamps: [nowIso],
        evidenceReferences: imageReferences,
        assignedOfficers: [],
        assignedTeams: [],
        verifiedBy: null,
        resolutionDetails: '',
        mergedInto: null,
        mergedAt: null,
        mergedBy: null,
        mergedFromIncidentIds: [],
        duplicateReviewCount: isPossibleDuplicate ? 1 : 0,
      }

      const citizenReportDoc = {
        reportId,
        incidentId: newIncidentId,
        citizenId: caller.uid,
        incidentType,
        description,
        imageReferences,
        latitude,
        longitude,
        address,
        submittedAt: serverTimestampFn(),
        verificationStatus: 'LINKED',
        linkedAt: serverTimestampFn(),
        linkedBy: null,
        priority: trustedPriority,
        incidentStatus: EMERGENCY_STATUS.REPORTED,
        statusUpdatedAt: serverTimestampFn(),
        responseSummary: '',
        locationAccuracyMeters,
        locationSource,
        incidentOccurredAt,
        reporterName: String(caller.name || 'Citizen').slice(0, 100),
        reporterEmail: String(caller.email || '').slice(0, 254),
        reporterPhone: String(caller.phone || '').slice(0, 30),
        additionalDetails,
        idempotencyKey,
        storageProvider: String(payload.storageProvider || 'none').slice(0, 64),
        duplicateMatchStatus: isPossibleDuplicate
          ? DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE
          : DUPLICATE_MATCH_STATUS.UNIQUE,
        duplicateConfidence: isPossibleDuplicate
          ? DUPLICATE_CONFIDENCE.MEDIUM
          : DUPLICATE_CONFIDENCE.LOW,
        duplicateScore: detection.bestMatch?.score ?? 0,
        duplicateReasons: detection.reasons.slice(0, 10),
        candidateIncidentIds: detection.candidates.map((c) => c.incidentId).slice(0, 10),
        candidateMatches: buildCompactCandidateMatches(detection.candidates),
      }

      tx.set(incidentsCol.doc(newIncidentId), masterIncidentDoc)
      tx.set(reportsCol.doc(reportId), citizenReportDoc)
      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: newIncidentId,
        action: isPossibleDuplicate
          ? EMERGENCY_AUDIT_ACTIONS.DUPLICATE_FLAGGED_FOR_REVIEW
          : EMERGENCY_AUDIT_ACTIONS.REPORT_SUBMITTED,
        performedBy: caller.uid,
        performedByRole: 'citizen',
        previousValue: '',
        newValue: isPossibleDuplicate
          ? `reportId=${reportId}; candidates=${detection.candidates.map((c) => c.incidentId).join(',')}; score=${detection.bestMatch?.score}`
          : `reportId=${reportId}; incidentId=${newIncidentId}; type=${incidentType}; priority=${trustedPriority}`,
        timestamp: serverTimestampFn(),
      })

      return {
        reportId,
        incidentId: newIncidentId,
        logId,
        incidentType,
        priority: trustedPriority,
        status: EMERGENCY_STATUS.REPORTED,
        verificationStatus: 'LINKED',
        duplicateMatchStatus: citizenReportDoc.duplicateMatchStatus,
        duplicateConfidence: citizenReportDoc.duplicateConfidence,
        duplicateScore: citizenReportDoc.duplicateScore,
        duplicateReasons: detection.reasons,
        candidateIncidentIds: citizenReportDoc.candidateIncidentIds,
        totalReports: 1,
        address,
        latitude,
        longitude,
        locationSource,
        locationAccuracyMeters,
        incidentOccurredAt,
        submittedAtIso: nowIso,
        imageReferences,
      }
    })

    // Best-effort real-time alert routing to active Admins & Officials (never blocks SOS response)
    try {
      const [adminSnap, officeSnap] = await Promise.all([
        db.collection('users').doc('admin').collection('users').where('accountStatus', '==', 'active').limit(15).get(),
        db.collection('users').doc('office').collection('users').where('accountStatus', '==', 'active').limit(25).get(),
      ])
      const notifPriority =
        trustedPriority === 'critical'
          ? 'Critical'
          : trustedPriority === 'high'
            ? 'High'
            : 'Medium'
      const notifyBatch = db.batch()
      const notifCol = db.collection('users').doc('citizen').collection('notifications')
      let notifCount = 0

      adminSnap.docs.forEach((docSnap) => {
        const u = docSnap.data() || {}
        if (!u.uid) return
        const nId = `NTF-SOS-${txResult.incidentId}-${u.uid.slice(0, 8)}`
        notifyBatch.set(notifCol.doc(nId), {
          notificationId: nId,
          userId: u.uid,
          recipientRole: 'admin',
          incidentId: txResult.incidentId,
          notificationType: 'EMERGENCY_CREATED',
          priority: notifPriority,
          title: `New ${notifPriority} Emergency SOS: ${incidentType}`,
          message: `${address} — ${description.slice(0, 120)}`,
          targetPath: '/dashboard/admin/emergency-management',
          read: false,
          acknowledged: false,
          createdAt: serverTimestampFn(),
        })
        notifCount += 1
      })

      officeSnap.docs.forEach((docSnap) => {
        const u = docSnap.data() || {}
        if (!u.uid) return
        const nId = `NTF-SOS-${txResult.incidentId}-${u.uid.slice(0, 8)}`
        notifyBatch.set(notifCol.doc(nId), {
          notificationId: nId,
          userId: u.uid,
          recipientRole: 'office',
          incidentId: txResult.incidentId,
          notificationType: 'EMERGENCY_CREATED',
          priority: notifPriority,
          title: `Incoming ${notifPriority} Emergency SOS: ${incidentType}`,
          message: `${address} — Awaiting Command dispatch`,
          targetPath: '/dashboard/office/emergency-dispatch',
          read: false,
          acknowledged: false,
          createdAt: serverTimestampFn(),
        })
        notifCount += 1
      })

      if (notifCount > 0) {
        await notifyBatch.commit()
      }
    } catch {
      // Non-fatal: SOS incident is already persisted atomically
    }

    return {
      statusCode: 200,
      body: {
        success: true,
        data: txResult,
        message:
          txResult.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.AUTO_LINKED
            ? `Report ${txResult.reportId} linked to active Master Incident ${txResult.incidentId}.`
            : txResult.duplicateMatchStatus === DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE
              ? `Report ${txResult.reportId} logged under ${txResult.incidentId} and queued for Admin duplicate review.`
              : `Emergency report ${txResult.reportId} created Master Incident ${txResult.incidentId}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: 500,
      body: {
        success: false,
        code: 'DATABASE_TRANSACTION_FAILED',
        retryable: true,
        error:
          err?.message ||
          'Database transaction failed while saving your emergency report. Your report data was not lost — please retry.',
      },
    }
  }
}

/**
 * Step 4 Admin Action: Review a possible duplicate report in the Duplicate Review Queue.
 * Decisions: CONFIRM_MATCH | REJECT_MATCH | LINK_EXISTING | KEEP_SEPARATE
 */
export async function reviewDuplicateReportTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
}) {
  if (!caller || caller.roleDir !== 'admin' || !caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        error: 'Forbidden: Only Administrators may review duplicate emergency reports.',
      },
    }
  }

  const reportId = String(payload.reportId || '').trim()
  const decision = String(payload.decision || '').trim()
  const targetIncidentId = String(payload.targetIncidentId || '').trim()
  const reviewNotes = String(payload.reviewNotes || '').trim().slice(0, 500)

  if (!reportId || !DUPLICATE_REVIEW_DECISION_LIST.includes(decision)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'Valid reportId and decision (CONFIRM_MATCH, REJECT_MATCH, LINK_EXISTING, KEEP_SEPARATE) are required.',
      },
    }
  }

  const isLinkingDecision =
    decision === DUPLICATE_REVIEW_DECISIONS.CONFIRM_MATCH ||
    decision === DUPLICATE_REVIEW_DECISIONS.LINK_EXISTING

  if (isLinkingDecision && !targetIncidentId) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'targetIncidentId is required when confirming or linking to an existing Master Incident.',
      },
    }
  }

  const reportsCol = db.collection(EMERGENCY_COLLECTIONS.REPORTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)
  const logId = generateEmergencyAuditLogId()

  try {
    const result = await db.runTransaction(async (tx) => {
      const reportRef = reportsCol.doc(reportId)
      const reportSnap = await tx.get(reportRef)
      if (!reportSnap.exists) {
        throw new Error(`Emergency report ${reportId} not found.`)
      }
      const reportData = reportSnap.data() || {}
      const oldIncidentId = reportData.incidentId || null

      if (isLinkingDecision) {
        const targetRef = incidentsCol.doc(targetIncidentId)
        const targetSnap = await tx.get(targetRef)
        if (!targetSnap.exists) {
          throw new Error(`Target Master Incident ${targetIncidentId} not found.`)
        }
        const targetData = targetSnap.data() || {}
        if (targetData.mergedInto) {
          throw new Error(
            `Target Master Incident ${targetIncidentId} was already merged into ${targetData.mergedInto}.`
          )
        }

        let oldIncidentSnap = null
        let oldIncidentRef = null
        if (oldIncidentId && oldIncidentId !== targetIncidentId) {
          oldIncidentRef = incidentsCol.doc(oldIncidentId)
          oldIncidentSnap = await tx.get(oldIncidentRef)
        }

        // Update target Master Incident
        const existingLinked = Array.isArray(targetData.linkedReportIds)
          ? targetData.linkedReportIds
          : []
        const nextLinked = existingLinked.includes(reportId)
          ? existingLinked
          : [...existingLinked, reportId].slice(0, 200)
        const nextTotal = existingLinked.includes(reportId)
          ? targetData.totalReports || nextLinked.length
          : (targetData.totalReports || existingLinked.length) + 1
        const mergedEvidence = sanitizeEvidenceList(
          [
            ...(Array.isArray(targetData.evidenceReferences) ? targetData.evidenceReferences : []),
            ...(Array.isArray(reportData.imageReferences) ? reportData.imageReferences : []),
          ],
          50
        )
        const nextPriority = resolveNonDowngradingPriority(
          targetData.priority,
          reportData.priority || 'medium'
        )
        const nextMergedFrom =
          oldIncidentId && oldIncidentId !== targetIncidentId && oldIncidentSnap?.exists
            ? sanitizeStringArray(
                [...(targetData.mergedFromIncidentIds || []), oldIncidentId],
                50,
                64
              )
            : targetData.mergedFromIncidentIds || []

        tx.update(targetRef, {
          linkedReportIds: nextLinked,
          totalReports: nextTotal,
          evidenceReferences: mergedEvidence,
          priority: nextPriority,
          mergedFromIncidentIds: nextMergedFrom,
          updatedAt: serverTimestampFn(),
        })

        // Detach report from old temporary incident (never delete records)
        if (oldIncidentSnap?.exists && oldIncidentRef) {
          const oldData = oldIncidentSnap.data() || {}
          const remaining = (Array.isArray(oldData.linkedReportIds) ? oldData.linkedReportIds : []).filter(
            (id) => id !== reportId
          )
          const oldUpdates = {
            linkedReportIds: remaining,
            totalReports: remaining.length,
            duplicateReviewCount: 0,
            updatedAt: serverTimestampFn(),
          }
          if (
            remaining.length === 0 &&
            (!Array.isArray(oldData.assignedOfficers) || oldData.assignedOfficers.length === 0)
          ) {
            oldUpdates.mergedInto = targetIncidentId
            oldUpdates.mergedBy = caller.uid
            oldUpdates.mergedAt = serverTimestampFn()
            oldUpdates.mergeReason =
              reviewNotes || `Admin ${decision} linked sole report ${reportId} into ${targetIncidentId}`
            if (!TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(oldData.status)) {
              oldUpdates.status = EMERGENCY_STATUS.CANCELLED
            }
          }
          tx.update(oldIncidentRef, oldUpdates)
        }

        const nextMatchStatus =
          decision === DUPLICATE_REVIEW_DECISIONS.CONFIRM_MATCH
            ? DUPLICATE_MATCH_STATUS.CONFIRMED_MATCH
            : DUPLICATE_MATCH_STATUS.MANUAL_LINKED

        tx.update(reportRef, {
          incidentId: targetIncidentId,
          verificationStatus: 'LINKED',
          incidentStatus: targetData.status || EMERGENCY_STATUS.REPORTED,
          linkedAt: serverTimestampFn(),
          linkedBy: caller.uid,
          duplicateMatchStatus: nextMatchStatus,
          reviewedBy: caller.uid,
          reviewedAt: serverTimestampFn(),
          reviewDecision: decision,
          reviewNotes,
        })

        tx.set(auditCol.doc(logId), {
          logId,
          incidentId: targetIncidentId,
          action: EMERGENCY_AUDIT_ACTIONS.DUPLICATE_REVIEW_CONFIRMED,
          performedBy: caller.uid,
          performedByRole: 'admin',
          previousValue: `reportId=${reportId}; oldIncidentId=${oldIncidentId || 'none'}`,
          newValue: `decision=${decision}; targetIncidentId=${targetIncidentId}; totalReports=${nextTotal}`,
          timestamp: serverTimestampFn(),
        })

        return {
          reportId,
          decision,
          incidentId: targetIncidentId,
          previousIncidentId: oldIncidentId,
          duplicateMatchStatus: nextMatchStatus,
          totalReports: nextTotal,
        }
      }

      // REJECT_MATCH or KEEP_SEPARATE: keep separate Master Incident
      const finalIncidentId = oldIncidentId || generateMasterIncidentId()
      if (!oldIncidentId) {
        const title = `${reportData.incidentType || 'Emergency'} — ${reportData.address || 'Reported Location'}`.slice(0, 160)
        tx.set(incidentsCol.doc(finalIncidentId), {
          incidentId: finalIncidentId,
          incidentType: reportData.incidentType || 'Other Emergency',
          title: title.length >= 4 ? title : 'Emergency Incident',
          description: reportData.description || 'Citizen emergency report.',
          priority: reportData.priority || 'medium',
          status: EMERGENCY_STATUS.REPORTED,
          latitude: Number(reportData.latitude),
          longitude: Number(reportData.longitude),
          address: reportData.address || 'Reported Location',
          createdAt: serverTimestampFn(),
          updatedAt: serverTimestampFn(),
          firstReportedAt: serverTimestampFn(),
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
        const currentIncRef = incidentsCol.doc(finalIncidentId)
        const currentIncSnap = await tx.get(currentIncRef)
        if (currentIncSnap.exists) {
          tx.update(currentIncRef, {
            duplicateReviewCount: 0,
            updatedAt: serverTimestampFn(),
          })
        }
      }

      const nextMatchStatus =
        decision === DUPLICATE_REVIEW_DECISIONS.REJECT_MATCH
          ? DUPLICATE_MATCH_STATUS.REJECTED_MATCH
          : DUPLICATE_MATCH_STATUS.SEPARATE_INCIDENT

      tx.update(reportRef, {
        incidentId: finalIncidentId,
        verificationStatus: 'LINKED',
        duplicateMatchStatus: nextMatchStatus,
        reviewedBy: caller.uid,
        reviewedAt: serverTimestampFn(),
        reviewDecision: decision,
        reviewNotes,
      })

      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: finalIncidentId,
        action: EMERGENCY_AUDIT_ACTIONS.DUPLICATE_REVIEW_REJECTED,
        performedBy: caller.uid,
        performedByRole: 'admin',
        previousValue: `reportId=${reportId}; status=${reportData.duplicateMatchStatus || ''}`,
        newValue: `decision=${decision}; keptIncidentId=${finalIncidentId}`,
        timestamp: serverTimestampFn(),
      })

      return {
        reportId,
        decision,
        incidentId: finalIncidentId,
        duplicateMatchStatus: nextMatchStatus,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: result,
        message: `Duplicate review decision "${decision}" recorded for report ${reportId}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: err?.message || 'Failed to process duplicate review decision.',
      },
    }
  }
}

/**
 * Step 4 Admin Action: Manually merge a duplicate Master Incident into a canonical Master Incident.
 * Preserves all Citizen Reports, evidence, timestamps, and assignments; never deletes reports.
 * Blocks merging resolved/closed/cancelled incidents unless confirmResolvedOverride is true.
 */
export async function mergeMasterIncidentsTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
}) {
  if (!caller || caller.roleDir !== 'admin' || !caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        error: 'Forbidden: Only Administrators may merge Master Emergency Incidents.',
      },
    }
  }

  const canonicalIncidentId = String(payload.canonicalIncidentId || '').trim()
  const duplicateIncidentId = String(payload.duplicateIncidentId || '').trim()
  const mergeReason = String(payload.mergeReason || '').trim().slice(0, 500)
  const confirmResolvedOverride = Boolean(payload.confirmResolvedOverride)

  if (!canonicalIncidentId || !duplicateIncidentId) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'Both canonicalIncidentId and duplicateIncidentId are required.',
      },
    }
  }
  if (canonicalIncidentId === duplicateIncidentId) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'Cannot merge a Master Incident into itself.',
      },
    }
  }

  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const reportsCol = db.collection(EMERGENCY_COLLECTIONS.REPORTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)
  const logId = generateEmergencyAuditLogId()

  try {
    const result = await db.runTransaction(async (tx) => {
      const canonicalRef = incidentsCol.doc(canonicalIncidentId)
      const duplicateRef = incidentsCol.doc(duplicateIncidentId)
      const [canonicalSnap, duplicateSnap] = await Promise.all([
        tx.get(canonicalRef),
        tx.get(duplicateRef),
      ])

      if (!canonicalSnap.exists) {
        throw new Error(`Canonical Master Incident ${canonicalIncidentId} not found.`)
      }
      if (!duplicateSnap.exists) {
        throw new Error(`Duplicate Master Incident ${duplicateIncidentId} not found.`)
      }

      const canonical = canonicalSnap.data() || {}
      const duplicate = duplicateSnap.data() || {}

      if (canonical.mergedInto) {
        throw new Error(
          `Canonical incident ${canonicalIncidentId} is already merged into ${canonical.mergedInto}.`
        )
      }
      if (duplicate.mergedInto) {
        throw new Error(
          `Incident ${duplicateIncidentId} was already merged into ${duplicate.mergedInto}.`
        )
      }

      const hasClosedOrResolved =
        TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(canonical.status) ||
        TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(duplicate.status)
      if (hasClosedOrResolved && !confirmResolvedOverride) {
        throw new Error(
          'Merging a resolved, closed, or cancelled incident requires explicit Admin override confirmation.'
        )
      }

      const duplicateReportIds = Array.isArray(duplicate.linkedReportIds)
        ? duplicate.linkedReportIds
        : []

      // Read all linked reports of the duplicate incident inside the transaction before writing
      const reportSnaps = await Promise.all(
        duplicateReportIds.map((rId) => tx.get(reportsCol.doc(rId)))
      )

      const mergedReportIds = sanitizeStringArray(
        [
          ...(Array.isArray(canonical.linkedReportIds) ? canonical.linkedReportIds : []),
          ...duplicateReportIds,
        ],
        200,
        64
      )
      const mergedEvidence = sanitizeEvidenceList(
        [
          ...(Array.isArray(canonical.evidenceReferences) ? canonical.evidenceReferences : []),
          ...(Array.isArray(duplicate.evidenceReferences) ? duplicate.evidenceReferences : []),
        ],
        50
      )
      const mergedTimestamps = [
        ...(Array.isArray(canonical.originalReportTimestamps) ? canonical.originalReportTimestamps : []),
        ...(Array.isArray(duplicate.originalReportTimestamps) ? duplicate.originalReportTimestamps : []),
      ].slice(0, 200)
      const mergedOfficers = sanitizeStringArray(
        [
          ...(Array.isArray(canonical.assignedOfficers) ? canonical.assignedOfficers : []),
          ...(Array.isArray(duplicate.assignedOfficers) ? duplicate.assignedOfficers : []),
        ],
        50,
        128
      )
      const mergedTeams = sanitizeStringArray(
        [
          ...(Array.isArray(canonical.assignedTeams) ? canonical.assignedTeams : []),
          ...(Array.isArray(duplicate.assignedTeams) ? duplicate.assignedTeams : []),
        ],
        20,
        100
      )
      const mergedFromIds = sanitizeStringArray(
        [
          ...(Array.isArray(canonical.mergedFromIncidentIds) ? canonical.mergedFromIncidentIds : []),
          duplicateIncidentId,
        ],
        50,
        64
      )
      const nextPriority = resolveNonDowngradingPriority(
        canonical.priority,
        duplicate.priority
      )

      // Update canonical Master Incident
      tx.update(canonicalRef, {
        linkedReportIds: mergedReportIds,
        totalReports: mergedReportIds.length,
        evidenceReferences: mergedEvidence,
        originalReportTimestamps: mergedTimestamps,
        assignedOfficers: mergedOfficers,
        assignedTeams: mergedTeams,
        mergedFromIncidentIds: mergedFromIds,
        priority: nextPriority,
        updatedAt: serverTimestampFn(),
      })

      // Mark duplicate Master Incident as merged (preserving document & audit history)
      tx.update(duplicateRef, {
        mergedInto: canonicalIncidentId,
        mergedBy: caller.uid,
        mergedAt: serverTimestampFn(),
        mergeReason: mergeReason || `Merged into canonical incident ${canonicalIncidentId}`,
        linkedReportIds: [],
        totalReports: 0,
        status: TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(duplicate.status)
          ? duplicate.status
          : EMERGENCY_STATUS.CANCELLED,
        updatedAt: serverTimestampFn(),
      })

      // Re-point each report from duplicate incident to canonical incident without deleting or altering citizen fields
      for (let i = 0; i < duplicateReportIds.length; i += 1) {
        if (reportSnaps[i]?.exists) {
          tx.update(reportsCol.doc(duplicateReportIds[i]), {
            incidentId: canonicalIncidentId,
            incidentStatus: canonical.status || EMERGENCY_STATUS.REPORTED,
            linkedBy: caller.uid,
            linkedAt: serverTimestampFn(),
            duplicateMatchStatus: DUPLICATE_MATCH_STATUS.MANUAL_LINKED,
            reviewedBy: caller.uid,
            reviewedAt: serverTimestampFn(),
          })
        }
      }

      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: canonicalIncidentId,
        action: EMERGENCY_AUDIT_ACTIONS.INCIDENT_MERGED,
        performedBy: caller.uid,
        performedByRole: 'admin',
        previousValue: `canonicalReports=${(canonical.linkedReportIds || []).length}; duplicateId=${duplicateIncidentId}(${duplicateReportIds.length})`,
        newValue: `canonicalId=${canonicalIncidentId}; totalReports=${mergedReportIds.length}; priority=${nextPriority}`,
        timestamp: serverTimestampFn(),
      })

      return {
        canonicalIncidentId,
        duplicateIncidentId,
        movedReportCount: duplicateReportIds.length,
        totalReports: mergedReportIds.length,
        priority: nextPriority,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: result,
        message: `Merged ${duplicateIncidentId} into canonical Master Incident ${canonicalIncidentId} (${result.totalReports} total reports).`,
      },
    }
  } catch (err) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: err?.message || 'Failed to merge Master Incidents.',
      },
    }
  }
}

/**
 * Step 4 Admin Action: Safe correction workflow to unlink an incorrectly linked
 * Citizen Report and either move it to another Master Incident or spin off a
 * new separate Master Incident.
 */
export async function relinkReportTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
}) {
  if (!caller || caller.roleDir !== 'admin' || !caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        error: 'Forbidden: Only Administrators may unlink or relink citizen reports.',
      },
    }
  }

  const reportId = String(payload.reportId || '').trim()
  const targetIncidentId = String(payload.targetIncidentId || '').trim()
  const createNewIncident = Boolean(payload.createNewIncident)
  const reason = String(payload.reason || '').trim().slice(0, 500)

  if (!reportId || (!createNewIncident && !targetIncidentId)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'reportId and either targetIncidentId or createNewIncident=true are required.',
      },
    }
  }

  const reportsCol = db.collection(EMERGENCY_COLLECTIONS.REPORTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)
  const logId = generateEmergencyAuditLogId()

  try {
    const result = await db.runTransaction(async (tx) => {
      const reportRef = reportsCol.doc(reportId)
      const reportSnap = await tx.get(reportRef)
      if (!reportSnap.exists) {
        throw new Error(`Emergency report ${reportId} not found.`)
      }
      const reportData = reportSnap.data() || {}
      const oldIncidentId = reportData.incidentId || null

      if (!createNewIncident && oldIncidentId === targetIncidentId) {
        throw new Error(`Report ${reportId} is already linked to ${targetIncidentId}.`)
      }

      const oldIncRef = oldIncidentId ? incidentsCol.doc(oldIncidentId) : null
      const oldIncSnap = oldIncRef ? await tx.get(oldIncRef) : null

      let destIncidentId = targetIncidentId
      let destIncRef = null
      let destIncSnap = null
      if (!createNewIncident) {
        destIncRef = incidentsCol.doc(destIncidentId)
        destIncSnap = await tx.get(destIncRef)
        if (!destIncSnap.exists) {
          throw new Error(`Target Master Incident ${destIncidentId} not found.`)
        }
        if (destIncSnap.data()?.mergedInto) {
          throw new Error(
            `Target Master Incident ${destIncidentId} is already merged into ${destIncSnap.data().mergedInto}.`
          )
        }
      } else {
        destIncidentId = generateMasterIncidentId()
        destIncRef = incidentsCol.doc(destIncidentId)
      }

      // Remove from old Master Incident
      if (oldIncSnap?.exists && oldIncRef) {
        const oldData = oldIncSnap.data() || {}
        const remaining = (Array.isArray(oldData.linkedReportIds) ? oldData.linkedReportIds : []).filter(
          (id) => id !== reportId
        )
        tx.update(oldIncRef, {
          linkedReportIds: remaining,
          totalReports: remaining.length,
          updatedAt: serverTimestampFn(),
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
          createdAt: serverTimestampFn(),
          updatedAt: serverTimestampFn(),
          firstReportedAt: serverTimestampFn(),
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
        const destData = destIncSnap.data() || {}
        destStatus = destData.status || EMERGENCY_STATUS.REPORTED
        const nextLinked = sanitizeStringArray(
          [...(Array.isArray(destData.linkedReportIds) ? destData.linkedReportIds : []), reportId],
          200,
          64
        )
        const mergedEvidence = sanitizeEvidenceList(
          [
            ...(Array.isArray(destData.evidenceReferences) ? destData.evidenceReferences : []),
            ...(Array.isArray(reportData.imageReferences) ? reportData.imageReferences : []),
          ],
          50
        )
        tx.update(destIncRef, {
          linkedReportIds: nextLinked,
          totalReports: nextLinked.length,
          evidenceReferences: mergedEvidence,
          priority: resolveNonDowngradingPriority(destData.priority, reportData.priority || 'medium'),
          updatedAt: serverTimestampFn(),
        })
      }

      tx.update(reportRef, {
        incidentId: destIncidentId,
        incidentStatus: destStatus,
        linkedAt: serverTimestampFn(),
        linkedBy: caller.uid,
        duplicateMatchStatus: createNewIncident
          ? DUPLICATE_MATCH_STATUS.SEPARATE_INCIDENT
          : DUPLICATE_MATCH_STATUS.MANUAL_LINKED,
        reviewedBy: caller.uid,
        reviewedAt: serverTimestampFn(),
        reviewNotes: reason,
      })

      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: destIncidentId,
        action: createNewIncident
          ? EMERGENCY_AUDIT_ACTIONS.REPORT_UNLINKED
          : EMERGENCY_AUDIT_ACTIONS.REPORT_RELINKED,
        performedBy: caller.uid,
        performedByRole: 'admin',
        previousValue: `reportId=${reportId}; oldIncidentId=${oldIncidentId || 'none'}`,
        newValue: `newIncidentId=${destIncidentId}; reason=${reason || 'Admin correction'}`,
        timestamp: serverTimestampFn(),
      })

      return {
        reportId,
        previousIncidentId: oldIncidentId,
        newIncidentId: destIncidentId,
        createdNewIncident: createNewIncident,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: result,
        message: createNewIncident
          ? `Report ${reportId} unlinked into new separate Master Incident ${result.newIncidentId}.`
          : `Report ${reportId} moved from ${result.previousIncidentId || 'unlinked'} to ${result.newIncidentId}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: err?.message || 'Failed to unlink or relink citizen report.',
      },
    }
  }
}

/**
 * Helper to resolve an officer profile document reference in `users/office/users`
 * by UID (via `roleIndex/{uid}` or direct `where('uid', '==', uid)` query).
 */
async function resolveOfficerProfileRef(db, officerUid) {
  const uid = String(officerUid || '').trim()
  if (!uid) return null
  const idxSnap = await db.collection('roleIndex').doc(uid).get()
  if (idxSnap.exists) {
    const idx = idxSnap.data() || {}
    if (idx.role === 'office' && idx.profileDocId) {
      return db
        .collection('users')
        .doc('office')
        .collection('users')
        .doc(idx.profileDocId)
    }
  }
  const qSnap = await db
    .collection('users')
    .doc('office')
    .collection('users')
    .where('uid', '==', uid)
    .limit(1)
    .get()
  if (!qSnap.empty) {
    return qSnap.docs[0].ref
  }
  return null
}

function canCallerDispatch(caller) {
  if (!caller || !caller.uid) return false
  return caller.roleDir === 'admin' || caller.staffRole === 'department_manager'
}

/**
 * Step 5: Update Officer Availability & Workload Limit.
 * - Officers may update ONLY their own availabilityStatus, availabilityNote,
 *   and optional currentLatitude/currentLongitude; cannot modify employeeId,
 *   role, staffRole, or maxEmergencyWorkload.
 * - Admins & Department Managers may update any officer's availability or
 *   configurable maxEmergencyWorkload (1..10).
 * - If an officer switches to OFF_DUTY or UNAVAILABLE while holding active
 *   ACCEPTED assignments, those assignments are safely flagged
 *   REASSIGNMENT_REQUIRED without deleting assignment history.
 */
export async function updateOfficerAvailabilityTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
  nowIso = new Date().toISOString(),
}) {
  if (!caller || !caller.uid || caller.roleDir === 'citizen') {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Only authorized Traffic Officials or Administrators may update officer availability.',
      },
    }
  }

  const targetOfficerUid = String(payload.officerId || caller.uid).trim()
  const isSupervisor = canCallerDispatch(caller)
  const isSelf = targetOfficerUid === caller.uid

  if (!isSupervisor && !isSelf) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Officers may only update their own availability status.',
      },
    }
  }

  // Strictly block officers from attempting to alter restricted identity/role/limit fields
  if (!isSupervisor) {
    const restrictedKeys = [
      'employeeId',
      'role',
      'staffRole',
      'maxEmergencyWorkload',
      'accountStatus',
      'department',
      'designation',
      'activeEmergencyCount',
    ]
    const attemptedRestricted = restrictedKeys.filter((k) => payload[k] !== undefined)
    if (attemptedRestricted.length > 0) {
      return {
        statusCode: 403,
        body: {
          success: false,
          code: 'RESTRICTED_FIELDS_BLOCKED',
          error: `Forbidden: Officers cannot modify protected fields (${attemptedRestricted.join(', ')}).`,
        },
      }
    }
  }

  const nextAvailability = payload.availabilityStatus
    ? String(payload.availabilityStatus).trim().toUpperCase()
    : null
  if (nextAvailability && !OFFICER_AVAILABILITY_STATUS_LIST.includes(nextAvailability)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        code: 'INVALID_AVAILABILITY',
        error: `Invalid availability status "${nextAvailability}". Must be one of: ${OFFICER_AVAILABILITY_STATUS_LIST.join(', ')}.`,
      },
    }
  }

  let nextMaxWorkload = null
  if (payload.maxEmergencyWorkload !== undefined && payload.maxEmergencyWorkload !== null) {
    const parsedLimit = Number(payload.maxEmergencyWorkload)
    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < MIN_OFFICER_WORKLOAD_LIMIT ||
      parsedLimit > MAX_OFFICER_WORKLOAD_LIMIT
    ) {
      return {
        statusCode: 400,
        body: {
          success: false,
          code: 'INVALID_WORKLOAD_LIMIT',
          error: `maxEmergencyWorkload must be an integer between ${MIN_OFFICER_WORKLOAD_LIMIT} and ${MAX_OFFICER_WORKLOAD_LIMIT}.`,
        },
      }
    }
    nextMaxWorkload = parsedLimit
  }

  if (!nextAvailability && nextMaxWorkload === null && payload.availabilityNote === undefined) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'Provide availabilityStatus, availabilityNote, or maxEmergencyWorkload to update.',
      },
    }
  }

  const officerRef = await resolveOfficerProfileRef(db, targetOfficerUid)
  if (!officerRef) {
    return {
      statusCode: 404,
      body: {
        success: false,
        error: `Official profile for UID ${targetOfficerUid} was not found.`,
      },
    }
  }

  const assignmentsCol = db.collection(EMERGENCY_COLLECTIONS.ASSIGNMENTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)

  const goingOffline =
    nextAvailability === OFFICER_AVAILABILITY_STATUS.OFF_DUTY ||
    nextAvailability === OFFICER_AVAILABILITY_STATUS.UNAVAILABLE

  // Pre-query active accepted assignments if the officer is going OFF_DUTY / UNAVAILABLE
  let activeAssignmentIdsToFlag = []
  if (goingOffline) {
    const activeAsnSnap = await assignmentsCol
      .where('officerId', '==', targetOfficerUid)
      .where('status', '==', ASSIGNMENT_STATUS.ACCEPTED)
      .get()
    activeAssignmentIdsToFlag = activeAsnSnap.docs.map((d) => d.id)
  }

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const officerSnap = await tx.get(officerRef)
      if (!officerSnap.exists) {
        throw new Error(`Official profile for ${targetOfficerUid} not found.`)
      }
      const officerData = officerSnap.data() || {}
      const prevStatus = normalizeOfficerAvailability(officerData)
      const prevMax = resolveOfficerMaxWorkload(officerData)

      // Read all assignments & incidents to flag before performing writes
      const flaggedRecords = []
      for (const asnId of activeAssignmentIdsToFlag) {
        const asnRef = assignmentsCol.doc(asnId)
        const asnSnap = await tx.get(asnRef)
        if (!asnSnap.exists) continue
        const asnData = asnSnap.data() || {}
        if (asnData.status !== ASSIGNMENT_STATUS.ACCEPTED) continue
        const incRef = incidentsCol.doc(asnData.incidentId)
        const incSnap = await tx.get(incRef)
        flaggedRecords.push({ asnRef, asnData, incRef, incSnap })
      }

      const updates = {
        updatedAt: serverTimestampFn(),
      }
      if (nextAvailability) {
        updates.availabilityStatus = nextAvailability
        updates.availabilityUpdatedAt = serverTimestampFn()
      }
      if (payload.availabilityNote !== undefined) {
        updates.availabilityNote = String(payload.availabilityNote || '').trim().slice(0, 200)
      }
      if (nextMaxWorkload !== null) {
        updates.maxEmergencyWorkload = nextMaxWorkload
      }
      if (
        payload.currentLatitude !== undefined &&
        payload.currentLongitude !== undefined &&
        Number.isFinite(Number(payload.currentLatitude)) &&
        Number.isFinite(Number(payload.currentLongitude))
      ) {
        const lat = Number(payload.currentLatitude)
        const lng = Number(payload.currentLongitude)
        if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
          updates.currentLatitude = lat
          updates.currentLongitude = lng
        }
      }
      if (goingOffline && flaggedRecords.length > 0) {
        updates.activeEmergencyCount = 0
      }

      tx.update(officerRef, updates)

      const flaggedIds = []
      for (const rec of flaggedRecords) {
        const { asnRef, asnData, incRef, incSnap } = rec
        const history = Array.isArray(asnData.history) ? asnData.history : []
        const nextHistory = [
          ...history,
          {
            status: ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
            by: caller.uid,
            role: caller.roleDir,
            at: nowIso,
            note: `Officer availability changed to ${nextAvailability}; reassignment required.`,
          },
        ].slice(-40)

        tx.update(asnRef, {
          status: ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
          history: nextHistory,
          updatedAt: serverTimestampFn(),
        })
        flaggedIds.push(asnData.assignmentId || asnRef.id)

        if (incSnap?.exists) {
          const incData = incSnap.data() || {}
          const remainingOfficers = (Array.isArray(incData.assignedOfficers) ? incData.assignedOfficers : []).filter(
            (u) => u !== targetOfficerUid
          )
          const incUpdates = {
            assignedOfficers: remainingOfficers,
            reassignmentRequired: true,
            updatedAt: serverTimestampFn(),
          }
          if (incData.leadOfficerId === targetOfficerUid) {
            incUpdates.leadOfficerId = null
            incUpdates.leadAssignmentId = null
          }
          if (
            remainingOfficers.length === 0 &&
            [EMERGENCY_STATUS.ASSIGNED, EMERGENCY_STATUS.ACCEPTED].includes(incData.status)
          ) {
            incUpdates.status = EMERGENCY_STATUS.PENDING_ASSIGNMENT
          }
          tx.update(incRef, incUpdates)
        }

        const reassignLogId = generateEmergencyAuditLogId()
        tx.set(auditCol.doc(reassignLogId), {
          logId: reassignLogId,
          incidentId: asnData.incidentId || null,
          action: EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_REASSIGNMENT_REQUIRED,
          performedBy: caller.uid,
          performedByRole: caller.roleDir,
          previousValue: `assignmentId=${asnData.assignmentId || asnRef.id}; status=${ASSIGNMENT_STATUS.ACCEPTED}`,
          newValue: `status=${ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED}; reason=officer_${nextAvailability}`,
          timestamp: serverTimestampFn(),
        })
      }

      const logId = generateEmergencyAuditLogId()
      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: null,
        action:
          nextMaxWorkload !== null && !nextAvailability
            ? EMERGENCY_AUDIT_ACTIONS.OFFICER_WORKLOAD_LIMIT_UPDATED
            : EMERGENCY_AUDIT_ACTIONS.OFFICER_AVAILABILITY_UPDATED,
        performedBy: caller.uid,
        performedByRole: caller.roleDir,
        previousValue: `officerId=${targetOfficerUid}; availability=${prevStatus}; maxWorkload=${prevMax}`,
        newValue: `availability=${nextAvailability || prevStatus}; maxWorkload=${nextMaxWorkload ?? prevMax}; flaggedReassignments=${flaggedIds.length}`,
        timestamp: serverTimestampFn(),
      })

      return {
        officerId: targetOfficerUid,
        previousAvailability: prevStatus,
        availabilityStatus: nextAvailability || prevStatus,
        maxEmergencyWorkload: nextMaxWorkload ?? prevMax,
        flaggedReassignmentIds: flaggedIds,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: txResult,
        message:
          txResult.flaggedReassignmentIds.length > 0
            ? `Availability updated to ${txResult.availabilityStatus}. ${txResult.flaggedReassignmentIds.length} active assignment(s) flagged for reassignment.`
            : `Officer availability updated to ${txResult.availabilityStatus}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: err?.message || 'Failed to update officer availability.',
      },
    }
  }
}

/**
 * Step 5: Admin / Department Manager creates a manual emergency assignment offer.
 * Re-validates incident, officer role/department/availability, duplicate offers,
 * and workload limit server-side inside an atomic transaction.
 */
export async function createEmergencyAssignmentTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
  nowIso = new Date().toISOString(),
}) {
  if (!canCallerDispatch(caller)) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Only Administrators or Department Managers may assign officers to emergencies.',
      },
    }
  }

  const incidentId = String(payload.incidentId || '').trim()
  const officerId = String(payload.officerId || '').trim()
  const assignedRole = String(payload.assignedRole || 'Lead Traffic Officer').trim()
  const overrideWorkloadLimit = Boolean(payload.overrideWorkloadLimit)
  const overrideReason = String(payload.overrideReason || '').trim().slice(0, 300)
  const idempotencyKey = String(payload.idempotencyKey || '').trim().slice(0, 128)

  if (!incidentId || !officerId) {
    return {
      statusCode: 400,
      body: {
        success: false,
        code: 'VALIDATION_ERROR',
        error: 'Both incidentId and officerId are required.',
      },
    }
  }

  if (!EMERGENCY_RESPONSE_ROLE_LIST.includes(assignedRole)) {
    return {
      statusCode: 400,
      body: {
        success: false,
        code: 'INVALID_ROLE',
        error: `Invalid assignedRole "${assignedRole}".`,
      },
    }
  }

  if (overrideWorkloadLimit && overrideReason.length < 5) {
    return {
      statusCode: 400,
      body: {
        success: false,
        code: 'OVERRIDE_REASON_REQUIRED',
        error: 'A supervisor override reason (at least 5 characters) is mandatory when exceeding an officer workload limit.',
      },
    }
  }

  const assignmentsCol = db.collection(EMERGENCY_COLLECTIONS.ASSIGNMENTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)

  // Idempotency guard for repeated dispatch clicks
  if (idempotencyKey) {
    const existingKeySnap = await assignmentsCol
      .where('idempotencyKey', '==', idempotencyKey)
      .limit(1)
      .get()
    if (!existingKeySnap.empty) {
      const existing = existingKeySnap.docs[0].data() || {}
      return {
        statusCode: 200,
        body: {
          success: true,
          deduplicated: true,
          data: existing,
          message: `Duplicate assignment request ignored; returning ${existing.assignmentId}.`,
        },
      }
    }
  }

  const officerRef = await resolveOfficerProfileRef(db, officerId)
  if (!officerRef) {
    return {
      statusCode: 404,
      body: {
        success: false,
        code: 'OFFICER_NOT_FOUND',
        error: `Target officer ${officerId} was not found in Official Management.`,
      },
    }
  }

  const roleSpec = EMERGENCY_RESPONSE_ROLE_MAP[assignedRole]
  const isLeadRole = Boolean(roleSpec?.isLead)
  const assignmentId = generateEmergencyAssignmentId()

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const incRef = incidentsCol.doc(incidentId)
      const [incSnap, officerSnap, officerAssignmentsSnap, incidentAssignmentsSnap] =
        await Promise.all([
          tx.get(incRef),
          tx.get(officerRef),
          tx.get(assignmentsCol.where('officerId', '==', officerId)),
          tx.get(assignmentsCol.where('incidentId', '==', incidentId)),
        ])

      if (!incSnap.exists) {
        const e = new Error(`Master Incident ${incidentId} not found.`)
        e.statusCode = 404
        e.code = 'INCIDENT_NOT_FOUND'
        throw e
      }
      if (!officerSnap.exists) {
        const e = new Error(`Officer ${officerId} not found.`)
        e.statusCode = 404
        e.code = 'OFFICER_NOT_FOUND'
        throw e
      }

      const incData = incSnap.data() || {}
      const officerData = officerSnap.data() || {}

      if (incData.mergedInto) {
        const e = new Error(`Incident ${incidentId} was merged into ${incData.mergedInto}.`)
        e.statusCode = 409
        e.code = 'INCIDENT_MERGED'
        throw e
      }
      if (TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(incData.status)) {
        const e = new Error(`Cannot assign officers to a ${incData.status} incident.`)
        e.statusCode = 409
        e.code = 'INCIDENT_NOT_ASSIGNABLE'
        throw e
      }
      if (officerData.role !== 'office' || officerData.accountStatus !== 'active') {
        const e = new Error('Target user is not an active Traffic Official.')
        e.statusCode = 403
        e.code = 'OFFICER_UNAUTHORIZED'
        throw e
      }

      const staffRole = resolveStaffRole({
        staffRole: officerData.staffRole,
        roleKey: officerData.role,
      })
      if (!roleSpec.requiredStaffRoles.includes(staffRole)) {
        const e = new Error(
          `Officer role "${staffRole}" is not authorized for "${assignedRole}".`
        )
        e.statusCode = 403
        e.code = 'ROLE_UNAUTHORIZED'
        throw e
      }

      const dept = String(officerData.department || 'Traffic Enforcement').trim()
      if (!FIELD_DISPATCH_DEPARTMENTS.has(dept)) {
        const e = new Error(`Department "${dept}" is not authorized for field emergency dispatch.`)
        e.statusCode = 403
        e.code = 'DEPARTMENT_UNAUTHORIZED'
        throw e
      }

      const availability = normalizeOfficerAvailability(officerData)
      if (
        availability === OFFICER_AVAILABILITY_STATUS.OFF_DUTY ||
        availability === OFFICER_AVAILABILITY_STATUS.UNAVAILABLE ||
        (availability === OFFICER_AVAILABILITY_STATUS.BUSY && !overrideWorkloadLimit)
      ) {
        const e = new Error(
          `Officer is currently ${availability} and cannot receive a routine assignment.`
        )
        e.statusCode = 409
        e.code = 'OFFICER_UNAVAILABLE'
        throw e
      }

      // Check duplicate active offer/assignment on the same incident
      const existingIncidentAsns = incidentAssignmentsSnap.docs.map((d) => d.data() || {})
      const duplicateOnIncident = existingIncidentAsns.find(
        (a) =>
          a.officerId === officerId &&
          [ASSIGNMENT_STATUS.PENDING, ASSIGNMENT_STATUS.OFFERED, ASSIGNMENT_STATUS.ACCEPTED].includes(
            a.status
          )
      )
      if (duplicateOnIncident) {
        const e = new Error(
          `Officer already has an active ${duplicateOnIncident.status} assignment (${duplicateOnIncident.assignmentId}) for ${incidentId}.`
        )
        e.statusCode = 409
        e.code = 'DUPLICATE_ASSIGNMENT'
        throw e
      }

      // If assigning Lead role, ensure no Lead has already accepted
      if (isLeadRole && incData.leadOfficerId && incData.leadOfficerId !== officerId) {
        const e = new Error(
          `Incident ${incidentId} already has an accepted Lead Traffic Officer (${incData.leadOfficerId}).`
        )
        e.statusCode = 409
        e.code = 'LEAD_ALREADY_ASSIGNED'
        throw e
      }

      // Server-side workload limit check
      const officerAcceptedCount = officerAssignmentsSnap.docs
        .map((d) => d.data() || {})
        .filter((a) => a.status === ASSIGNMENT_STATUS.ACCEPTED).length
      const maxWorkload = resolveOfficerMaxWorkload(officerData)
      if (officerAcceptedCount >= maxWorkload && !overrideWorkloadLimit) {
        const e = new Error(
          `Officer has reached configured workload limit (${officerAcceptedCount}/${maxWorkload}). Supervisor override with reason is required.`
        )
        e.statusCode = 409
        e.code = 'WORKLOAD_LIMIT_EXCEEDED'
        throw e
      }

      const assignmentDoc = {
        assignmentId,
        incidentId,
        officerId,
        officerName: String(officerData.name || officerId).slice(0, 100),
        officerEmployeeId: String(officerData.employeeId || officerData.badgeNumber || '').slice(0, 40),
        officerDesignation: String(officerData.designation || 'Traffic Police Officer').slice(0, 80),
        officerDepartment: dept.slice(0, 80),
        officerZone: String(officerData.assignedZone || '').slice(0, 100),
        assignedRole,
        isLeadRole,
        assignedBy: caller.uid,
        assignedByName: String(caller.name || caller.uid).slice(0, 100),
        status: ASSIGNMENT_STATUS.OFFERED,
        offeredAt: serverTimestampFn(),
        respondedAt: null,
        acceptedAt: null,
        rejectedAt: null,
        rejectionReason: '',
        overrideWorkloadLimit,
        overrideReason: overrideWorkloadLimit ? overrideReason : '',
        idempotencyKey,
        history: [
          {
            status: ASSIGNMENT_STATUS.OFFERED,
            by: caller.uid,
            role: caller.roleDir,
            at: nowIso,
            note: overrideWorkloadLimit
              ? `Offered as ${assignedRole} (Workload override: ${overrideReason})`
              : `Offered as ${assignedRole}`,
          },
        ],
        incidentType: String(incData.incidentType || '').slice(0, 80),
        incidentPriority: String(incData.priority || 'medium').slice(0, 20),
        incidentTitle: String(incData.title || incData.incidentType || '').slice(0, 160),
        incidentAddress: String(incData.address || '').slice(0, 300),
        incidentDescription: String(incData.description || '').slice(0, 500),
        incidentTotalReports: Number(incData.totalReports || 1),
        createdAt: serverTimestampFn(),
        updatedAt: serverTimestampFn(),
      }

      const nextOfferedIds = sanitizeStringArray(
        [...(Array.isArray(incData.offeredOfficerIds) ? incData.offeredOfficerIds : []), officerId],
        50,
        128
      )
      const nextActiveAsnIds = sanitizeStringArray(
        [...(Array.isArray(incData.activeAssignmentIds) ? incData.activeAssignmentIds : []), assignmentId],
        50,
        64
      )
      let nextIncStatus = incData.status
      if (
        incData.status === EMERGENCY_STATUS.VERIFIED ||
        incData.status === EMERGENCY_STATUS.PENDING_ASSIGNMENT
      ) {
        nextIncStatus = EMERGENCY_STATUS.ASSIGNED
      }

      tx.set(assignmentsCol.doc(assignmentId), assignmentDoc)
      tx.update(incRef, {
        status: nextIncStatus,
        offeredOfficerIds: nextOfferedIds,
        activeAssignmentIds: nextActiveAsnIds,
        reassignmentRequired: false,
        updatedAt: serverTimestampFn(),
      })

      const logId = generateEmergencyAuditLogId()
      tx.set(auditCol.doc(logId), {
        logId,
        incidentId,
        action: EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_OFFERED,
        performedBy: caller.uid,
        performedByRole: caller.roleDir,
        previousValue: `incidentStatus=${incData.status}`,
        newValue: `assignmentId=${assignmentId}; officerId=${officerId}; role=${assignedRole}; override=${overrideWorkloadLimit}`,
        timestamp: serverTimestampFn(),
      })

      if (overrideWorkloadLimit) {
        const ovLogId = generateEmergencyAuditLogId()
        tx.set(auditCol.doc(ovLogId), {
          logId: ovLogId,
          incidentId,
          action: EMERGENCY_AUDIT_ACTIONS.WORKLOAD_LIMIT_OVERRIDDEN,
          performedBy: caller.uid,
          performedByRole: caller.roleDir,
          previousValue: `activeCount=${officerAcceptedCount}; maxWorkload=${maxWorkload}`,
          newValue: `assignmentId=${assignmentId}; officerId=${officerId}; reason=${overrideReason}`,
          timestamp: serverTimestampFn(),
        })
      }

      return {
        assignmentId,
        incidentId,
        officerId,
        assignedRole,
        isLeadRole,
        status: ASSIGNMENT_STATUS.OFFERED,
        incidentStatus: nextIncStatus,
        overrideWorkloadLimit,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: txResult,
        message: `Assignment offer ${txResult.assignmentId} (${txResult.assignedRole}) sent to officer ${officerId}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: err?.statusCode || 400,
      body: {
        success: false,
        code: err?.code || 'ASSIGNMENT_CREATE_FAILED',
        error: err?.message || 'Failed to create emergency assignment.',
      },
    }
  }
}

/**
 * Step 5: Assigned Officer accepts an incoming emergency assignment offer.
 * Uses an atomic transactional lead-lock on `emergencyIncidents/{incidentId}.leadOfficerId`
 * so concurrent acceptance of the same lead incident succeeds for ONLY the first officer
 * and returns 409 ASSIGNMENT_ALREADY_TAKEN for any competing officer.
 * Never marks the incident RESOLVED upon acceptance.
 */
export async function acceptEmergencyAssignmentTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
  nowIso = new Date().toISOString(),
}) {
  if (!caller || caller.roleDir !== 'office' || !caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Only authenticated Traffic Officials may accept assignment offers.',
      },
    }
  }

  const assignmentId = String(payload.assignmentId || '').trim()
  if (!assignmentId) {
    return {
      statusCode: 400,
      body: { success: false, error: 'assignmentId is required.' },
    }
  }

  const assignmentsCol = db.collection(EMERGENCY_COLLECTIONS.ASSIGNMENTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)
  const officerRef = await resolveOfficerProfileRef(db, caller.uid)
  if (!officerRef) {
    return {
      statusCode: 404,
      body: { success: false, error: 'Officer profile not found.' },
    }
  }

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const asnRef = assignmentsCol.doc(assignmentId)
      const [asnSnap, officerSnap, officerAsnsSnap] = await Promise.all([
        tx.get(asnRef),
        tx.get(officerRef),
        tx.get(
          assignmentsCol
            .where('officerId', '==', caller.uid)
            .where('status', '==', ASSIGNMENT_STATUS.ACCEPTED)
        ),
      ])
      const currentAcceptedIds = officerAsnsSnap.docs.map((d) => d.id)

      if (!asnSnap.exists) {
        const e = new Error(`Assignment ${assignmentId} not found.`)
        e.statusCode = 404
        e.code = 'ASSIGNMENT_NOT_FOUND'
        throw e
      }
      const asnData = asnSnap.data() || {}
      if (asnData.officerId !== caller.uid) {
        const e = new Error('Forbidden: You can only accept assignments offered to you.')
        e.statusCode = 403
        e.code = 'FORBIDDEN'
        throw e
      }

      // Idempotent repeated accept returns cleanly without double-counting workload
      if (asnData.status === ASSIGNMENT_STATUS.ACCEPTED) {
        return {
          deduplicated: true,
          assignmentId,
          incidentId: asnData.incidentId,
          status: ASSIGNMENT_STATUS.ACCEPTED,
          assignedRole: asnData.assignedRole,
        }
      }

      if (
        asnData.status !== ASSIGNMENT_STATUS.OFFERED &&
        asnData.status !== ASSIGNMENT_STATUS.PENDING
      ) {
        const e = new Error(
          `Assignment ${assignmentId} is ${asnData.status} and can no longer be accepted.`
        )
        e.statusCode = 409
        e.code = 'ASSIGNMENT_NOT_OFFERED'
        throw e
      }

      const incRef = incidentsCol.doc(asnData.incidentId)
      const incSnap = await tx.get(incRef)
      if (!incSnap.exists) {
        const e = new Error(`Master Incident ${asnData.incidentId} not found.`)
        e.statusCode = 404
        throw e
      }
      const incData = incSnap.data() || {}
      if (incData.mergedInto || TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES.includes(incData.status)) {
        const e = new Error(`Incident ${asnData.incidentId} is no longer open for assignment.`)
        e.statusCode = 409
        e.code = 'INCIDENT_CLOSED'
        throw e
      }

      const isLead = Boolean(asnData.isLeadRole || asnData.assignedRole === 'Lead Traffic Officer')
      // Atomic concurrency lock for Lead Traffic Officer
      if (isLead && incData.leadOfficerId && incData.leadOfficerId !== caller.uid) {
        const e = new Error(
          `Lead assignment for ${asnData.incidentId} was already accepted by another officer.`
        )
        e.statusCode = 409
        e.code = 'ASSIGNMENT_ALREADY_TAKEN'
        throw e
      }

      const officerData = officerSnap.exists ? officerSnap.data() || {} : {}
      const availability = normalizeOfficerAvailability(officerData)
      if (
        availability === OFFICER_AVAILABILITY_STATUS.OFF_DUTY ||
        availability === OFFICER_AVAILABILITY_STATUS.UNAVAILABLE
      ) {
        const e = new Error(
          `Cannot accept assignment while your availability is ${availability}. Switch to AVAILABLE or ON_DUTY first.`
        )
        e.statusCode = 409
        e.code = 'OFFICER_OFFLINE'
        throw e
      }

      const maxWorkload = resolveOfficerMaxWorkload(officerData)
      const activeBefore = currentAcceptedIds.filter((id) => id !== assignmentId).length
      if (activeBefore >= maxWorkload && !asnData.overrideWorkloadLimit) {
        const e = new Error(
          `Workload limit reached (${activeBefore}/${maxWorkload}). Supervisor override is required.`
        )
        e.statusCode = 409
        e.code = 'WORKLOAD_LIMIT_EXCEEDED'
        throw e
      }

      const newActiveCount = activeBefore + 1
      const nextOfficerAvailability =
        newActiveCount >= maxWorkload
          ? OFFICER_AVAILABILITY_STATUS.BUSY
          : OFFICER_AVAILABILITY_STATUS.ON_DUTY

      const history = Array.isArray(asnData.history) ? asnData.history : []
      const nextHistory = [
        ...history,
        {
          status: ASSIGNMENT_STATUS.ACCEPTED,
          by: caller.uid,
          role: 'office',
          at: nowIso,
          note: `Accepted by ${caller.name || caller.uid}`,
        },
      ].slice(-40)

      const nextAssignedOfficers = sanitizeStringArray(
        [...(Array.isArray(incData.assignedOfficers) ? incData.assignedOfficers : []), caller.uid],
        50,
        128
      )
      const nextAssignedTeams = sanitizeStringArray(
        [
          ...(Array.isArray(incData.assignedTeams) ? incData.assignedTeams : []),
          officerData.department || asnData.officerDepartment || 'Traffic Enforcement',
        ],
        20,
        100
      )
      const nextOfferedIds = (Array.isArray(incData.offeredOfficerIds) ? incData.offeredOfficerIds : []).filter(
        (u) => u !== caller.uid
      )

      // Never mark incident RESOLVED on acceptance; advance to ACCEPTED if still earlier in workflow
      const nextIncStatus = [
        EMERGENCY_STATUS.VERIFIED,
        EMERGENCY_STATUS.PENDING_ASSIGNMENT,
        EMERGENCY_STATUS.ASSIGNED,
      ].includes(incData.status)
        ? EMERGENCY_STATUS.ACCEPTED
        : incData.status

      const incUpdates = {
        status: nextIncStatus,
        assignedOfficers: nextAssignedOfficers,
        assignedTeams: nextAssignedTeams,
        offeredOfficerIds: nextOfferedIds,
        reassignmentRequired: false,
        updatedAt: serverTimestampFn(),
      }
      if (isLead) {
        incUpdates.leadOfficerId = caller.uid
        incUpdates.leadAssignmentId = assignmentId
      }

      tx.update(asnRef, {
        status: ASSIGNMENT_STATUS.ACCEPTED,
        acceptedAt: serverTimestampFn(),
        respondedAt: serverTimestampFn(),
        history: nextHistory,
        updatedAt: serverTimestampFn(),
      })
      tx.update(incRef, incUpdates)
      tx.update(officerRef, {
        activeEmergencyCount: newActiveCount,
        availabilityStatus: nextOfficerAvailability,
        availabilityUpdatedAt: serverTimestampFn(),
        updatedAt: serverTimestampFn(),
      })

      const logId = generateEmergencyAuditLogId()
      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: asnData.incidentId,
        action: EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_ACCEPTED,
        performedBy: caller.uid,
        performedByRole: 'office',
        previousValue: `assignmentId=${assignmentId}; status=${asnData.status}; incidentStatus=${incData.status}`,
        newValue: `status=${ASSIGNMENT_STATUS.ACCEPTED}; incidentStatus=${nextIncStatus}; activeWorkload=${newActiveCount}/${maxWorkload}`,
        timestamp: serverTimestampFn(),
      })

      return {
        deduplicated: false,
        assignmentId,
        incidentId: asnData.incidentId,
        status: ASSIGNMENT_STATUS.ACCEPTED,
        incidentStatus: nextIncStatus,
        leadOfficerId: isLead ? caller.uid : incData.leadOfficerId || null,
        activeEmergencyCount: newActiveCount,
        availabilityStatus: nextOfficerAvailability,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        deduplicated: Boolean(txResult.deduplicated),
        data: txResult,
        message: txResult.deduplicated
          ? `Assignment ${assignmentId} was already accepted.`
          : `Assignment ${assignmentId} accepted for incident ${txResult.incidentId}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: err?.statusCode || 400,
      body: {
        success: false,
        code: err?.code || 'ASSIGNMENT_ACCEPT_FAILED',
        error: err?.message || 'Failed to accept assignment.',
      },
    }
  }
}

/**
 * Step 5: Assigned Officer rejects an incoming assignment offer with mandatory reason.
 * Releases the offer, preserves assignment history, keeps the incident open & visible,
 * and flags reassignmentRequired for the Dispatch Center.
 */
export async function rejectEmergencyAssignmentTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
  nowIso = new Date().toISOString(),
}) {
  if (!caller || caller.roleDir !== 'office' || !caller.uid) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Only authenticated Traffic Officials may reject assignment offers.',
      },
    }
  }

  const assignmentId = String(payload.assignmentId || '').trim()
  const rejectionReason = String(payload.rejectionReason || '').trim().slice(0, 500)
  if (!assignmentId) {
    return {
      statusCode: 400,
      body: { success: false, error: 'assignmentId is required.' },
    }
  }
  if (rejectionReason.length < 5) {
    return {
      statusCode: 400,
      body: {
        success: false,
        code: 'REJECTION_REASON_REQUIRED',
        error: 'A clear rejection reason (at least 5 characters) is mandatory.',
      },
    }
  }

  const assignmentsCol = db.collection(EMERGENCY_COLLECTIONS.ASSIGNMENTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const asnRef = assignmentsCol.doc(assignmentId)
      const asnSnap = await tx.get(asnRef)
      if (!asnSnap.exists) {
        const e = new Error(`Assignment ${assignmentId} not found.`)
        e.statusCode = 404
        throw e
      }
      const asnData = asnSnap.data() || {}
      if (asnData.officerId !== caller.uid) {
        const e = new Error('Forbidden: You can only reject assignments offered to you.')
        e.statusCode = 403
        throw e
      }
      if (
        asnData.status !== ASSIGNMENT_STATUS.OFFERED &&
        asnData.status !== ASSIGNMENT_STATUS.PENDING
      ) {
        const e = new Error(`Assignment ${assignmentId} is ${asnData.status} and cannot be rejected.`)
        e.statusCode = 409
        throw e
      }

      const incRef = incidentsCol.doc(asnData.incidentId)
      const incSnap = await tx.get(incRef)
      const incData = incSnap.exists ? incSnap.data() || {} : null

      const history = Array.isArray(asnData.history) ? asnData.history : []
      const nextHistory = [
        ...history,
        {
          status: ASSIGNMENT_STATUS.REJECTED,
          by: caller.uid,
          role: 'office',
          at: nowIso,
          note: rejectionReason,
        },
      ].slice(-40)

      tx.update(asnRef, {
        status: ASSIGNMENT_STATUS.REJECTED,
        rejectedAt: serverTimestampFn(),
        respondedAt: serverTimestampFn(),
        rejectionReason,
        history: nextHistory,
        updatedAt: serverTimestampFn(),
      })

      let nextIncStatus = incData?.status || EMERGENCY_STATUS.PENDING_ASSIGNMENT
      if (incData) {
        const remainingOffered = (Array.isArray(incData.offeredOfficerIds) ? incData.offeredOfficerIds : []).filter(
          (u) => u !== caller.uid
        )
        const hasAccepted =
          Array.isArray(incData.assignedOfficers) && incData.assignedOfficers.length > 0
        if (!hasAccepted && incData.status === EMERGENCY_STATUS.ASSIGNED) {
          nextIncStatus = EMERGENCY_STATUS.PENDING_ASSIGNMENT
        }
        tx.update(incRef, {
          status: nextIncStatus,
          offeredOfficerIds: remainingOffered,
          reassignmentRequired: true,
          updatedAt: serverTimestampFn(),
        })
      }

      const logId = generateEmergencyAuditLogId()
      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: asnData.incidentId,
        action: EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_REJECTED,
        performedBy: caller.uid,
        performedByRole: 'office',
        previousValue: `assignmentId=${assignmentId}; status=${asnData.status}`,
        newValue: `status=${ASSIGNMENT_STATUS.REJECTED}; reason=${rejectionReason.slice(0, 200)}`,
        timestamp: serverTimestampFn(),
      })

      return {
        assignmentId,
        incidentId: asnData.incidentId,
        status: ASSIGNMENT_STATUS.REJECTED,
        incidentStatus: nextIncStatus,
        rejectionReason,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: txResult,
        message: `Assignment ${assignmentId} rejected. Incident ${txResult.incidentId} remains open for reassignment.`,
      },
    }
  } catch (err) {
    return {
      statusCode: err?.statusCode || 400,
      body: {
        success: false,
        error: err?.message || 'Failed to reject assignment.',
      },
    }
  }
}

/**
 * Step 5: Admin / Department Manager updates assignment lifecycle
 * (CANCELLED, REASSIGNMENT_REQUIRED, or COMPLETED), releasing workload safely
 * and preserving full assignment history.
 */
export async function updateAssignmentLifecycleTransaction({
  db,
  caller,
  payload = {},
  serverTimestampFn = () => FieldValue.serverTimestamp(),
  nowIso = new Date().toISOString(),
}) {
  if (!canCallerDispatch(caller)) {
    return {
      statusCode: 403,
      body: {
        success: false,
        code: 'FORBIDDEN',
        error: 'Forbidden: Only Administrators or Department Managers may update assignment lifecycle.',
      },
    }
  }

  const assignmentId = String(payload.assignmentId || '').trim()
  const nextStatus = String(payload.nextStatus || '').trim().toUpperCase()
  const reason = String(payload.reason || '').trim().slice(0, 500)

  if (
    !assignmentId ||
    ![
      ASSIGNMENT_STATUS.CANCELLED,
      ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
      ASSIGNMENT_STATUS.COMPLETED,
    ].includes(nextStatus)
  ) {
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'Valid assignmentId and nextStatus (CANCELLED, REASSIGNMENT_REQUIRED, COMPLETED) are required.',
      },
    }
  }

  const assignmentsCol = db.collection(EMERGENCY_COLLECTIONS.ASSIGNMENTS)
  const incidentsCol = db.collection(EMERGENCY_COLLECTIONS.INCIDENTS)
  const auditCol = db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS)

  const preSnap = await assignmentsCol.doc(assignmentId).get()
  if (!preSnap.exists) {
    return {
      statusCode: 404,
      body: { success: false, error: `Assignment ${assignmentId} not found.` },
    }
  }
  const targetOfficerUid = preSnap.data()?.officerId
  const officerRef = await resolveOfficerProfileRef(db, targetOfficerUid)
  const officerAcceptedSnap = await assignmentsCol
    .where('officerId', '==', targetOfficerUid)
    .where('status', '==', ASSIGNMENT_STATUS.ACCEPTED)
    .get()
  const acceptedIds = officerAcceptedSnap.docs.map((d) => d.id)

  try {
    const txResult = await db.runTransaction(async (tx) => {
      const asnRef = assignmentsCol.doc(assignmentId)
      const asnSnap = await tx.get(asnRef)
      if (!asnSnap.exists) {
        throw new Error(`Assignment ${assignmentId} not found.`)
      }
      const asnData = asnSnap.data() || {}
      if (!canTransitionAssignmentStatus(asnData.status, nextStatus)) {
        const e = new Error(`Transition ${asnData.status} -> ${nextStatus} is not permitted.`)
        e.statusCode = 409
        throw e
      }

      const incRef = incidentsCol.doc(asnData.incidentId)
      const [incSnap, officerSnap] = await Promise.all([
        tx.get(incRef),
        officerRef ? tx.get(officerRef) : Promise.resolve(null),
      ])

      const history = Array.isArray(asnData.history) ? asnData.history : []
      const nextHistory = [
        ...history,
        {
          status: nextStatus,
          by: caller.uid,
          role: caller.roleDir,
          at: nowIso,
          note: reason || `Status updated to ${nextStatus} by supervisor`,
        },
      ].slice(-40)

      tx.update(asnRef, {
        status: nextStatus,
        history: nextHistory,
        updatedAt: serverTimestampFn(),
      })

      if (incSnap?.exists) {
        const incData = incSnap.data() || {}
        const incUpdates = { updatedAt: serverTimestampFn() }
        if (
          nextStatus === ASSIGNMENT_STATUS.CANCELLED ||
          nextStatus === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED
        ) {
          const remainingOfficers = (Array.isArray(incData.assignedOfficers) ? incData.assignedOfficers : []).filter(
            (u) => u !== targetOfficerUid
          )
          const remainingOffered = (Array.isArray(incData.offeredOfficerIds) ? incData.offeredOfficerIds : []).filter(
            (u) => u !== targetOfficerUid
          )
          incUpdates.assignedOfficers = remainingOfficers
          incUpdates.offeredOfficerIds = remainingOffered
          if (incData.leadOfficerId === targetOfficerUid) {
            incUpdates.leadOfficerId = null
            incUpdates.leadAssignmentId = null
          }
          if (nextStatus === ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED) {
            incUpdates.reassignmentRequired = true
          }
          if (
            remainingOfficers.length === 0 &&
            [EMERGENCY_STATUS.ASSIGNED, EMERGENCY_STATUS.ACCEPTED].includes(incData.status)
          ) {
            incUpdates.status = EMERGENCY_STATUS.PENDING_ASSIGNMENT
          }
        }
        tx.update(incRef, incUpdates)
      }

      if (officerSnap?.exists && officerRef && asnData.status === ASSIGNMENT_STATUS.ACCEPTED) {
        const officerData = officerSnap.data() || {}
        const remainingCount = acceptedIds.filter((id) => id !== assignmentId).length
        const maxWorkload = resolveOfficerMaxWorkload(officerData)
        const curAvail = normalizeOfficerAvailability(officerData)
        const officerUpdates = {
          activeEmergencyCount: remainingCount,
          updatedAt: serverTimestampFn(),
        }
        if (curAvail === OFFICER_AVAILABILITY_STATUS.BUSY && remainingCount < maxWorkload) {
          officerUpdates.availabilityStatus = OFFICER_AVAILABILITY_STATUS.AVAILABLE
          officerUpdates.availabilityUpdatedAt = serverTimestampFn()
        }
        tx.update(officerRef, officerUpdates)
      }

      const auditAction =
        nextStatus === ASSIGNMENT_STATUS.CANCELLED
          ? EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_CANCELLED
          : nextStatus === ASSIGNMENT_STATUS.COMPLETED
            ? EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_COMPLETED
            : EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_REASSIGNMENT_REQUIRED

      const logId = generateEmergencyAuditLogId()
      tx.set(auditCol.doc(logId), {
        logId,
        incidentId: asnData.incidentId,
        action: auditAction,
        performedBy: caller.uid,
        performedByRole: caller.roleDir,
        previousValue: `assignmentId=${assignmentId}; status=${asnData.status}`,
        newValue: `status=${nextStatus}; reason=${reason || 'Supervisor lifecycle update'}`,
        timestamp: serverTimestampFn(),
      })

      return {
        assignmentId,
        incidentId: asnData.incidentId,
        previousStatus: asnData.status,
        status: nextStatus,
      }
    })

    return {
      statusCode: 200,
      body: {
        success: true,
        data: txResult,
        message: `Assignment ${assignmentId} updated from ${txResult.previousStatus} to ${txResult.status}.`,
      },
    }
  } catch (err) {
    return {
      statusCode: err?.statusCode || 400,
      body: {
        success: false,
        error: err?.message || 'Failed to update assignment lifecycle.',
      },
    }
  }
}

/**
 * Vercel Serverless Function handler for privileged Emergency Management
 * database operations (Steps 2, 3, 4, and 5).
 *
 * Uses Firebase Admin SDK credentials strictly from server-side Vercel
 * Secret environment variables; never exposes credentials to the client.
 */
export async function handleEmergencyAdminRequest(req, res, envSource = process.env) {
  if (req.method === 'GET') {
    return sendJson(res, 200, {
      configured: isEmergencyAdminSdkConfigured(envSource),
      provider: 'Firebase Admin SDK',
      module: 'Emergency Management',
    })
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      success: false,
      error: 'Method not allowed. Use POST with Firebase ID Token.',
    })
  }

  const services = getAdminServices(envSource)
  if (!services) {
    return sendJson(res, 503, {
      success: false,
      code: 'ADMIN_SDK_NOT_CONFIGURED',
      error:
        'Firebase Admin SDK credentials are not configured in server environment variables.',
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
  if (!idToken) {
    return sendJson(res, 401, {
      success: false,
      error: 'Missing Firebase Authentication Bearer token.',
    })
  }

  try {
    const decoded = await services.auth.verifyIdToken(idToken, true)
    const caller = await resolveCallerContext(services.db, decoded.uid)
    if (!caller) {
      return sendJson(res, 403, {
        success: false,
        error: 'Caller profile is inactive or unprovisioned in Firestore.',
      })
    }

    const body = await readJsonBody(req)
    const action = String(body.action || '').trim()

    if (action === 'submitCitizenEmergencySos') {
      const outcome = await processCitizenSosWithDuplicateDetection({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'reviewDuplicateReport') {
      const outcome = await reviewDuplicateReportTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'mergeMasterIncidents') {
      const outcome = await mergeMasterIncidentsTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'relinkEmergencyReport') {
      const outcome = await relinkReportTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'updateOfficerAvailability') {
      const outcome = await updateOfficerAvailabilityTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'createEmergencyAssignment') {
      const outcome = await createEmergencyAssignmentTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'acceptEmergencyAssignment') {
      const outcome = await acceptEmergencyAssignmentTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'rejectEmergencyAssignment') {
      const outcome = await rejectEmergencyAssignmentTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'updateAssignmentLifecycle') {
      const outcome = await updateAssignmentLifecycleTransaction({
        db: services.db,
        caller,
        payload: body,
      })
      return sendJson(res, outcome.statusCode, outcome.body)
    }

    if (action === 'createMasterIncident') {
      if (caller.roleDir !== 'admin') {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Only Administrators may create Master Emergency Incidents.',
        })
      }

      const validation = validateMasterIncidentInput(body)
      if (!validation.valid) {
        return sendJson(res, 400, {
          success: false,
          error: 'Invalid Master Incident payload.',
          fieldErrors: validation.errors,
        })
      }

      const incidentId = generateMasterIncidentId()
      const logId = generateEmergencyAuditLogId()
      const initialStatus =
        body.status && ['REPORTED', 'UNDER_REVIEW', 'VERIFIED', 'PENDING_ASSIGNMENT'].includes(body.status)
          ? body.status
          : EMERGENCY_STATUS.REPORTED

      const incidentDoc = {
        incidentId,
        incidentType: String(body.incidentType).trim(),
        title: String(body.title).trim(),
        description: String(body.description).trim(),
        priority: String(body.priority).trim().toLowerCase(),
        status: initialStatus,
        latitude: Number(body.latitude),
        longitude: Number(body.longitude),
        address: String(body.address).trim(),
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        firstReportedAt: FieldValue.serverTimestamp(),
        totalReports: 0,
        linkedReportIds: [],
        originalReportTimestamps: [],
        evidenceReferences: sanitizeEvidenceList(body.evidenceReferences),
        assignedOfficers: [],
        assignedTeams: [],
        verifiedBy: initialStatus === EMERGENCY_STATUS.VERIFIED ? caller.uid : null,
        resolutionDetails: '',
        mergedInto: null,
        mergedFromIncidentIds: [],
        duplicateReviewCount: 0,
      }

      const batch = services.db.batch()
      batch.set(
        services.db.collection(EMERGENCY_COLLECTIONS.INCIDENTS).doc(incidentId),
        incidentDoc
      )
      batch.set(
        services.db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS).doc(logId),
        {
          logId,
          incidentId,
          action: EMERGENCY_AUDIT_ACTIONS.INCIDENT_CREATED,
          performedBy: caller.uid,
          performedByRole: caller.roleDir,
          previousValue: '',
          newValue: `status=${initialStatus}; priority=${incidentDoc.priority}`,
          timestamp: FieldValue.serverTimestamp(),
        }
      )
      await batch.commit()

      return sendJson(res, 200, {
        success: true,
        data: { incidentId, status: initialStatus, priority: incidentDoc.priority },
        message: `Master Emergency Incident ${incidentId} created.`,
      })
    }

    if (action === 'linkReportToIncident') {
      if (caller.roleDir !== 'admin') {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Only Administrators may link citizen reports to Master Incidents.',
        })
      }

      const reportId = String(body.reportId || '').trim()
      const incidentId = String(body.incidentId || '').trim()
      if (!reportId || !incidentId) {
        return sendJson(res, 400, {
          success: false,
          error: 'Both reportId and incidentId are required.',
        })
      }

      const reportRef = services.db.collection(EMERGENCY_COLLECTIONS.REPORTS).doc(reportId)
      const incidentRef = services.db.collection(EMERGENCY_COLLECTIONS.INCIDENTS).doc(incidentId)
      const logId = generateEmergencyAuditLogId()
      const logRef = services.db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS).doc(logId)

      const result = await services.db.runTransaction(async (tx) => {
        const [reportSnap, incidentSnap] = await Promise.all([
          tx.get(reportRef),
          tx.get(incidentRef),
        ])
        if (!reportSnap.exists) {
          throw new Error(`Emergency report ${reportId} not found.`)
        }
        if (!incidentSnap.exists) {
          throw new Error(`Master Incident ${incidentId} not found.`)
        }

        const reportData = reportSnap.data() || {}
        const incidentData = incidentSnap.data() || {}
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
        const nextLinked = existingLinked.includes(reportId)
          ? existingLinked
          : [...existingLinked, reportId].slice(0, 200)

        const mergedEvidence = sanitizeEvidenceList([
          ...(Array.isArray(incidentData.evidenceReferences) ? incidentData.evidenceReferences : []),
          ...(Array.isArray(reportData.imageReferences) ? reportData.imageReferences : []),
        ])

        tx.update(reportRef, {
          incidentId,
          verificationStatus: 'LINKED',
          linkedAt: FieldValue.serverTimestamp(),
          linkedBy: caller.uid,
          duplicateMatchStatus: DUPLICATE_MATCH_STATUS.MANUAL_LINKED,
        })
        tx.update(incidentRef, {
          totalReports: FieldValue.increment(1),
          linkedReportIds: nextLinked,
          evidenceReferences: mergedEvidence,
          updatedAt: FieldValue.serverTimestamp(),
        })
        tx.set(logRef, {
          logId,
          incidentId,
          action: EMERGENCY_AUDIT_ACTIONS.REPORT_LINKED,
          performedBy: caller.uid,
          performedByRole: caller.roleDir,
          previousValue: `totalReports=${incidentData.totalReports || 0}`,
          newValue: `reportId=${reportId}; totalReports=${(incidentData.totalReports || 0) + 1}`,
          timestamp: FieldValue.serverTimestamp(),
        })

        return {
          alreadyLinked: false,
          totalReports: (incidentData.totalReports || 0) + 1,
        }
      })

      return sendJson(res, 200, {
        success: true,
        data: result,
        message: `Report ${reportId} linked to Master Incident ${incidentId}.`,
      })
    }

    if (action === 'updateIncidentStatus') {
      if (caller.roleDir === 'citizen') {
        return sendJson(res, 403, {
          success: false,
          error: 'Forbidden: Citizens cannot modify Master Incident statuses.',
        })
      }

      const incidentId = String(body.incidentId || '').trim()
      const nextStatus = String(body.nextStatus || '').trim()
      const resolutionDetails = String(body.resolutionDetails || '').trim().slice(0, 1500)
      if (!incidentId || !nextStatus) {
        return sendJson(res, 400, {
          success: false,
          error: 'Both incidentId and nextStatus are required.',
        })
      }

      const incidentRef = services.db.collection(EMERGENCY_COLLECTIONS.INCIDENTS).doc(incidentId)
      const logId = generateEmergencyAuditLogId()
      const logRef = services.db.collection(EMERGENCY_COLLECTIONS.AUDIT_LOGS).doc(logId)

      const result = await services.db.runTransaction(async (tx) => {
        const snap = await tx.get(incidentRef)
        if (!snap.exists) {
          throw new Error(`Master Incident ${incidentId} not found.`)
        }
        const data = snap.data() || {}

        if (
          caller.roleDir === 'office' &&
          (!Array.isArray(data.assignedOfficers) ||
            !data.assignedOfficers.includes(caller.uid))
        ) {
          throw new Error('Forbidden: Officer is not assigned to this incident.')
        }

        if (!canTransitionEmergencyStatus(data.status, nextStatus, caller.roleDir)) {
          throw new Error(
            `Status transition ${data.status} -> ${nextStatus} is not allowed for role ${caller.roleDir}.`
          )
        }

        // Read linked emergencyReports inside the transaction before any writes
        const linkedReportsQuery = services.db
          .collection(EMERGENCY_COLLECTIONS.REPORTS)
          .where('incidentId', '==', incidentId)
          .limit(50)
        const linkedReportSnaps = await tx.get(linkedReportsQuery)

        const updates = {
          status: nextStatus,
          updatedAt: FieldValue.serverTimestamp(),
        }
        if (caller.roleDir === 'admin' && nextStatus === EMERGENCY_STATUS.VERIFIED) {
          updates.verifiedBy = caller.uid
        }
        if (resolutionDetails) {
          updates.resolutionDetails = resolutionDetails
        }

        tx.update(incidentRef, updates)

        linkedReportSnaps.docs.forEach((rSnap) => {
          const reportPatch = {
            incidentStatus: nextStatus,
            statusUpdatedAt: FieldValue.serverTimestamp(),
          }
          if (resolutionDetails) {
            reportPatch.responseSummary = resolutionDetails.slice(0, 500)
          }
          tx.update(rSnap.ref, reportPatch)
        })

        tx.set(logRef, {
          logId,
          incidentId,
          action: EMERGENCY_AUDIT_ACTIONS.STATUS_UPDATED,
          performedBy: caller.uid,
          performedByRole: caller.roleDir,
          previousValue: data.status,
          newValue: nextStatus,
          timestamp: FieldValue.serverTimestamp(),
        })

        return {
          previousStatus: data.status,
          nextStatus,
          syncedReportsCount: linkedReportSnaps.size,
        }
      })

      return sendJson(res, 200, {
        success: true,
        data: result,
        message: `Incident ${incidentId} status updated to ${result.nextStatus}.`,
      })
    }

    return sendJson(res, 400, {
      success: false,
      error: `Unknown emergency-admin action "${action}".`,
    })
  } catch (err) {
    const isForbidden = String(err?.message || '').startsWith('Forbidden:')
    const statusCode =
      Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 500
        ? err.statusCode
        : isForbidden
          ? 403
          : 500
    return sendJson(res, statusCode, {
      success: false,
      error:
        statusCode < 500
          ? err?.message || 'Request rejected.'
          : 'Unexpected emergency backend error.',
    })
  }
}
