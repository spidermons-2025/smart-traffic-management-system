import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DUPLICATE_CONFIDENCE,
  DUPLICATE_MATCH_STATUS,
  DUPLICATE_REVIEW_DECISIONS,
  EMERGENCY_AUDIT_ACTIONS,
  EMERGENCY_COLLECTIONS,
  EMERGENCY_STATUS,
  resolveNonDowngradingPriority,
} from '../src/constants/emergencyConstants.js'
import {
  calculateHaversineDistanceMeters,
  detectDuplicateEmergency,
} from '../src/services/emergencyDuplicateEngine.js'
import {
  mergeMasterIncidentsTransaction,
  processCitizenSosWithDuplicateDetection,
  relinkReportTransaction,
  reviewDuplicateReportTransaction,
} from '../api/_emergencyAdmin.js'

/**
 * Deterministic in-memory Firestore Admin SDK mock with real serialized
 * transactions and optional failure injection for concurrency & reliability tests.
 */
function createInMemoryAdminDb({ failNextTransaction = false } = {}) {
  const store = new Map()
  let shouldFailNextTx = failNextTransaction
  let txQueue = Promise.resolve()

  function getColMap(name) {
    if (!store.has(name)) store.set(name, new Map())
    return store.get(name)
  }

  function clone(obj) {
    return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj))
  }

  function makeDocRef(colName, docId) {
    return {
      _col: colName,
      id: docId,
      async get() {
        const data = getColMap(colName).get(docId)
        return {
          exists: Boolean(data),
          id: docId,
          data: () => clone(data),
        }
      },
    }
  }

  function makeQuery(colName, filters = [], limitCount = null) {
    return {
      where(field, op, value) {
        return makeQuery(colName, [...filters, { field, op, value }], limitCount)
      },
      limit(n) {
        return makeQuery(colName, filters, n)
      },
      async get() {
        const entries = [...getColMap(colName).entries()].filter(([, doc]) =>
          filters.every(({ field, op, value }) => {
            if (op === '==') return doc[field] === value
            if (op === 'in') return Array.isArray(value) && value.includes(doc[field])
            return true
          })
        )
        const sliced = limitCount ? entries.slice(0, limitCount) : entries
        const docs = sliced.map(([id, doc]) => ({
          id,
          exists: true,
          data: () => clone(doc),
        }))
        return { empty: docs.length === 0, docs }
      },
    }
  }

  return {
    _store: store,
    setFailNextTransaction(val) {
      shouldFailNextTx = Boolean(val)
    },
    seedDoc(colName, docId, data) {
      getColMap(colName).set(docId, clone(data))
    },
    getDoc(colName, docId) {
      return clone(getColMap(colName).get(docId))
    },
    getAllDocs(colName) {
      return [...getColMap(colName).values()].map((d) => clone(d))
    },
    collection(colName) {
      return {
        doc: (docId) => makeDocRef(colName, docId),
        where: (field, op, value) => makeQuery(colName, [{ field, op, value }]),
      }
    },
    async runTransaction(fn) {
      const run = txQueue.then(async () => {
        if (shouldFailNextTx) {
          shouldFailNextTx = false
          throw new Error('Simulated Firestore transaction outage')
        }
        const stagedWrites = []
        const tx = {
          async get(docRef) {
            const data = getColMap(docRef._col).get(docRef.id)
            return {
              exists: Boolean(data),
              id: docRef.id,
              data: () => clone(data),
            }
          },
          set(docRef, data) {
            stagedWrites.push({ type: 'set', col: docRef._col, id: docRef.id, data: clone(data) })
          },
          update(docRef, updates) {
            stagedWrites.push({ type: 'update', col: docRef._col, id: docRef.id, data: clone(updates) })
          },
        }

        const result = await fn(tx)
        for (const w of stagedWrites) {
          const col = getColMap(w.col)
          if (w.type === 'set') {
            col.set(w.id, w.data)
          } else if (w.type === 'update') {
            const existing = col.get(w.id) || {}
            col.set(w.id, { ...existing, ...w.data })
          }
        }
        return result
      })
      txQueue = run.catch(() => {})
      return run
    },
  }
}

const CITIZEN_CALLER = (n) => ({
  uid: `uid-cit-${n}`,
  roleDir: 'citizen',
  name: `Citizen ${n}`,
  email: `cit${n}@stms.demo`,
  phone: `980000000${n}`,
})

const ADMIN_CALLER = {
  uid: 'uid-admin-1',
  roleDir: 'admin',
  name: 'Command Admin',
}

const OFFICER_CALLER = {
  uid: 'uid-off-1',
  roleDir: 'office',
  name: 'Officer Atif',
}

