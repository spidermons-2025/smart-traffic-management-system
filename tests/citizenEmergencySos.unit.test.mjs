import test from 'node:test'
import assert from 'node:assert/strict'

import {
  CITIZEN_EMERGENCY_CATEGORIES,
  computeTrustedEmergencyPriority,
  EMERGENCY_STATUS,
  validateCitizenSosInput,
} from '../src/constants/emergencyConstants.js'
import {
  emergencyDataService,
  resetSosIdempotencyCache,
} from '../src/services/providers/firebase/emergencyDataService.js'
import {
  GEO_ACCURACY_WARNING_THRESHOLD_METERS,
  GEO_ERROR_CODES,
  requestCurrentLocation,
} from '../src/utils/geolocationHelper.js'

const MOCK_CITIZEN = {
  uid: 'uid-cit-test-1',
  id: 'uid-cit-test-1',
  role: 'citizen',
  fullName: 'Aarav Sen',
  email: 'aarav.sen@stms.demo',
  phone: '+91-9830011223',
}

const VALID_SOS_PAYLOAD = {
  incidentType: 'Road Accident',
  description: 'Two cars collided near Park Street crossing, blocking the northbound lane.',
  address: 'Park Street Crossing, Kolkata',
  latitude: 22.5529,
  longitude: 88.3526,
  locationSource: 'gps',
  locationAccuracyMeters: 18,
  incidentOccurredAt: '2026-12-15T10:15',
  additionalDetails: {
    vehiclesInvolved: '2',
    injuriesObserved: 'Minor injuries',
  },
}

function createMockBatchDeps({ failFirst = false, commitDelayMs = 0, liveAuthUid } = {}) {
  const commits = []
  let attempt = 0
  const tsSentinel = { _serverTimestamp: true }

  return {
    commits,
    deps: {
      db: { _mockDb: true },
      auth: {
        currentUser: {
          uid: liveAuthUid === undefined ? MOCK_CITIZEN.uid : liveAuthUid,
        },
      },
      serverTimestamp: () => tsSentinel,
      getIncidentRef: (_db, id) => ({ collection: 'emergencyIncidents', id }),
      getReportRef: (_db, id) => ({ collection: 'emergencyReports', id }),
      getAuditRef: (_db, id) => ({ collection: 'emergencyAuditLogs', id }),
      permanentStorageSupported: false,
      storageProviderId: 'spark-local-metadata',
      writeBatch: () => {
        const ops = []
        return {
          set(ref, data) {
            ops.push({ ref, data })
          },
          async commit() {
            attempt += 1
            if (commitDelayMs > 0) {
              await new Promise((resolve) => setTimeout(resolve, commitDelayMs))
            }
            if (failFirst && attempt === 1) {
              throw new Error('Simulated Firestore network outage')
            }
            commits.push(ops)
          },
        }
      },
    },
  }
}

test('Step 3 Categories: defines all 8 required citizen emergency categories and trusted priority rules', () => {
  const labels = CITIZEN_EMERGENCY_CATEGORIES.map((c) => c.label)
  assert.deepEqual(labels, [
    'Road Accident',
    'Medical Emergency',
    'Fire Emergency',
    'Flood / Waterlogging',
    'Road Blockage',
    'Vehicle Breakdown',
    'Dangerous Driving / Road Rage',
    'Other Emergency',
  ])

  assert.equal(computeTrustedEmergencyPriority('Medical Emergency', {}), 'critical')
  assert.equal(computeTrustedEmergencyPriority('Fire Emergency', {}), 'critical')
  assert.equal(computeTrustedEmergencyPriority('Vehicle Breakdown', {}), 'low')
  assert.equal(
    computeTrustedEmergencyPriority('Road Accident', {
      injuriesReported: 'Severe / Life-Threatening Injuries',
    }),
    'critical'
  )
  assert.equal(
    computeTrustedEmergencyPriority('Road Accident', { injuriesReported: 'No Injuries' }),
    'high'
  )
})

