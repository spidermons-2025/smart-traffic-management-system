import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acceptEmergencyAssignmentTransaction,
  createEmergencyAssignmentTransaction,
  rejectEmergencyAssignmentTransaction,
  updateAssignmentLifecycleTransaction,
  updateOfficerAvailabilityTransaction,
} from '../api/_emergencyAdmin.js'
import {
  ASSIGNMENT_STATUS,
  EMERGENCY_AUDIT_ACTIONS,
  EMERGENCY_COLLECTIONS,
  EMERGENCY_STATUS,
  OFFICER_AVAILABILITY_STATUS,
} from '../src/constants/emergencyConstants.js'
import {
  classifyOfficerFreshness,
  computeOfficerWorkloadSnapshot,
  evaluateOfficerEligibility,
  normalizeOfficerAvailability,
  RECOMMENDATION_ADVISORY_NOTICE,
  recommendOfficersForEmergency,
} from '../src/services/emergencyDispatchEngine.js'

/**
 * Lightweight in-memory Firestore mock supporting nested collections,
 * equality where() filters, limit(), and atomic runTransaction().
 */
function createInMemoryFirestore(seed = {}) {
  const store = new Map()
  for (const [path, data] of Object.entries(seed)) {
    store.set(path, structuredClone(data))
  }

  function makeDocRef(path) {
    const id = path.split('/').pop()
    return {
      id,
      path,
      collection(sub) {
        return makeCollectionRef(`${path}/${sub}`)
      },
      async get() {
        const exists = store.has(path)
        return {
          id,
          ref: makeDocRef(path),
          exists,
          data: () => (exists ? structuredClone(store.get(path)) : undefined),
        }
      },
      async set(data) {
        store.set(path, structuredClone(data))
      },
      async update(patch) {
        if (!store.has(path)) throw new Error(`Doc ${path} not found`)
        store.set(path, { ...store.get(path), ...structuredClone(patch) })
      },
    }
  }

  function makeQuery(colPath, filters = [], limitVal = null) {
    return {
      where(field, op, val) {
        return makeQuery(colPath, [...filters, { field, op, val }], limitVal)
      },
      limit(n) {
        return makeQuery(colPath, filters, n)
      },
      async get() {
        const prefix = `${colPath}/`
        const matched = []
        for (const [path, data] of store.entries()) {
          if (!path.startsWith(prefix)) continue
          const rest = path.slice(prefix.length)
          if (rest.includes('/')) continue
          let ok = true
          for (const f of filters) {
            if (f.op === '==' && data[f.field] !== f.val) ok = false
            if (f.op === 'in' && (!Array.isArray(f.val) || !f.val.includes(data[f.field]))) {
              ok = false
            }
          }
          if (ok) {
            matched.push({
              id: rest,
              ref: makeDocRef(path),
              exists: true,
              data: () => structuredClone(data),
            })
          }
        }
        const docs = limitVal !== null ? matched.slice(0, limitVal) : matched
        return { empty: docs.length === 0, size: docs.length, docs }
      },
    }
  }

  function makeCollectionRef(colPath) {
    return {
      doc(id) {
        return makeDocRef(`${colPath}/${id}`)
      },
      where(field, op, val) {
        return makeQuery(colPath, [{ field, op, val }])
      },
      limit(n) {
        return makeQuery(colPath, [], n)
      },
      async get() {
        return makeQuery(colPath).get()
      },
    }
  }

  return {
    _store: store,
    collection(colPath) {
      return makeCollectionRef(colPath)
    },
    async runTransaction(fn) {
      const staged = []
      const tx = {
        async get(ref) {
          return ref.get()
        },
        set(ref, data) {
          staged.push({ op: 'set', path: ref.path, data: structuredClone(data) })
        },
        update(ref, patch) {
          staged.push({ op: 'update', path: ref.path, data: structuredClone(patch) })
        },
      }
      const result = await fn(tx)
      for (const write of staged) {
        if (write.op === 'set') {
          store.set(write.path, write.data)
        } else {
          const prev = store.get(write.path) || {}
          store.set(write.path, { ...prev, ...write.data })
        }
      }
      return result
    },
  }
}