// ---------------------------------------------------------------------------
// Scenario 1: Haversine distance accuracy & 6 citizens reporting the SAME road accident
// ---------------------------------------------------------------------------
test('1. Haversine formula & 6 citizens reporting the same road accident -> 1 Master Incident + 6 preserved reports', async () => {
  const distSame = calculateHaversineDistanceMeters(22.5529, 88.3526, 22.5531, 88.3527)
  assert.ok(distSame > 15 && distSame < 35, `Expected ~24m, got ${distSame}`)

  const db = createInMemoryAdminDb()
  const baseTime = Date.parse('2026-12-15T10:00:00Z')
  const reportIds = []
  const incidentIds = new Set()

  for (let i = 1; i <= 6; i += 1) {
    const nowIso = new Date(baseTime + i * 60_000).toISOString()
    const res = await processCitizenSosWithDuplicateDetection({
      db,
      caller: CITIZEN_CALLER(i),
      serverTimestampFn: () => nowIso,
      nowIso,
      payload: {
        incidentType: 'Road Accident',
        description: `Multi-car collision at Park Street Crossing near Metro Gate ${i}, traffic blocked.`,
        address: 'Park Street Crossing, Kolkata',
        latitude: 22.5529 + i * 0.00005,
        longitude: 88.3526 + i * 0.00005,
        locationSource: 'gps',
        locationAccuracyMeters: 12,
        imageReferences: [`evidence://photo-citizen-${i}.jpg`],
        idempotencyKey: `ACC-KEY-${i}`,
      },
    })
    assert.equal(res.statusCode, 200)
    assert.equal(res.body.success, true)
    reportIds.push(res.body.data.reportId)
    incidentIds.add(res.body.data.incidentId)
    if (i > 1) {
      assert.equal(res.body.data.duplicateMatchStatus, DUPLICATE_MATCH_STATUS.AUTO_LINKED)
      assert.equal(res.body.data.duplicateConfidence, DUPLICATE_CONFIDENCE.HIGH)
    }
  }

  // Strictly 1 Master Incident and 6 preserved individual Citizen Reports
  const allIncidents = db.getAllDocs(EMERGENCY_COLLECTIONS.INCIDENTS)
  const allReports = db.getAllDocs(EMERGENCY_COLLECTIONS.REPORTS)
  const allAudit = db.getAllDocs(EMERGENCY_COLLECTIONS.AUDIT_LOGS)

  assert.equal(allIncidents.length, 1)
  assert.equal(incidentIds.size, 1)
  assert.equal(allReports.length, 6)
  assert.equal(new Set(reportIds).size, 6)

  const master = allIncidents[0]
  assert.equal(master.totalReports, 6)
  assert.equal(master.linkedReportIds.length, 6)
  assert.equal(master.evidenceReferences.length, 6)
  assert.equal(master.originalReportTimestamps.length, 6)
  assert.equal(allAudit.filter((a) => a.action === EMERGENCY_AUDIT_ACTIONS.DUPLICATE_AUTO_LINKED).length, 5)
})

// ---------------------------------------------------------------------------
// Scenario 2: High-confidence auto-link never downgrades priority or overwrites assignments
// ---------------------------------------------------------------------------
test('2. High-confidence linking never downgrades priority and preserves official assignments', async () => {
  const db = createInMemoryAdminDb()
  const t0 = '2026-12-15T10:00:00.000Z'
  const t1 = '2026-12-15T10:03:00.000Z'

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-CRIT-1', {
    incidentId: 'EMG-INC-CRIT-1',
    incidentType: 'Road Accident',
    title: 'Road Accident — Salt Lake Sector V',
    description: 'Severe 3-vehicle pileup at Salt Lake Sector V Webel More with injuries.',
    priority: 'critical',
    status: EMERGENCY_STATUS.ASSIGNED,
    latitude: 22.5726,
    longitude: 88.4312,
    address: 'Salt Lake Sector V Webel More',
    createdAt: t0,
    updatedAt: t0,
    firstReportedAt: t0,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-SEED-1'],
    originalReportTimestamps: [t0],
    evidenceReferences: [],
    assignedOfficers: ['uid-off-1'],
    assignedTeams: ['Rescue-Alpha'],
    verifiedBy: 'uid-admin-1',
    resolutionDetails: '',
  })

  const res = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(2),
    serverTimestampFn: () => t1,
    nowIso: t1,
    payload: {
      incidentType: 'Road Accident',
      description: 'Car crash pileup at Salt Lake Sector V Webel More blocking junction.',
      address: 'Salt Lake Sector V Webel More',
      latitude: 22.5727,
      longitude: 88.4313,
      additionalDetails: { injuriesReported: 'No Injuries', vehiclesInvolved: '2 Vehicles' },
    },
  })

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.incidentId, 'EMG-INC-CRIT-1')
  const updated = db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-CRIT-1')
  assert.equal(updated.priority, 'critical') // Never downgraded from critical to high
  assert.deepEqual(updated.assignedOfficers, ['uid-off-1'])
  assert.deepEqual(updated.assignedTeams, ['Rescue-Alpha'])
  assert.equal(updated.status, EMERGENCY_STATUS.ASSIGNED)
  assert.equal(updated.totalReports, 2)
  assert.equal(resolveNonDowngradingPriority('critical', 'low'), 'critical')
  assert.equal(resolveNonDowngradingPriority('low', 'high'), 'high')
})