test('Authenticated emergency submission atomically writes Master Incident, Citizen Report, and Audit Log', async () => {
  resetSosIdempotencyCache()
  const { commits, deps } = createMockBatchDeps()

  // Client attempts to spoof priority='critical' on a Vehicle Breakdown
  const result = await emergencyDataService.submitCitizenEmergencySos(
    {
      ...VALID_SOS_PAYLOAD,
      incidentType: 'Vehicle Breakdown',
      priority: 'critical',
      imageReferences: ['fake://spoofed-image.jpg'],
    },
    MOCK_CITIZEN,
    { idempotencyKey: 'SOS-AUTH-1', _deps: deps }
  )

  assert.equal(result.success, true)
  assert.equal(commits.length, 1)
  assert.equal(commits[0].length, 3)

  const [incidentOp, reportOp, auditOp] = commits[0]
  assert.equal(incidentOp.ref.collection, 'emergencyIncidents')
  assert.equal(reportOp.ref.collection, 'emergencyReports')
  assert.equal(auditOp.ref.collection, 'emergencyAuditLogs')

  // Unique ID prefixes
  assert.match(result.data.reportId, /^EMG-RPT-/)
  assert.match(result.data.incidentId, /^EMG-INC-/)
  assert.match(result.data.logId, /^EMG-AUD-/)

  // Trusted system priority (low for Vehicle Breakdown, ignoring spoofed critical)
  assert.equal(result.data.priority, 'low')
  assert.equal(incidentOp.data.priority, 'low')
  assert.equal(reportOp.data.priority, 'low')

  // Initial status = REPORTED & serverTimestamp used
  assert.equal(incidentOp.data.status, EMERGENCY_STATUS.REPORTED)
  assert.equal(reportOp.data.incidentStatus, EMERGENCY_STATUS.REPORTED)
  assert.deepEqual(incidentOp.data.createdAt, { _serverTimestamp: true })
  assert.deepEqual(reportOp.data.submittedAt, { _serverTimestamp: true })
  assert.deepEqual(auditOp.data.timestamp, { _serverTimestamp: true })

  // Report-to-incident linking
  assert.equal(reportOp.data.incidentId, incidentOp.data.incidentId)
  assert.equal(reportOp.data.verificationStatus, 'LINKED')
  assert.deepEqual(incidentOp.data.linkedReportIds, [reportOp.data.reportId])
  assert.equal(incidentOp.data.totalReports, 1)

  // Authenticated citizen identity preserved
  assert.equal(reportOp.data.citizenId, MOCK_CITIZEN.uid)
  assert.equal(reportOp.data.reporterName, MOCK_CITIZEN.fullName)
  assert.equal(reportOp.data.reporterEmail, MOCK_CITIZEN.email)
  assert.equal(auditOp.data.performedBy, MOCK_CITIZEN.uid)
  assert.equal(auditOp.data.performedByRole, 'citizen')

  // Spark storage honesty: fake imageReferences stripped when permanent storage is unsupported
  assert.deepEqual(reportOp.data.imageReferences, [])
  assert.deepEqual(incidentOp.data.evidenceReferences, [])
})

test('Unauthenticated, non-citizen, and impersonation submissions are rejected without DB writes', async () => {
  resetSosIdempotencyCache()
  const { commits, deps } = createMockBatchDeps()

  // Unauthenticated
  const unauthRes = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    null,
    { _deps: deps }
  )
  assert.equal(unauthRes.success, false)
  assert.equal(unauthRes.code, 'UNAUTHENTICATED')

  // Officer trying to submit citizen SOS
  const officerRes = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    { uid: 'uid-off-1', role: 'office' },
    { _deps: deps }
  )
  assert.equal(officerRes.success, false)
  assert.equal(officerRes.code, 'UNAUTHENTICATED')

  // Live Firebase Auth UID mismatch
  const { deps: mismatchDeps } = createMockBatchDeps({ liveAuthUid: 'uid-different-user' })
  const mismatchRes = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    MOCK_CITIZEN,
    { _deps: mismatchDeps }
  )
  assert.equal(mismatchRes.success, false)
  assert.equal(mismatchRes.code, 'IDENTITY_MISMATCH')

  // Payload citizenId spoofing another user
  const spoofRes = await emergencyDataService.submitCitizenEmergencySos(
    { ...VALID_SOS_PAYLOAD, citizenId: 'uid-victim-citizen' },
    MOCK_CITIZEN,
    { _deps: deps }
  )
  assert.equal(spoofRes.success, false)
  assert.equal(spoofRes.code, 'IDENTITY_SPOOF_BLOCKED')

  assert.equal(commits.length, 0)
})

test('Separate submissions generate unique Report IDs and unique Master Incident IDs', async () => {
  resetSosIdempotencyCache()
  const { deps } = createMockBatchDeps()

  const first = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    MOCK_CITIZEN,
    { idempotencyKey: 'SOS-UNIQ-1', _deps: deps }
  )
  const second = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    MOCK_CITIZEN,
    { idempotencyKey: 'SOS-UNIQ-2', _deps: deps }
  )

  assert.equal(first.success, true)
  assert.equal(second.success, true)
  assert.notEqual(first.data.reportId, second.data.reportId)
  assert.notEqual(first.data.incidentId, second.data.incidentId)
})