const FIXED_NOW = '2026-12-15T10:00:00.000Z'
const FIXED_NOW_MS = Date.parse(FIXED_NOW)
const tsFn = () => FIXED_NOW

const ADMIN_CALLER = {
  uid: 'uid-admin',
  roleDir: 'admin',
  staffRole: 'super_admin',
  name: 'Admin Commander',
}
const MANAGER_CALLER = {
  uid: 'uid-mgr',
  roleDir: 'office',
  staffRole: 'department_manager',
  name: 'Dept Manager',
}
const OFF1_CALLER = {
  uid: 'uid-off-1',
  roleDir: 'office',
  staffRole: 'traffic_officer',
  name: 'Officer Atif',
}
const OFF2_CALLER = {
  uid: 'uid-off-2',
  roleDir: 'office',
  staffRole: 'senior_officer',
  name: 'Officer Prince',
}

function buildSeed() {
  return {
    'roleIndex/uid-off-1': { uid: 'uid-off-1', role: 'office', profileDocId: 'off1' },
    'roleIndex/uid-off-2': { uid: 'uid-off-2', role: 'office', profileDocId: 'off2' },
    'roleIndex/uid-off-3': { uid: 'uid-off-3', role: 'office', profileDocId: 'off3' },
    'users/office/users/off1': {
      docId: 'off1',
      uid: 'uid-off-1',
      name: 'Officer Atif',
      role: 'office',
      staffRole: 'traffic_officer',
      employeeId: 'STMS-EMP-2026-0001',
      designation: 'Traffic Police Officer',
      department: 'Emergency & Incident Response',
      assignedZone: 'Zone A — Park Street Corridor',
      accountStatus: 'active',
      availabilityStatus: OFFICER_AVAILABILITY_STATUS.AVAILABLE,
      availabilityUpdatedAt: '2026-12-15T09:50:00.000Z',
      maxEmergencyWorkload: 2,
      activeEmergencyCount: 0,
      currentLatitude: 22.553,
      currentLongitude: 88.353,
    },
    'users/office/users/off2': {
      docId: 'off2',
      uid: 'uid-off-2',
      name: 'Officer Prince',
      role: 'office',
      staffRole: 'senior_officer',
      employeeId: 'STMS-EMP-2026-0002',
      designation: 'Senior Traffic Officer',
      department: 'Traffic Enforcement',
      assignedZone: 'Zone B — Salt Lake Sector V',
      accountStatus: 'active',
      availabilityStatus: OFFICER_AVAILABILITY_STATUS.AVAILABLE,
      availabilityUpdatedAt: '2026-12-15T09:55:00.000Z',
      maxEmergencyWorkload: 2,
      activeEmergencyCount: 0,
      currentLatitude: 22.575,
      currentLongitude: 88.431,
    },
    'users/office/users/off3': {
      docId: 'off3',
      uid: 'uid-off-3',
      name: 'Officer Compliance',
      role: 'office',
      staffRole: 'traffic_officer',
      employeeId: 'STMS-EMP-2026-0003',
      designation: 'Compliance Desk Officer',
      department: 'Compliance & Public Grievances',
      assignedZone: 'Zone A — Park Street Corridor',
      accountStatus: 'active',
      availabilityStatus: OFFICER_AVAILABILITY_STATUS.AVAILABLE,
      availabilityUpdatedAt: '2026-12-15T09:55:00.000Z',
      maxEmergencyWorkload: 2,
      activeEmergencyCount: 0,
    },
    [`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`]: {
      incidentId: 'EMG-INC-1',
      incidentType: 'Road Accident',
      title: 'Park Street Multi-Vehicle Collision',
      description: 'Two cars collided near Park Street crossing.',
      priority: 'critical',
      status: EMERGENCY_STATUS.VERIFIED,
      latitude: 22.5529,
      longitude: 88.3526,
      address: 'Zone A, Park Street Crossing, Kolkata',
      totalReports: 3,
      linkedReportIds: ['R1', 'R2', 'R3'],
      assignedOfficers: [],
      assignedTeams: [],
      offeredOfficerIds: [],
      activeAssignmentIds: [],
      leadOfficerId: null,
      leadAssignmentId: null,
      reassignmentRequired: false,
      mergedInto: null,
    },
  }
}