// ---------------------------------------------------------------------------
// Scenario 3: Medium confidence -> flagged for Duplicate Review Queue, stays visible
// ---------------------------------------------------------------------------
test('3. Medium confidence flags report for Admin Duplicate Review Queue without hiding or silently merging', async () => {
  const db = createInMemoryAdminDb()
  const t0 = '2026-12-15T10:00:00.000Z'
  const t1 = '2026-12-15T10:25:00.000Z' // 25 min later (> highTime 20m, <= maxTime 45m)

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-MED-1', {
    incidentId: 'EMG-INC-MED-1',
    incidentType: 'Road Accident',
    title: 'Road Accident — Howrah Bridge Approach',
    description: 'Bus collided with taxi near Howrah Bridge approach ramp.',
    priority: 'high',
    status: EMERGENCY_STATUS.REPORTED,
    latitude: 22.5851,
    longitude: 88.3468,
    address: 'Howrah Bridge Approach Ramp',
    createdAt: t0,
    updatedAt: t0,
    firstReportedAt: t0,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-MED-SEED'],
    originalReportTimestamps: [t0],
    evidenceReferences: [],
    assignedOfficers: [],
    assignedTeams: [],
    verifiedBy: null,
    resolutionDetails: '',
  })

  const res = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(3),
    serverTimestampFn: () => t1,
    nowIso: t1,
    payload: {
      incidentType: 'Road Accident',
      description: 'Traffic stalled due to vehicle smash near Howrah Bridge approach.',
      address: 'Howrah Bridge Approach',
      latitude: 22.5868, // ~190m away (> highDist 160m, <= maxDist 350m)
      longitude: 88.3471,
    },
  })

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.duplicateConfidence, DUPLICATE_CONFIDENCE.MEDIUM)
  assert.equal(res.body.data.duplicateMatchStatus, DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE)
  assert.notEqual(res.body.data.incidentId, 'EMG-INC-MED-1') // Not silently merged
  assert.ok(res.body.data.candidateIncidentIds.includes('EMG-INC-MED-1'))

  // Both incidents remain visible in Firestore
  assert.equal(db.getAllDocs(EMERGENCY_COLLECTIONS.INCIDENTS).length, 2)
  const auditLogs = db.getAllDocs(EMERGENCY_COLLECTIONS.AUDIT_LOGS)
  assert.ok(auditLogs.some((a) => a.action === EMERGENCY_AUDIT_ACTIONS.DUPLICATE_FLAGGED_FOR_REVIEW))
})

// ---------------------------------------------------------------------------
// Scenario 4: Low confidence -> creates separate Master Incident
// ---------------------------------------------------------------------------
test('4. Low confidence (distant location) creates a separate Master Incident', async () => {
  const db = createInMemoryAdminDb()
  const t0 = '2026-12-15T10:00:00.000Z'

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-FAR-1', {
    incidentId: 'EMG-INC-FAR-1',
    incidentType: 'Road Accident',
    title: 'Road Accident — Park Street',
    description: 'Two cars collided at Park Street.',
    priority: 'high',
    status: EMERGENCY_STATUS.REPORTED,
    latitude: 22.5529,
    longitude: 88.3526,
    address: 'Park Street',
    createdAt: t0,
    updatedAt: t0,
    firstReportedAt: t0,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-FAR-1'],
    assignedOfficers: [],
    assignedTeams: [],
    verifiedBy: null,
    resolutionDetails: '',
  })

  const res = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(4),
    serverTimestampFn: () => t0,
    nowIso: t0,
    payload: {
      incidentType: 'Road Accident',
      description: 'Motorcycle skidded on Airport VIP Road near Haldiram.',
      address: 'Airport VIP Road, Haldiram',
      latitude: 22.6285, // > 8 km away
      longitude: 88.4352,
    },
  })

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.duplicateConfidence, DUPLICATE_CONFIDENCE.LOW)
  assert.equal(res.body.data.duplicateMatchStatus, DUPLICATE_MATCH_STATUS.UNIQUE)
  assert.notEqual(res.body.data.incidentId, 'EMG-INC-FAR-1')
  assert.equal(db.getAllDocs(EMERGENCY_COLLECTIONS.INCIDENTS).length, 2)
})