test('Rapid duplicate clicks with the same idempotency key commit only once', async () => {
  resetSosIdempotencyCache()
  const { commits, deps } = createMockBatchDeps({ commitDelayMs: 25 })

  const [r1, r2, r3] = await Promise.all([
    emergencyDataService.submitCitizenEmergencySos(VALID_SOS_PAYLOAD, MOCK_CITIZEN, {
      idempotencyKey: 'SOS-RAPID-CLICK',
      _deps: deps,
    }),
    emergencyDataService.submitCitizenEmergencySos(VALID_SOS_PAYLOAD, MOCK_CITIZEN, {
      idempotencyKey: 'SOS-RAPID-CLICK',
      _deps: deps,
    }),
    emergencyDataService.submitCitizenEmergencySos(VALID_SOS_PAYLOAD, MOCK_CITIZEN, {
      idempotencyKey: 'SOS-RAPID-CLICK',
      _deps: deps,
    }),
  ])

  assert.equal(commits.length, 1)
  assert.equal(r1.data.reportId, r2.data.reportId)
  assert.equal(r2.data.reportId, r3.data.reportId)

  // Sequential click after completion also deduplicates without extra write
  const r4 = await emergencyDataService.submitCitizenEmergencySos(VALID_SOS_PAYLOAD, MOCK_CITIZEN, {
    idempotencyKey: 'SOS-RAPID-CLICK',
    _deps: deps,
  })
  assert.equal(commits.length, 1)
  assert.equal(r4.deduplicated, true)
  assert.equal(r4.data.reportId, r1.data.reportId)
})

test('Failed database submission returns retryable error and succeeds on retry with same idempotency key', async () => {
  resetSosIdempotencyCache()
  const { commits, deps } = createMockBatchDeps({ failFirst: true })

  const firstAttempt = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    MOCK_CITIZEN,
    { idempotencyKey: 'SOS-RETRY-KEY', _deps: deps }
  )
  assert.equal(firstAttempt.success, false)
  assert.equal(firstAttempt.code, 'DATABASE_COMMIT_FAILED')
  assert.equal(firstAttempt.retryable, true)
  assert.equal(commits.length, 0)

  // Retry succeeds cleanly
  const retryAttempt = await emergencyDataService.submitCitizenEmergencySos(
    VALID_SOS_PAYLOAD,
    MOCK_CITIZEN,
    { idempotencyKey: 'SOS-RETRY-KEY', _deps: deps }
  )
  assert.equal(retryAttempt.success, true)
  assert.equal(commits.length, 1)
  assert.match(retryAttempt.data.reportId, /^EMG-RPT-/)
})

test('Invalid form submissions and fabricated/missing coordinates are rejected cleanly', async () => {
  resetSosIdempotencyCache()
  const { commits, deps } = createMockBatchDeps()

  const badValidation = validateCitizenSosInput({
    incidentType: 'Made Up Category',
    description: 'short',
    address: 'ab',
    latitude: null,
    longitude: null,
  })
  assert.equal(badValidation.valid, false)
  assert.ok(badValidation.errors.incidentType)
  assert.ok(badValidation.errors.description)
  assert.ok(badValidation.errors.address)
  assert.ok(badValidation.errors.coordinates)

  // Manual fallback with out-of-range coordinates rejected
  const outOfRange = await emergencyDataService.submitCitizenEmergencySos(
    {
      ...VALID_SOS_PAYLOAD,
      locationSource: 'manual',
      latitude: 120.5,
      longitude: 88.35,
    },
    MOCK_CITIZEN,
    { _deps: deps }
  )
  assert.equal(outOfRange.success, false)
  assert.equal(outOfRange.code, 'VALIDATION_ERROR')
  assert.equal(commits.length, 0)

  // Valid manual fallback succeeds
  const validManual = await emergencyDataService.submitCitizenEmergencySos(
    {
      ...VALID_SOS_PAYLOAD,
      locationSource: 'manual',
      locationAccuracyMeters: null,
      latitude: 22.5726,
      longitude: 88.3639,
    },
    MOCK_CITIZEN,
    { idempotencyKey: 'SOS-MANUAL-OK', _deps: deps }
  )
  assert.equal(validManual.success, true)
  assert.equal(validManual.data.locationSource, 'manual')
  assert.equal(validManual.data.locationAccuracyMeters, null)
})