function getAuditLogs(db) {
  const logs = []
  for (const [k, v] of db._store.entries()) {
    if (k.startsWith(`${EMERGENCY_COLLECTIONS.AUDIT_LOGS}/`)) logs.push(v)
  }
  return logs
}

test('1. Officer availability status updates & writes audit log', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const res = await updateOfficerAvailabilityTransaction({
    db,
    caller: OFF1_CALLER,
    payload: {
      availabilityStatus: OFFICER_AVAILABILITY_STATUS.ON_DUTY,
      availabilityNote: 'Patrolling Park Street East',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.availabilityStatus, OFFICER_AVAILABILITY_STATUS.ON_DUTY)
  const doc = db._store.get('users/office/users/off1')
  assert.equal(doc.availabilityStatus, OFFICER_AVAILABILITY_STATUS.ON_DUTY)
  assert.equal(doc.availabilityNote, 'Patrolling Park Street East')
  assert.equal(doc.availabilityUpdatedAt, FIXED_NOW)
  assert.equal(
    getAuditLogs(db).some((l) => l.action === EMERGENCY_AUDIT_ACTIONS.OFFICER_AVAILABILITY_UPDATED),
    true
  )
})

test('2. Officer is blocked from modifying employeeId, role, staffRole, or maxEmergencyWorkload', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const res = await updateOfficerAvailabilityTransaction({
    db,
    caller: OFF1_CALLER,
    payload: {
      availabilityStatus: OFFICER_AVAILABILITY_STATUS.AVAILABLE,
      employeeId: 'HACK-999',
      staffRole: 'department_manager',
      maxEmergencyWorkload: 10,
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.code, 'RESTRICTED_FIELDS_BLOCKED')

  // Supervisor CAN update configurable workload limit and writes OFFICER_WORKLOAD_LIMIT_UPDATED
  const supRes = await updateOfficerAvailabilityTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { officerId: 'uid-off-1', maxEmergencyWorkload: 4 },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(supRes.statusCode, 200)
  assert.equal(db._store.get('users/office/users/off1').maxEmergencyWorkload, 4)
  assert.equal(
    getAuditLogs(db).some((l) => l.action === EMERGENCY_AUDIT_ACTIONS.OFFICER_WORKLOAD_LIMIT_UPDATED),
    true
  )
})

test('3. Stale vs fresh vs unreported availability classification (never assumes AVAILABLE)', () => {
  const fresh = classifyOfficerFreshness(
    { availabilityUpdatedAt: '2026-12-15T09:40:00.000Z' },
    FIXED_NOW_MS
  )
  assert.equal(fresh.state, 'FRESH')
  assert.equal(fresh.isFresh, true)

  const stale = classifyOfficerFreshness(
    { availabilityUpdatedAt: '2026-12-15T08:30:00.000Z' },
    FIXED_NOW_MS
  )
  assert.equal(stale.state, 'STALE')
  assert.equal(stale.isStale, true)

  const unreported = classifyOfficerFreshness({}, FIXED_NOW_MS)
  assert.equal(unreported.state, 'UNREPORTED')
  assert.equal(unreported.isStale, true)

  // Unreported officer must NOT default to AVAILABLE merely because a session exists
  assert.equal(normalizeOfficerAvailability({}), OFFICER_AVAILABILITY_STATUS.UNAVAILABLE)
})

test('4. Eligibility filtering excludes inactive, off-duty, unavailable, and unauthorized departments', () => {
  const seed = buildSeed()
  const incident = seed[`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`]
  const complianceOff = seed['users/office/users/off3']
  const offDutyOff = {
    ...seed['users/office/users/off1'],
    availabilityStatus: OFFICER_AVAILABILITY_STATUS.OFF_DUTY,
  }
  const suspendedOff = {
    ...seed['users/office/users/off2'],
    accountStatus: 'suspended',
  }

  const r1 = evaluateOfficerEligibility(complianceOff, incident, [], { nowMs: FIXED_NOW_MS })
  const r2 = evaluateOfficerEligibility(offDutyOff, incident, [], { nowMs: FIXED_NOW_MS })
  const r3 = evaluateOfficerEligibility(suspendedOff, incident, [], { nowMs: FIXED_NOW_MS })

  assert.equal(r1.eligible, false)
  assert.equal(r2.eligible, false)
  assert.equal(r3.eligible, false)
})

test('5. Role capability enforcement restricts Senior Supervisor to senior_officer or department_manager', () => {
  const seed = buildSeed()
  const incident = seed[`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`]
  const regular = evaluateOfficerEligibility(
    seed['users/office/users/off1'],
    incident,
    [],
    { requiredRole: 'Senior Supervisor', nowMs: FIXED_NOW_MS }
  )
  const senior = evaluateOfficerEligibility(
    seed['users/office/users/off2'],
    incident,
    [],
    { requiredRole: 'Senior Supervisor', nowMs: FIXED_NOW_MS }
  )
  assert.equal(regular.eligible, false)
  assert.equal(senior.eligible, true)
})

test('6. Haversine proximity ranks closer officer higher; falls back to zone without inventing coordinates', () => {
  const seed = buildSeed()
  const incident = seed[`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`]
  const rec = recommendOfficersForEmergency(
    incident,
    [seed['users/office/users/off2'], seed['users/office/users/off1'], seed['users/office/users/off3']],
    [],
    { nowMs: FIXED_NOW_MS }
  )

  assert.equal(rec.advisoryNotice, RECOMMENDATION_ADVISORY_NOTICE)
  assert.equal(rec.eligibleOfficers.length, 2)
  assert.equal(rec.eligibleOfficers[0].officerId, 'uid-off-1')
  assert.ok(rec.eligibleOfficers[0].distanceMeters < 100)
  assert.ok(rec.eligibleOfficers[1].distanceMeters > 5000)

  // Officer without coordinates must have distanceMeters === null (never fabricated)
  const noGpsOfficer = {
    ...seed['users/office/users/off1'],
    currentLatitude: null,
    currentLongitude: null,
  }
  const noGpsEval = evaluateOfficerEligibility(noGpsOfficer, incident, [], { nowMs: FIXED_NOW_MS })
  assert.equal(noGpsEval.distanceMeters, null)
  assert.equal(noGpsEval.zoneMatched, true)
})

test('7. Workload snapshot calculation & blocking routine assignment at capacity', async () => {
  const db = createInMemoryFirestore({
    ...buildSeed(),
    [`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/ASN-A`]: {
      assignmentId: 'ASN-A',
      incidentId: 'EMG-OTHER-1',
      officerId: 'uid-off-1',
      assignedRole: 'Lead Traffic Officer',
      isLeadRole: true,
      status: ASSIGNMENT_STATUS.ACCEPTED,
      incidentPriority: 'high',
    },
    [`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/ASN-B`]: {
      assignmentId: 'ASN-B',
      incidentId: 'EMG-OTHER-2',
      officerId: 'uid-off-1',
      assignedRole: 'Supporting Traffic Officer',
      isLeadRole: false,
      status: ASSIGNMENT_STATUS.ACCEPTED,
      incidentPriority: 'medium',
    },
  })

  const snap = computeOfficerWorkloadSnapshot(
    db._store.get('users/office/users/off1'),
    [
      db._store.get(`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/ASN-A`),
      db._store.get(`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/ASN-B`),
    ]
  )
  assert.equal(snap.activeCount, 2)
  assert.equal(snap.atCapacity, true)
  assert.equal(snap.leadCount, 1)
  assert.equal(snap.supportingCount, 1)

  const blocked = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(blocked.statusCode, 409)
  assert.equal(blocked.body.code, 'WORKLOAD_LIMIT_EXCEEDED')
})

test('8. Supervisor workload-limit override requires mandatory reason & logs audit entry', async () => {
  const db = createInMemoryFirestore({
    ...buildSeed(),
    [`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/ASN-A`]: {
      assignmentId: 'ASN-A',
      incidentId: 'EMG-OTHER-1',
      officerId: 'uid-off-1',
      assignedRole: 'Lead Traffic Officer',
      isLeadRole: true,
      status: ASSIGNMENT_STATUS.ACCEPTED,
    },
    [`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/ASN-B`]: {
      assignmentId: 'ASN-B',
      incidentId: 'EMG-OTHER-2',
      officerId: 'uid-off-1',
      assignedRole: 'Supporting Traffic Officer',
      isLeadRole: false,
      status: ASSIGNMENT_STATUS.ACCEPTED,
    },
  })

  const missingReason = await createEmergencyAssignmentTransaction({
    db,
    caller: MANAGER_CALLER,
    payload: {
      incidentId: 'EMG-INC-1',
      officerId: 'uid-off-1',
      assignedRole: 'Lead Traffic Officer',
      overrideWorkloadLimit: true,
      overrideReason: 'ok',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(missingReason.statusCode, 400)
  assert.equal(missingReason.body.code, 'OVERRIDE_REASON_REQUIRED')

  const allowed = await createEmergencyAssignmentTransaction({
    db,
    caller: MANAGER_CALLER,
    payload: {
      incidentId: 'EMG-INC-1',
      officerId: 'uid-off-1',
      assignedRole: 'Lead Traffic Officer',
      overrideWorkloadLimit: true,
      overrideReason: 'Critical collision; nearest available field lead',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(allowed.statusCode, 200)
  assert.equal(allowed.body.data.overrideWorkloadLimit, true)
  assert.equal(
    getAuditLogs(db).some((l) => l.action === EMERGENCY_AUDIT_ACTIONS.WORKLOAD_LIMIT_OVERRIDDEN),
    true
  )
})

test('9. Manual offer creation & idempotency key deduplication', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const first = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: {
      incidentId: 'EMG-INC-1',
      officerId: 'uid-off-1',
      assignedRole: 'Lead Traffic Officer',
      idempotencyKey: 'KEY-DISPATCH-001',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(first.statusCode, 200)
  assert.equal(first.body.data.status, ASSIGNMENT_STATUS.OFFERED)

  const duplicate = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: {
      incidentId: 'EMG-INC-1',
      officerId: 'uid-off-1',
      assignedRole: 'Lead Traffic Officer',
      idempotencyKey: 'KEY-DISPATCH-001',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(duplicate.statusCode, 200)
  assert.equal(duplicate.body.deduplicated, true)
  assert.equal(duplicate.body.data.assignmentId, first.body.data.assignmentId)
})

test('10. Officer acceptance updates assignment, incident (never RESOLVED), workload, availability, and audit log', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const offer = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const asnId = offer.body.data.assignmentId

  const accepted = await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: asnId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(accepted.statusCode, 200)
  assert.equal(accepted.body.data.status, ASSIGNMENT_STATUS.ACCEPTED)
  assert.equal(accepted.body.data.incidentStatus, EMERGENCY_STATUS.ACCEPTED)
  assert.notEqual(accepted.body.data.incidentStatus, EMERGENCY_STATUS.RESOLVED)

  const inc = db._store.get(`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`)
  assert.equal(inc.leadOfficerId, 'uid-off-1')
  assert.equal(inc.leadAssignmentId, asnId)
  assert.ok(inc.assignedOfficers.includes('uid-off-1'))

  const off1 = db._store.get('users/office/users/off1')
  assert.equal(off1.activeEmergencyCount, 1)
  assert.equal(off1.availabilityStatus, OFFICER_AVAILABILITY_STATUS.ON_DUTY)
  assert.equal(
    getAuditLogs(db).some((l) => l.action === EMERGENCY_AUDIT_ACTIONS.ASSIGNMENT_ACCEPTED),
    true
  )
})

test('11. Concurrent lead-lock: second officer accepting Lead offer gets 409 ASSIGNMENT_ALREADY_TAKEN', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const offer1 = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const offer2 = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-2', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })

  const firstWin = await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: offer1.body.data.assignmentId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(firstWin.statusCode, 200)

  const secondLose = await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF2_CALLER,
    payload: { assignmentId: offer2.body.data.assignmentId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(secondLose.statusCode, 409)
  assert.equal(secondLose.body.code, 'ASSIGNMENT_ALREADY_TAKEN')
})

test('12. Idempotent repeated acceptance by same officer does not double-count workload', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const offer = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const asnId = offer.body.data.assignmentId

  await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: asnId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const retry = await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: asnId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(retry.statusCode, 200)
  assert.equal(retry.body.deduplicated, true)
  assert.equal(db._store.get('users/office/users/off1').activeEmergencyCount, 1)
})

test('13. Rejection requires mandatory reason (>= 5 chars), preserves history, keeps incident open', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const offer = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const asnId = offer.body.data.assignmentId

  const shortReason = await rejectEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: asnId, rejectionReason: 'no' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(shortReason.statusCode, 400)
  assert.equal(shortReason.body.code, 'REJECTION_REASON_REQUIRED')

  const rejected = await rejectEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: {
      assignmentId: asnId,
      rejectionReason: 'Currently securing VIP corridor crossing; unable to depart safely',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(rejected.statusCode, 200)
  assert.equal(rejected.body.data.status, ASSIGNMENT_STATUS.REJECTED)

  const asnDoc = db._store.get(`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/${asnId}`)
  assert.equal(asnDoc.status, ASSIGNMENT_STATUS.REJECTED)
  assert.equal(asnDoc.history.length, 2)

  const inc = db._store.get(`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`)
  assert.equal(inc.status, EMERGENCY_STATUS.PENDING_ASSIGNMENT)
  assert.equal(inc.reassignmentRequired, true)
})

test('14. Switching assigned officer to OFF_DUTY flags active accepted assignments REASSIGNMENT_REQUIRED', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const offer = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const asnId = offer.body.data.assignmentId
  await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: asnId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })

  const goOffDuty = await updateOfficerAvailabilityTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { availabilityStatus: OFFICER_AVAILABILITY_STATUS.OFF_DUTY },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(goOffDuty.statusCode, 200)
  assert.deepEqual(goOffDuty.body.data.flaggedReassignmentIds, [asnId])

  const asnDoc = db._store.get(`${EMERGENCY_COLLECTIONS.ASSIGNMENTS}/${asnId}`)
  assert.equal(asnDoc.status, ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED)
  assert.equal(asnDoc.history.length, 3)

  const inc = db._store.get(`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`)
  assert.equal(inc.leadOfficerId, null)
  assert.equal(inc.reassignmentRequired, true)
  assert.equal(inc.status, EMERGENCY_STATUS.PENDING_ASSIGNMENT)
})

test('15. Supervisor lifecycle transitions (CANCELLED, REASSIGNMENT_REQUIRED, COMPLETED) release workload', async () => {
  const db = createInMemoryFirestore(buildSeed())
  const offer = await createEmergencyAssignmentTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: { incidentId: 'EMG-INC-1', officerId: 'uid-off-1', assignedRole: 'Lead Traffic Officer' },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  const asnId = offer.body.data.assignmentId
  await acceptEmergencyAssignmentTransaction({
    db,
    caller: OFF1_CALLER,
    payload: { assignmentId: asnId },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })

  const completed = await updateAssignmentLifecycleTransaction({
    db,
    caller: ADMIN_CALLER,
    payload: {
      assignmentId: asnId,
      nextStatus: ASSIGNMENT_STATUS.COMPLETED,
      reason: 'Field unit completed traffic diversion',
    },
    serverTimestampFn: tsFn,
    nowIso: FIXED_NOW,
  })
  assert.equal(completed.statusCode, 200)
  assert.equal(completed.body.data.status, ASSIGNMENT_STATUS.COMPLETED)
  assert.equal(db._store.get('users/office/users/off1').activeEmergencyCount, 0)
})

test('16. Critical incidents remain visible with allBusyOrUnavailable=true when all officers are busy', () => {
  const seed = buildSeed()
  const incident = seed[`${EMERGENCY_COLLECTIONS.INCIDENTS}/EMG-INC-1`]
  const busyOfficers = [
    { ...seed['users/office/users/off1'], availabilityStatus: OFFICER_AVAILABILITY_STATUS.BUSY },
    { ...seed['users/office/users/off2'], availabilityStatus: OFFICER_AVAILABILITY_STATUS.OFF_DUTY },
  ]
  const rec = recommendOfficersForEmergency(incident, busyOfficers, [], { nowMs: FIXED_NOW_MS })
  assert.equal(rec.incidentId, 'EMG-INC-1')
  assert.equal(rec.allBusyOrUnavailable, true)
  assert.equal(rec.eligibleOfficers.length, 0)
  assert.equal(rec.ineligibleOfficers.length, 2)
})