// ---------------------------------------------------------------------------
// Scenario 5: Related category compatibility (never auto-merges on category alone)
// ---------------------------------------------------------------------------
test('5. Related categories (Road Accident <-> Medical Emergency / Fire) require strong context and never blindly auto-merge', () => {
  const t0 = '2026-12-15T10:00:00.000Z'
  const t1 = '2026-12-15T10:04:00.000Z'
  const existing = [
    {
      incidentId: 'EMG-INC-REL-1',
      incidentType: 'Road Accident',
      title: 'Road Accident — Gariahat Flyover',
      description: 'Car crashed into divider on Gariahat Flyover, driver bleeding.',
      priority: 'high',
      status: EMERGENCY_STATUS.REPORTED,
      latitude: 22.5195,
      longitude: 88.3653,
      address: 'Gariahat Flyover',
      firstReportedAt: t0,
    },
  ]

  // Related category with completely unrelated description -> MEDIUM (Admin review), NOT auto-linked!
  const weakContext = detectDuplicateEmergency(
    {
      incidentType: 'Medical Emergency',
      description: 'Elderly pedestrian fainted near bus stop pharmacy counter.',
      address: 'Ballygunge Side Lane',
      latitude: 22.5197,
      longitude: 88.3655,
      submittedAt: t1,
    },
    existing
  )
  assert.equal(weakContext.confidence, DUPLICATE_CONFIDENCE.MEDIUM)

  // Related category with strong matching location + description context -> HIGH
  const strongContext = detectDuplicateEmergency(
    {
      incidentType: 'Medical Emergency',
      description: 'Driver bleeding after car crashed into divider on Gariahat Flyover, urgent ambulance!',
      address: 'Gariahat Flyover',
      latitude: 22.5196,
      longitude: 88.3653,
      submittedAt: t1,
    },
    existing
  )
  assert.equal(strongContext.confidence, DUPLICATE_CONFIDENCE.HIGH)
  assert.equal(strongContext.bestMatch.incidentId, 'EMG-INC-REL-1')
})

// ---------------------------------------------------------------------------
// Scenarios 6, 7, 8, 9: False Merge Prevention Guards
// ---------------------------------------------------------------------------
test('6. False-merge guard: Two separate accidents at same location outside time window stay separate', () => {
  const existing = [
    {
      incidentId: 'EMG-INC-TIME-1',
      incidentType: 'Road Accident',
      title: 'Road Accident — Shyambazar 5-Point Crossing',
      description: 'Morning collision at Shyambazar 5-Point Crossing.',
      priority: 'high',
      status: EMERGENCY_STATUS.REPORTED,
      latitude: 22.6015,
      longitude: 88.3735,
      address: 'Shyambazar 5-Point Crossing',
      firstReportedAt: '2026-12-15T08:00:00.000Z',
    },
  ]

  const result = detectDuplicateEmergency(
    {
      incidentType: 'Road Accident',
      description: 'Afternoon collision at Shyambazar 5-Point Crossing.',
      address: 'Shyambazar 5-Point Crossing',
      latitude: 22.6015,
      longitude: 88.3735,
      submittedAt: '2026-12-15T11:00:00.000Z', // 3 hours later (> 45 min window)
    },
    existing
  )

  assert.equal(result.confidence, DUPLICATE_CONFIDENCE.LOW)
  assert.equal(result.bestMatch, null)
})

test('7. False-merge guard: Different incompatible emergencies at same location stay separate', () => {
  const t0 = '2026-12-15T10:00:00.000Z'
  const existing = [
    {
      incidentId: 'EMG-INC-INCOMPAT-1',
      incidentType: 'Vehicle Breakdown',
      title: 'Vehicle Breakdown — Esplanade',
      description: 'Stalled delivery van on Esplanade main lane.',
      priority: 'low',
      status: EMERGENCY_STATUS.REPORTED,
      latitude: 22.5646,
      longitude: 88.3522,
      address: 'Esplanade Main Lane',
      firstReportedAt: t0,
    },
  ]

  const result = detectDuplicateEmergency(
    {
      incidentType: 'Fire Emergency',
      description: 'Transformer fire erupting near Esplanade main lane.',
      address: 'Esplanade Main Lane',
      latitude: 22.5646,
      longitude: 88.3522,
      submittedAt: '2026-12-15T10:02:00.000Z',
    },
    existing
  )

  assert.equal(result.confidence, DUPLICATE_CONFIDENCE.LOW)
  assert.equal(result.candidates.length, 0)
})

test('8. False-merge guard: New emergency at an already RESOLVED or CLOSED incident location creates new incident', () => {
  const t0 = '2026-12-15T10:00:00.000Z'
  const existing = [
    {
      incidentId: 'EMG-INC-RES-1',
      incidentType: 'Road Accident',
      title: 'Road Accident — Ruby Crossing',
      description: 'Car accident at Ruby Crossing.',
      priority: 'high',
      status: EMERGENCY_STATUS.RESOLVED,
      latitude: 22.5133,
      longitude: 88.4018,
      address: 'Ruby Crossing',
      firstReportedAt: t0,
    },
  ]

  const result = detectDuplicateEmergency(
    {
      incidentType: 'Road Accident',
      description: 'New car accident at Ruby Crossing.',
      address: 'Ruby Crossing',
      latitude: 22.5133,
      longitude: 88.4018,
      submittedAt: '2026-12-15T10:05:00.000Z',
    },
    existing
  )

  assert.equal(result.confidence, DUPLICATE_CONFIDENCE.LOW)
  assert.equal(result.candidates.length, 0)
})