test('GPS Geolocation: handles granted (accurate & inaccurate), denied, timeout, unavailable, and unsupported', async () => {
  // 1. Granted with high accuracy
  const accurate = await requestCurrentLocation({
    geolocationApi: {
      getCurrentPosition: (onSuccess) =>
        onSuccess({ coords: { latitude: 22.5529123, longitude: 88.3526456, accuracy: 14.4 } }),
    },
  })
  assert.equal(accurate.success, true)
  assert.equal(accurate.latitude, 22.552912)
  assert.equal(accurate.longitude, 88.352646)
  assert.equal(accurate.accuracyMeters, 14)
  assert.equal(accurate.isInaccurate, false)
  assert.equal(accurate.warning, '')

  // 2. Granted with low accuracy (> threshold)
  const inaccurate = await requestCurrentLocation({
    geolocationApi: {
      getCurrentPosition: (onSuccess) =>
        onSuccess({
          coords: {
            latitude: 22.5529,
            longitude: 88.3526,
            accuracy: GEO_ACCURACY_WARNING_THRESHOLD_METERS + 120,
          },
        }),
    },
  })
  assert.equal(inaccurate.success, true)
  assert.equal(inaccurate.isInaccurate, true)
  assert.match(inaccurate.warning, /Low GPS accuracy/i)

  // 3. Permission denied
  const denied = await requestCurrentLocation({
    geolocationApi: {
      getCurrentPosition: (_ok, onError) => onError({ code: 1 }),
    },
  })
  assert.equal(denied.success, false)
  assert.equal(denied.code, GEO_ERROR_CODES.PERMISSION_DENIED)

  // 4. Position unavailable
  const unavailable = await requestCurrentLocation({
    geolocationApi: {
      getCurrentPosition: (_ok, onError) => onError({ code: 2 }),
    },
  })
  assert.equal(unavailable.success, false)
  assert.equal(unavailable.code, GEO_ERROR_CODES.POSITION_UNAVAILABLE)

  // 5. Timeout
  const timedOut = await requestCurrentLocation({
    geolocationApi: {
      getCurrentPosition: (_ok, onError) => onError({ code: 3 }),
    },
  })
  assert.equal(timedOut.success, false)
  assert.equal(timedOut.code, GEO_ERROR_CODES.TIMEOUT)

  // 6. Unsupported browser
  const unsupported = await requestCurrentLocation({ geolocationApi: null })
  assert.equal(unsupported.success, false)
  assert.equal(unsupported.code, GEO_ERROR_CODES.UNSUPPORTED)
})

test('Citizen report privacy: getCitizenOwnReports returns strictly the authenticated citizen reports', async () => {
  const mockDocs = [
    {
      id: 'EMG-RPT-MINE',
      data: () => ({
        reportId: 'EMG-RPT-MINE',
        citizenId: MOCK_CITIZEN.uid,
        incidentId: 'EMG-INC-1',
        incidentStatus: 'REPORTED',
      }),
    },
    {
      id: 'EMG-RPT-OTHER',
      data: () => ({
        reportId: 'EMG-RPT-OTHER',
        citizenId: 'uid-other-citizen',
        incidentId: 'EMG-INC-2',
        incidentStatus: 'VERIFIED',
      }),
    },
  ]

  let capturedWhereArgs = null
  const ownReports = await emergencyDataService.getCitizenOwnReports(MOCK_CITIZEN, {
    _deps: {
      db: { _mockDb: true },
      getCollection: () => 'emergencyReports',
      where: (...args) => {
        capturedWhereArgs = args
        return { where: args }
      },
      orderBy: (...args) => ({ orderBy: args }),
      query: (...args) => ({ query: args }),
      getDocs: async () => ({ docs: mockDocs }),
    },
  })

  assert.deepEqual(capturedWhereArgs, ['citizenId', '==', MOCK_CITIZEN.uid])
  assert.equal(ownReports.length, 1)
  assert.equal(ownReports[0].reportId, 'EMG-RPT-MINE')

  // Unauthenticated and non-citizen callers receive empty arrays
  assert.deepEqual(await emergencyDataService.getCitizenOwnReports(null), [])
  assert.deepEqual(
    await emergencyDataService.getCitizenOwnReports({ uid: 'uid-off-1', role: 'office' }),
    []
  )
})