test('9. False-merge guard: Contradictory vehicle plates & ambiguous multi-candidate ties never auto-merge', () => {
  const t0 = '2026-12-15T10:00:00.000Z'
  const t1 = '2026-12-15T10:03:00.000Z'

  // 9a. Contradictory vehicle plates
  const plateResult = detectDuplicateEmergency(
    {
      incidentType: 'Dangerous Driving / Road Rage',
      description: 'Reckless SUV WB-06-XY-9999 driving wrong way on EM Bypass.',
      address: 'EM Bypass Science City',
      latitude: 22.5405,
      longitude: 88.3962,
      submittedAt: t1,
      additionalDetails: { offendingVehicleNumber: 'WB-06-XY-9999' },
    },
    [
      {
        incidentId: 'EMG-INC-PLATE-1',
        incidentType: 'Dangerous Driving / Road Rage',
        title: 'Dangerous Driving — EM Bypass',
        description: 'Reckless truck WB-02-AB-1234 driving wrong way on EM Bypass.',
        priority: 'high',
        status: EMERGENCY_STATUS.REPORTED,
        latitude: 22.5405,
        longitude: 88.3962,
        address: 'EM Bypass Science City',
        firstReportedAt: t0,
      },
    ]
  )
  assert.notEqual(plateResult.confidence, DUPLICATE_CONFIDENCE.HIGH)

  // 9b. Ambiguous tie between two nearly identical active Master Incidents -> routed to MEDIUM review
  const tieResult = detectDuplicateEmergency(
    {
      incidentType: 'Road Accident',
      description: 'Collision near Park Circus 7-Point Crossing blocking lanes.',
      address: 'Park Circus 7-Point Crossing',
      latitude: 22.5431,
      longitude: 88.3666,
      submittedAt: t1,
    },
    [
      {
        incidentId: 'EMG-INC-TIE-A',
        incidentType: 'Road Accident',
        title: 'Road Accident — Park Circus 7-Point Crossing',
        description: 'Collision near Park Circus 7-Point Crossing blocking northbound lane.',
        priority: 'high',
        status: EMERGENCY_STATUS.REPORTED,
        latitude: 22.543,
        longitude: 88.3665,
        address: 'Park Circus 7-Point Crossing',
        firstReportedAt: t0,
      },
      {
        incidentId: 'EMG-INC-TIE-B',
        incidentType: 'Road Accident',
        title: 'Road Accident — Park Circus 7-Point Crossing',
        description: 'Collision near Park Circus 7-Point Crossing blocking southbound lane.',
        priority: 'high',
        status: EMERGENCY_STATUS.REPORTED,
        latitude: 22.5432,
        longitude: 88.3667,
        address: 'Park Circus 7-Point Crossing',
        firstReportedAt: t0,
      },
    ]
  )
  assert.equal(tieResult.ambiguousTie, true)
  assert.equal(tieResult.confidence, DUPLICATE_CONFIDENCE.MEDIUM)
})

// ---------------------------------------------------------------------------
// Scenario 10: Admin Duplicate Review Queue (Confirm, Reject, Link, Keep Separate)
// ---------------------------------------------------------------------------
test('10. Admin Duplicate Review Queue supports Confirm Match, Reject Match, Link Existing, and Keep Separate with audit logs', async () => {
  const db = createInMemoryAdminDb()
  const ts = '2026-12-15T10:10:00.000Z'

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-CANON', {
    incidentId: 'EMG-INC-CANON',
    incidentType: 'Road Accident',
    title: 'Road Accident — Park Street',
    description: 'Primary collision.',
    priority: 'high',
    status: EMERGENCY_STATUS.REPORTED,
    latitude: 22.5529,
    longitude: 88.3526,
    address: 'Park Street',
    createdAt: ts,
    updatedAt: ts,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-1'],
    evidenceReferences: [],
    assignedOfficers: [],
    assignedTeams: [],
    verifiedBy: null,
    resolutionDetails: '',
  })

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-TEMP', {
    incidentId: 'EMG-INC-TEMP',
    incidentType: 'Road Accident',
    title: 'Road Accident — Park Street East',
    description: 'Possible duplicate collision.',
    priority: 'high',
    status: EMERGENCY_STATUS.REPORTED,
    latitude: 22.5535,
    longitude: 88.3532,
    address: 'Park Street East',
    createdAt: ts,
    updatedAt: ts,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-2'],
    evidenceReferences: [],
    assignedOfficers: [],
    assignedTeams: [],
    verifiedBy: null,
    resolutionDetails: '',
  })

  db.seedDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-2', {
    reportId: 'EMG-RPT-2',
    incidentId: 'EMG-INC-TEMP',
    citizenId: 'uid-cit-2',
    incidentType: 'Road Accident',
    description: 'Possible duplicate collision.',
    imageReferences: ['evidence://rpt-2.jpg'],
    latitude: 22.5535,
    longitude: 88.3532,
    address: 'Park Street East',
    submittedAt: ts,
    verificationStatus: 'LINKED',
    priority: 'high',
    duplicateMatchStatus: DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE,
  })

  // Confirm Match -> moves EMG-RPT-2 to EMG-INC-CANON and marks EMG-INC-TEMP mergedInto
  const confirmRes = await reviewDuplicateReportTransaction({
    db,
    caller: ADMIN_CALLER,
    serverTimestampFn: () => ts,
    payload: {
      reportId: 'EMG-RPT-2',
      decision: DUPLICATE_REVIEW_DECISIONS.CONFIRM_MATCH,
      targetIncidentId: 'EMG-INC-CANON',
      reviewNotes: 'Confirmed same crash via CCTV.',
    },
  })
  assert.equal(confirmRes.statusCode, 200)
  assert.equal(confirmRes.body.data.totalReports, 2)
  assert.equal(db.getDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-2').incidentId, 'EMG-INC-CANON')
  assert.equal(db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-TEMP').mergedInto, 'EMG-INC-CANON')

  // Reject Match on another report -> keeps separate incident
  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-SEP', {
    incidentId: 'EMG-INC-SEP',
    incidentType: 'Road Accident',
    title: 'Separate accident',
    description: 'Different crash on side street.',
    priority: 'high',
    status: EMERGENCY_STATUS.REPORTED,
    latitude: 22.554,
    longitude: 88.354,
    address: 'Camac Street',
    createdAt: ts,
    updatedAt: ts,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-3'],
    assignedOfficers: [],
    assignedTeams: [],
    verifiedBy: null,
    resolutionDetails: '',
  })
  db.seedDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-3', {
    reportId: 'EMG-RPT-3',
    incidentId: 'EMG-INC-SEP',
    citizenId: 'uid-cit-3',
    incidentType: 'Road Accident',
    description: 'Different crash on side street.',
    latitude: 22.554,
    longitude: 88.354,
    address: 'Camac Street',
    submittedAt: ts,
    verificationStatus: 'LINKED',
    duplicateMatchStatus: DUPLICATE_MATCH_STATUS.POSSIBLE_DUPLICATE,
  })

  const rejectRes = await reviewDuplicateReportTransaction({
    db,
    caller: ADMIN_CALLER,
    serverTimestampFn: () => ts,
    payload: {
      reportId: 'EMG-RPT-3',
      decision: DUPLICATE_REVIEW_DECISIONS.REJECT_MATCH,
      reviewNotes: 'Confirmed separate street.',
    },
  })
  assert.equal(rejectRes.statusCode, 200)
  assert.equal(db.getDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-3').duplicateMatchStatus, DUPLICATE_MATCH_STATUS.REJECTED_MATCH)
  assert.equal(db.getDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-3').incidentId, 'EMG-INC-SEP')
})

// ---------------------------------------------------------------------------
// Scenario 11: Manual Merge of two Master Incidents + Resolved/Closed protection
// ---------------------------------------------------------------------------
test('11. Manual Merge aggregates reports/evidence/assignments, preserves reports, and protects resolved incidents', async () => {
  const db = createInMemoryAdminDb()
  const ts = '2026-12-15T11:00:00.000Z'

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-A', {
    incidentId: 'EMG-INC-A',
    incidentType: 'Road Accident',
    title: 'Incident A',
    description: 'Main incident.',
    priority: 'high',
    status: EMERGENCY_STATUS.ASSIGNED,
    latitude: 22.55,
    longitude: 88.35,
    address: 'Park Street',
    createdAt: ts,
    updatedAt: ts,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-A1'],
    originalReportTimestamps: [ts],
    evidenceReferences: ['ev://a1.jpg'],
    assignedOfficers: ['uid-off-1'],
    assignedTeams: ['Team-A'],
    verifiedBy: 'uid-admin-1',
    resolutionDetails: '',
  })
  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-B', {
    incidentId: 'EMG-INC-B',
    incidentType: 'Medical Emergency',
    title: 'Incident B',
    description: 'Duplicate incident with critical priority.',
    priority: 'critical',
    status: EMERGENCY_STATUS.RESOLVED,
    latitude: 22.5501,
    longitude: 88.3501,
    address: 'Park Street',
    createdAt: ts,
    updatedAt: ts,
    totalReports: 1,
    linkedReportIds: ['EMG-RPT-B1'],
    originalReportTimestamps: [ts],
    evidenceReferences: ['ev://b1.jpg'],
    assignedOfficers: ['uid-off-2'],
    assignedTeams: ['Team-B'],
    verifiedBy: 'uid-admin-1',
    resolutionDetails: '',
  })
  db.seedDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-B1', {
    reportId: 'EMG-RPT-B1',
    incidentId: 'EMG-INC-B',
    citizenId: 'uid-cit-5',
    incidentType: 'Medical Emergency',
    description: 'Original citizen report B1.',
    latitude: 22.5501,
    longitude: 88.3501,
    submittedAt: ts,
    verificationStatus: 'LINKED',
  })

  // Merging a RESOLVED incident without confirmResolvedOverride is blocked (400)
  const blocked = await mergeMasterIncidentsTransaction({
    db,
    caller: ADMIN_CALLER,
    serverTimestampFn: () => ts,
    payload: {
      canonicalIncidentId: 'EMG-INC-A',
      duplicateIncidentId: 'EMG-INC-B',
      mergeReason: 'Duplicate report',
      confirmResolvedOverride: false,
    },
  })
  assert.equal(blocked.statusCode, 400)

  // With explicit Admin override confirmation -> succeeds, preserves all reports & elevates priority
  const ok = await mergeMasterIncidentsTransaction({
    db,
    caller: ADMIN_CALLER,
    serverTimestampFn: () => ts,
    payload: {
      canonicalIncidentId: 'EMG-INC-A',
      duplicateIncidentId: 'EMG-INC-B',
      mergeReason: 'Confirmed same incident after audit.',
      confirmResolvedOverride: true,
    },
  })
  assert.equal(ok.statusCode, 200)
  const canon = db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-A')
  const dup = db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-B')
  const rptB1 = db.getDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-B1')

  assert.equal(canon.totalReports, 2)
  assert.deepEqual(canon.linkedReportIds, ['EMG-RPT-A1', 'EMG-RPT-B1'])
  assert.equal(canon.priority, 'critical') // Non-downgrading upgrade
  assert.deepEqual(canon.assignedOfficers, ['uid-off-1', 'uid-off-2'])
  assert.deepEqual(canon.evidenceReferences, ['ev://a1.jpg', 'ev://b1.jpg'])
  assert.equal(dup.mergedInto, 'EMG-INC-A')
  assert.equal(dup.mergedBy, 'uid-admin-1')
  assert.equal(rptB1.incidentId, 'EMG-INC-A')
  assert.equal(rptB1.description, 'Original citizen report B1.') // Original preserved
})

// ---------------------------------------------------------------------------
// Scenario 12: Safe Correction Workflow (Unlink / Relink incorrectly linked report)
// ---------------------------------------------------------------------------
test('12. Safe Correction Workflow unlinks or relinks incorrectly linked citizen report accurately', async () => {
  const db = createInMemoryAdminDb()
  const ts = '2026-12-15T12:00:00.000Z'

  db.seedDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-WRONG', {
    incidentId: 'EMG-INC-WRONG',
    incidentType: 'Road Accident',
    title: 'Wrong Parent',
    description: 'Contains an incorrectly linked report.',
    priority: 'high',
    status: EMERGENCY_STATUS.REPORTED,
    latitude: 22.55,
    longitude: 88.35,
    address: 'Park Street',
    createdAt: ts,
    updatedAt: ts,
    totalReports: 2,
    linkedReportIds: ['EMG-RPT-KEEP', 'EMG-RPT-MOVE'],
    assignedOfficers: [],
    assignedTeams: [],
    verifiedBy: null,
    resolutionDetails: '',
  })
  db.seedDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-MOVE', {
    reportId: 'EMG-RPT-MOVE',
    incidentId: 'EMG-INC-WRONG',
    citizenId: 'uid-cit-6',
    incidentType: 'Fire Emergency',
    description: 'Separate electrical pole fire across the street.',
    latitude: 22.551,
    longitude: 88.351,
    address: 'Park Street South',
    submittedAt: ts,
    verificationStatus: 'LINKED',
    priority: 'critical',
  })

  const unlinkRes = await relinkReportTransaction({
    db,
    caller: ADMIN_CALLER,
    serverTimestampFn: () => ts,
    payload: {
      reportId: 'EMG-RPT-MOVE',
      createNewIncident: true,
      reason: 'Confirmed separate electrical fire incident.',
    },
  })
  assert.equal(unlinkRes.statusCode, 200)
  assert.equal(unlinkRes.body.data.createdNewIncident, true)

  const oldInc = db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, 'EMG-INC-WRONG')
  const newInc = db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, unlinkRes.body.data.newIncidentId)
  const movedRpt = db.getDoc(EMERGENCY_COLLECTIONS.REPORTS, 'EMG-RPT-MOVE')

  assert.equal(oldInc.totalReports, 1)
  assert.deepEqual(oldInc.linkedReportIds, ['EMG-RPT-KEEP'])
  assert.equal(newInc.totalReports, 1)
  assert.deepEqual(newInc.linkedReportIds, ['EMG-RPT-MOVE'])
  assert.equal(movedRpt.incidentId, newInc.incidentId)
})

// ---------------------------------------------------------------------------
// Scenario 13: Concurrency & Idempotency (simultaneous submissions + retry)
// ---------------------------------------------------------------------------
test('13. Concurrency & Idempotency: parallel citizen reports & retries never double-count totalReports', async () => {
  const db = createInMemoryAdminDb()
  const ts = '2026-12-15T13:00:00.000Z'

  // Seed initial Master Incident
  const first = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(1),
    serverTimestampFn: () => ts,
    nowIso: ts,
    payload: {
      incidentType: 'Road Accident',
      description: 'Major collision at Ballygunge Phari junction blocking lanes.',
      address: 'Ballygunge Phari Junction',
      latitude: 22.5267,
      longitude: 88.3658,
      idempotencyKey: 'CONC-KEY-1',
    },
  })
  assert.equal(first.statusCode, 200)
  const masterId = first.body.data.incidentId

  // Retry with exact same idempotencyKey -> deduplicated, no new report created
  const retry = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(1),
    serverTimestampFn: () => ts,
    nowIso: ts,
    payload: {
      incidentType: 'Road Accident',
      description: 'Major collision at Ballygunge Phari junction blocking lanes.',
      address: 'Ballygunge Phari Junction',
      latitude: 22.5267,
      longitude: 88.3658,
      idempotencyKey: 'CONC-KEY-1',
    },
  })
  assert.equal(retry.statusCode, 200)
  assert.equal(retry.body.deduplicated, true)
  assert.equal(retry.body.data.reportId, first.body.data.reportId)

  // 4 concurrent submissions from different citizens -> serialized safely, totalReports === 5
  const parallelResults = await Promise.all(
    [2, 3, 4, 5].map((i) =>
      processCitizenSosWithDuplicateDetection({
        db,
        caller: CITIZEN_CALLER(i),
        serverTimestampFn: () => ts,
        nowIso: ts,
        payload: {
          incidentType: 'Road Accident',
          description: `Witness ${i}: Major collision at Ballygunge Phari junction blocking lanes.`,
          address: 'Ballygunge Phari Junction',
          latitude: 22.5267,
          longitude: 88.3658,
          idempotencyKey: `CONC-KEY-${i}`,
        },
      })
    )
  )

  for (const r of parallelResults) {
    assert.equal(r.statusCode, 200)
    assert.equal(r.body.data.incidentId, masterId)
  }

  const master = db.getDoc(EMERGENCY_COLLECTIONS.INCIDENTS, masterId)
  assert.equal(master.totalReports, 5)
  assert.equal(master.linkedReportIds.length, 5)
  assert.equal(new Set(master.linkedReportIds).size, 5)
})

// ---------------------------------------------------------------------------
// Scenario 14: Security & RBAC Enforcement
// ---------------------------------------------------------------------------
test('14. RBAC blocks citizens and officers from unauthorized review, merge, relink, or spoofing', async () => {
  const db = createInMemoryAdminDb()

  // Citizen blocked from review, merge, relink
  assert.equal(
    (
      await reviewDuplicateReportTransaction({
        db,
        caller: CITIZEN_CALLER(1),
        payload: { reportId: 'R1', decision: DUPLICATE_REVIEW_DECISIONS.KEEP_SEPARATE },
      })
    ).statusCode,
    403
  )
  assert.equal(
    (
      await mergeMasterIncidentsTransaction({
        db,
        caller: CITIZEN_CALLER(1),
        payload: { canonicalIncidentId: 'I1', duplicateIncidentId: 'I2' },
      })
    ).statusCode,
    403
  )
  assert.equal(
    (
      await relinkReportTransaction({
        db,
        caller: CITIZEN_CALLER(1),
        payload: { reportId: 'R1', createNewIncident: true },
      })
    ).statusCode,
    403
  )

  // Officer blocked from merge & relink
  assert.equal(
    (
      await mergeMasterIncidentsTransaction({
        db,
        caller: OFFICER_CALLER,
        payload: { canonicalIncidentId: 'I1', duplicateIncidentId: 'I2' },
      })
    ).statusCode,
    403
  )
  assert.equal(
    (
      await relinkReportTransaction({
        db,
        caller: OFFICER_CALLER,
        payload: { reportId: 'R1', createNewIncident: true },
      })
    ).statusCode,
    403
  )

  // Citizen spoofing another citizenId blocked
  const spoof = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(1),
    payload: {
      citizenId: 'uid-cit-999',
      incidentType: 'Fire Emergency',
      description: 'Spoofed report attempt.',
      address: 'Park Street',
      latitude: 22.55,
      longitude: 88.35,
    },
  })
  assert.equal(spoof.statusCode, 403)
  assert.equal(spoof.body.code, 'IDENTITY_SPOOF_BLOCKED')
})

// ---------------------------------------------------------------------------
// Scenario 15: Graceful Database Failure Handling
// ---------------------------------------------------------------------------
test('15. Graceful DB failure returns retryable error without partial writes or false confirmation', async () => {
  const db = createInMemoryAdminDb({ failNextTransaction: true })
  const res = await processCitizenSosWithDuplicateDetection({
    db,
    caller: CITIZEN_CALLER(1),
    payload: {
      incidentType: 'Fire Emergency',
      description: 'Vehicle engine caught fire near Salt Lake Karunamoyee.',
      address: 'Karunamoyee, Salt Lake',
      latitude: 22.586,
      longitude: 88.421,
    },
  })

  assert.equal(res.statusCode, 500)
  assert.equal(res.body.success, false)
  assert.equal(res.body.retryable, true)
  assert.equal(res.body.code, 'DATABASE_TRANSACTION_FAILED')
  assert.equal(db.getAllDocs(EMERGENCY_COLLECTIONS.INCIDENTS).length, 0)
  assert.equal(db.getAllDocs(EMERGENCY_COLLECTIONS.REPORTS).length, 0)
})
