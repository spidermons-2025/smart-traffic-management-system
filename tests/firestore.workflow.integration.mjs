import assert from 'node:assert/strict'

const PROJECT_ID = 'demo-traffic'
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'
const BASE = `http://${HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`
const COMMIT_URL = `http://${HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`

function makeToken(uid) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const payload = Buffer.from(
    JSON.stringify({
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: uid,
      user_id: uid,
      auth_time: now,
      iat: now,
      exp: now + 3600,
    })
  ).toString('base64url')
  return `${header}.${payload}.`
}

function toFsValue(val) {
  if (val === null) return { nullValue: null }
  if (typeof val === 'boolean') return { booleanValue: val }
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val }
  }
  if (typeof val === 'string') return { stringValue: val }
  if (val && val._ts) return { timestampValue: val._ts }
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } }
  throw new Error(`Unsupported value type: ${typeof val}`)
}

function toFsFields(obj) {
  const fields = {}
  for (const [k, v] of Object.entries(obj)) {
    fields[k] = toFsValue(v)
  }
  return fields
}

async function fsRequest(method, path, token, body = null) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(`${BASE}/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    json = text
  }
  return { status: res.status, ok: res.ok, body: json }
}

async function fsRunQuery(parentRel, token, structuredQuery) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const url = parentRel ? `${BASE}/${parentRel}:runQuery` : `${BASE}:runQuery`
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ structuredQuery }),
  })
  return { status: res.status, ok: res.ok, body: await res.json() }
}

async function fsCommit(token, writes) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(COMMIT_URL, {
    method: 'POST',
    headers,
    body: JSON.stringify({ writes }),
  })
  const text = await res.text()
  return { status: res.status, ok: res.ok, body: text }
}

function fullPath(rel) {
  return `projects/${PROJECT_ID}/databases/(default)/documents/${rel}`
}

const TS = { _ts: '2026-12-15T09:00:00Z' }

async function runFullWorkflowIntegrationSuite() {
  const OWNER = 'owner'
  const ADMIN = 'uid-admin-qa'
  const OFF1 = 'uid-off1-qa'
  const OFF2 = 'uid-off2-qa'
  const OFF3 = 'uid-off3-qa'
  const CIT1 = 'uid-cit1-qa'
  const CIT2 = 'uid-cit2-qa'

  const tokAdmin = makeToken(ADMIN)
  const tokOff1 = makeToken(OFF1)
  const tokOff2 = makeToken(OFF2)
  const tokOff3 = makeToken(OFF3)
  const tokCit1 = makeToken(CIT1)
  const tokCit2 = makeToken(CIT2)

  // Seed Admin & 3 Officials
  assert.equal(
    (
      await fsRequest('PATCH', 'users/admin/users/sir', OWNER, {
        fields: toFsFields({
          docId: 'sir',
          uid: ADMIN,
          name: 'Sir',
          email: 'sir@stms.demo',
          phone: '',
          role: 'admin',
          accountStatus: 'active',
          assignedZone: null,
          address: '',
          emailVerified: true,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).ok,
    true
  )
  assert.equal(
    (
      await fsRequest('PATCH', `roleIndex/${ADMIN}`, OWNER, {
        fields: toFsFields({ uid: ADMIN, role: 'admin', profileDocId: 'sir', createdAt: TS }),
      })
    ).ok,
    true
  )

  for (const [docId, uid, name, email] of [
    ['atif', OFF1, 'Atif', 'atif@stms.demo'],
    ['prince', OFF2, 'Prince', 'prince@stms.demo'],
    ['rudra', OFF3, 'Rudraneel', 'rudra@stms.demo'],
  ]) {
    assert.equal(
      (
        await fsRequest('PATCH', `users/office/users/${docId}`, OWNER, {
          fields: toFsFields({
            docId,
            uid,
            name,
            email,
            phone: '',
            role: 'office',
            accountStatus: 'active',
            assignedZone: 'Zone A',
            badgeNumber: 'TRF-101',
            shift: 'Morning',
            address: '',
            emailVerified: true,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).ok,
      true
    )
    assert.equal(
      (
        await fsRequest('PATCH', `roleIndex/${uid}`, OWNER, {
          fields: toFsFields({ uid, role: 'office', profileDocId: docId, createdAt: TS }),
        })
      ).ok,
      true
    )
  }

  // 1. Atomic Citizen signup + Security blocks on self-escalation
  assert.equal(
    (
      await fsRequest('PATCH', `users/admin/users/hacker`, tokCit1, {
        fields: toFsFields({
          docId: 'hacker',
          uid: CIT1,
          name: 'Hacker',
          email: 'saad@stms.demo',
          phone: '',
          role: 'admin',
          accountStatus: 'active',
          assignedZone: null,
          address: '',
          emailVerified: false,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )

  for (const [docId, uid, tok, name, email] of [
    ['saad', CIT1, tokCit1, 'Saad', 'saad@stms.demo'],
    ['puja', CIT2, tokCit2, 'Puja', 'puja@stms.demo'],
  ]) {
    const signup = await fsCommit(tok, [
      {
        update: {
          name: fullPath(`users/citizen/users/${docId}`),
          fields: toFsFields({
            docId,
            uid,
            name,
            email,
            phone: '',
            role: 'citizen',
            accountStatus: 'active',
            assignedZone: null,
            address: '',
            emailVerified: false,
            createdAt: TS,
            updatedAt: TS,
          }),
        },
        currentDocument: { exists: false },
      },
      {
        update: {
          name: fullPath(`roleIndex/${uid}`),
          fields: toFsFields({ uid, role: 'citizen', profileDocId: docId, createdAt: TS }),
        },
        currentDocument: { exists: false },
      },
    ])
    assert.equal(signup.ok, true, `Citizen ${name} signup failed: ${signup.body}`)
  }

  // 2. Citizen Vehicle Registration + Owner-scoped Query + Edit + Admin Approval & Rejection
  const vehId1 = 'VEH-QA-1'
  const vehId2 = 'VEH-QA-2'
  for (const [vehId, reg, norm] of [
    [vehId1, 'WB-99-QA-2026', 'WB99QA2026'],
    [vehId2, 'WB-88-QA-2026', 'WB88QA2026'],
  ]) {
    assert.equal(
      (
        await fsRequest('PATCH', `users/citizen/vehicles/${vehId}`, tokCit1, {
          fields: toFsFields({
            vehicleId: vehId,
            ownerId: CIT1,
            registrationNumber: reg,
            normalizedRegistrationNumber: norm,
            vehicleType: 'Car',
            manufacturer: 'Toyota',
            model: 'Etios',
            color: 'Silver',
            fuelType: 'Petrol',
            registrationDate: '2025-05-15',
            status: 'Pending Verification',
            verifiedAt: null,
            rejectionReason: '',
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).ok,
      true
    )
  }

  // Unscoped plate query by Citizen MUST fail (403); ownerId query MUST pass (200)
  assert.equal(
    (
      await fsRunQuery('users/citizen', tokCit1, {
        from: [{ collectionId: 'vehicles' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'normalizedRegistrationNumber' },
            op: 'EQUAL',
            value: { stringValue: 'WB99QA2026' },
          },
        },
        limit: 1,
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRunQuery('users/citizen', tokCit1, {
        from: [{ collectionId: 'vehicles' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'ownerId' },
            op: 'EQUAL',
            value: { stringValue: CIT1 },
          },
        },
        limit: 50,
      })
    ).status,
    200
  )

  // Citizen 2 cannot view or update Citizen 1 vehicle; Official cannot approve vehicle
  assert.equal((await fsRequest('GET', `users/citizen/vehicles/${vehId1}`, tokCit2)).status, 403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/vehicles/${vehId1}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'Verified', updatedAt: TS }) }
      )
    ).status,
    403
  )

  // Admin approves vehId1 and rejects vehId2 (with reason)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/vehicles/${vehId1}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedAt&updateMask.fieldPaths=verifiedBy&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ status: 'Verified', verifiedAt: TS, verifiedBy: ADMIN, updatedAt: TS }) }
      )
    ).ok,
    true
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/vehicles/${vehId2}?updateMask.fieldPaths=status&updateMask.fieldPaths=rejectionReason&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        {
          fields: toFsFields({
            status: 'Rejected',
            rejectionReason: 'Chassis photo unclear',
            updatedAt: TS,
          }),
        }
      )
    ).ok,
    true
  )

  // Official read-only lookup sees Verified vehId1
  assert.equal((await fsRequest('GET', `users/citizen/vehicles/${vehId1}`, tokOff1)).status, 200)

  // 3. Admin creates violation category + Official reports violation + Conflict-of-interest + Assignment + Approval -> Single E-Challan
  const vtId = 'VTP-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/admin/violationTypes/${vtId}`, tokAdmin, {
        fields: toFsFields({
          violationTypeId: vtId,
          name: 'Signal Jumping',
          description: 'Crossing stop-line on active red light phase',
          vehicleCategory: 'All Vehicles',
          fineAmount: 1000,
          defaultFineAmount: 1000,
          legalReference: 'MV Act 119',
          severity: 'High',
          status: 'Active',
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).ok,
    true
  )

  const vioId = 'VIO-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/violations/${vioId}`, tokOff1, {
        fields: toFsFields({
          violationId: vioId,
          vehicleId: vehId1,
          ownerId: CIT1,
          violationTypeId: vtId,
          violationType: 'Signal Jumping',
          registrationNumber: 'WB-99-QA-2026',
          location: 'MG Road & Central Corridor',
          latitude: 22.7204,
          longitude: 88.4807,
          violationDate: '2026-12-15',
          violationTime: '09:30',
          description: 'Vehicle crossed red light stop-line during signal phase.',
          evidenceReference: 'MANUAL-REPORT',
          evidenceUrl: '',
          evidenceType: 'Officer Photo',
          reportedBy: 'Atif',
          createdByOfficerId: OFF1,
          assignedOfficerId: null,
          detectionSource: 'Manual Report',
          reviewStatus: 'Pending Review',
          citizenNotes: '',
          reviewedBy: null,
          reviewedAt: null,
          fineAmountSnapshot: 1000,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).ok,
    true
  )

  // Admin cannot assign to submitting officer OFF1; CAN assign to OFF2
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/office/violations/${vioId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=reviewStatus&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ assignedOfficerId: OFF1, reviewStatus: 'Assigned', updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/office/violations/${vioId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=reviewStatus&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ assignedOfficerId: OFF2, reviewStatus: 'Assigned', updatedAt: TS }) }
      )
    ).ok,
    true
  )

  // Unassigned Official OFF3 cannot review
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/office/violations/${vioId}?updateMask.fieldPaths=reviewStatus&updateMask.fieldPaths=reviewedBy&updateMask.fieldPaths=reviewedAt&updateMask.fieldPaths=updatedAt`,
        tokOff3,
        {
          fields: toFsFields({
            reviewStatus: 'Approved',
            reviewedBy: OFF3,
            reviewedAt: TS,
            updatedAt: TS,
          }),
        }
      )
    ).status,
    403
  )

  // Assigned Official OFF2 approves + generates deterministic CHL-VIO-QA-1 atomically
  const challanId = `CHL-${vioId}`

  // Pre-creation deterministic challan existence check (matches _finalizeReview tx.get(challanRef)):
  // Assigned Official OFF2 gets 404 (allowed non-existent read, NOT 403); unrelated Officer & Citizen get 403.
  assert.equal((await fsRequest('GET', `users/office/challans/${challanId}`, tokOff2)).status, 404)
  assert.equal((await fsRequest('GET', `users/office/challans/${challanId}`, tokOff3)).status, 403)
  assert.equal((await fsRequest('GET', `users/office/challans/${challanId}`, tokCit1)).status, 403)

  const approveTx = await fsCommit(tokOff2, [
    {
      update: {
        name: fullPath(`users/office/violations/${vioId}`),
        fields: toFsFields({
          reviewStatus: 'Approved',
          citizenNotes: 'Red-light breach confirmed.',
          rejectionReason: '',
          reviewedBy: OFF2,
          reviewedAt: TS,
          updatedAt: TS,
        }),
      },
      updateMask: {
        fieldPaths: ['reviewStatus', 'citizenNotes', 'rejectionReason', 'reviewedBy', 'reviewedAt', 'updatedAt'],
      },
    },
    {
      update: {
        name: fullPath(`users/office/challans/${challanId}`),
        fields: toFsFields({
          challanId,
          challanNumber: 'STMS-2026-000999',
          violationId: vioId,
          vehicleId: vehId1,
          ownerId: CIT1,
          registrationNumber: 'WB-99-QA-2026',
          violationTypeId: vtId,
          violationType: 'Signal Jumping',
          violationDescription: 'Vehicle crossed red light stop-line during signal phase.',
          location: 'MG Road & Central Corridor',
          fineAmount: 1000,
          status: 'Pending Payment',
          issuedAt: TS,
          dueAt: '2026-12-30',
          createdBy: OFF2,
          cancellationReason: '',
          cancelledAt: null,
          paidAt: null,
          paymentId: null,
          createdAt: TS,
          updatedAt: TS,
        }),
      },
      currentDocument: { exists: false },
    },
  ])
  assert.equal(approveTx.ok, true, `OFF2 approval failed: ${approveTx.body}`)

  // Duplicate challan create with different ID MUST be denied (403)
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/challans/CHL-DUPE`, tokOff2, {
        fields: toFsFields({
          challanId: 'CHL-DUPE',
          challanNumber: 'STMS-2026-000888',
          violationId: vioId,
          vehicleId: vehId1,
          ownerId: CIT1,
          registrationNumber: 'WB-99-QA-2026',
          violationTypeId: vtId,
          violationType: 'Signal Jumping',
          violationDescription: 'Dupe',
          location: 'MG Road',
          fineAmount: 1000,
          status: 'Pending Payment',
          issuedAt: TS,
          dueAt: '2026-12-30',
          createdBy: OFF2,
          cancellationReason: '',
          cancelledAt: null,
          paidAt: null,
          paymentId: null,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )

  // 4. Demo Payment failure preserves Pending Payment; Demo Payment success atomically settles Challan
  const payFailId = 'PAY-FAIL-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/payments/${payFailId}`, tokCit1, {
        fields: toFsFields({
          paymentId: payFailId,
          transactionId: 'TXN-DEMO-FAIL-1',
          challanId,
          challanNumber: 'STMS-2026-000999',
          ownerId: CIT1,
          registrationNumber: 'WB-99-QA-2026',
          amount: 1000,
          paymentMethod: 'UPI Demo',
          paymentStatus: 'Initiated',
          initiatedAt: TS,
          completedAt: null,
          failureReason: null,
          receiptNumber: null,
          demoOnly: true,
        }),
      })
    ).ok,
    true
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/payments/${payFailId}?updateMask.fieldPaths=paymentStatus&updateMask.fieldPaths=completedAt&updateMask.fieldPaths=failureReason&updateMask.fieldPaths=receiptNumber`,
        tokCit1,
        {
          fields: toFsFields({
            paymentStatus: 'Failed',
            completedAt: TS,
            failureReason: 'Simulated UPI timeout',
            receiptNumber: null,
          }),
        }
      )
    ).ok,
    true
  )

  const payOkId = 'PAY-OK-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/payments/${payOkId}`, tokCit1, {
        fields: toFsFields({
          paymentId: payOkId,
          transactionId: 'TXN-DEMO-OK-1',
          challanId,
          challanNumber: 'STMS-2026-000999',
          ownerId: CIT1,
          registrationNumber: 'WB-99-QA-2026',
          amount: 1000,
          paymentMethod: 'UPI Demo',
          paymentStatus: 'Initiated',
          initiatedAt: TS,
          completedAt: null,
          failureReason: null,
          receiptNumber: null,
          demoOnly: true,
        }),
      })
    ).ok,
    true
  )

  // Citizen 2 CANNOT pay Citizen 1's challan
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/payments/PAY-STEAL`, tokCit2, {
        fields: toFsFields({
          paymentId: 'PAY-STEAL',
          transactionId: 'TXN-STEAL',
          challanId,
          challanNumber: 'STMS-2026-000999',
          ownerId: CIT2,
          registrationNumber: 'WB-99-QA-2026',
          amount: 1000,
          paymentMethod: 'UPI Demo',
          paymentStatus: 'Initiated',
          initiatedAt: TS,
          completedAt: null,
          failureReason: null,
          receiptNumber: null,
          demoOnly: true,
        }),
      })
    ).status,
    403
  )

  const settleTx = await fsCommit(tokCit1, [
    {
      update: {
        name: fullPath(`users/citizen/payments/${payOkId}`),
        fields: toFsFields({
          paymentStatus: 'Successful',
          completedAt: TS,
          failureReason: null,
          receiptNumber: 'RCPT-DEMO-1',
        }),
      },
      updateMask: {
        fieldPaths: ['paymentStatus', 'completedAt', 'failureReason', 'receiptNumber'],
      },
    },
    {
      update: {
        name: fullPath(`users/office/challans/${challanId}`),
        fields: toFsFields({ status: 'Paid', paidAt: TS, paymentId: payOkId, updatedAt: TS }),
      },
      updateMask: {
        fieldPaths: ['status', 'paidAt', 'paymentId', 'updatedAt'],
      },
    },
  ])
  assert.equal(settleTx.ok, true, `Citizen settle tx failed: ${settleTx.body}`)

  // 5. Notifications creation + owner mark-read + cross-user read blocked
  const ntfId = 'NTF-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/notifications/${ntfId}`, tokAdmin, {
        fields: toFsFields({
          notificationId: ntfId,
          userId: CIT1,
          title: 'Vehicle Verified',
          message: 'Your vehicle WB-99-QA-2026 has been verified.',
          type: 'success',
          read: false,
          createdAt: TS,
        }),
      })
    ).ok,
    true
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/notifications/${ntfId}?updateMask.fieldPaths=read`,
        tokCit1,
        { fields: toFsFields({ read: true }) }
      )
    ).ok,
    true
  )
  assert.equal(
    (await fsRequest('GET', `users/citizen/notifications/${ntfId}`, tokCit2)).status,
    403
  )

  // 6. Stage 2: Junctions (Admin write, Office read, Citizen blocked)
  const jncId = 'JNC-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/junctions/${jncId}`, tokCit1, {
        fields: toFsFields({
          junctionId: jncId,
          name: 'Rogue Junction',
          corridor: 'Main Rd',
          latitude: 22.5726,
          longitude: 88.3639,
          signalModes: ['Adaptive'],
          currentSignalState: 'Adaptive',
          operationalStatus: 'Active',
          trafficDensity: 'Moderate',
          densityMode: 'Simulated',
          createdBy: CIT1,
          updatedBy: CIT1,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/junctions/${jncId}`, tokAdmin, {
        fields: toFsFields({
          junctionId: jncId,
          name: 'Park Street Crossing',
          corridor: 'Park Street × J.N. Road',
          latitude: 22.5529,
          longitude: 88.3526,
          signalModes: ['Fixed', 'Adaptive', 'Emergency Priority'],
          currentSignalState: 'Adaptive',
          operationalStatus: 'Active',
          trafficDensity: 'Heavy',
          densityMode: 'Simulated',
          createdBy: ADMIN,
          updatedBy: ADMIN,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal((await fsRequest('GET', `users/office/junctions/${jncId}`, tokOff1)).status, 200)
  assert.equal((await fsRequest('GET', `users/office/junctions/${jncId}`, tokCit1)).status, 403)

  // 7. Stage 3: Emergency Corridors (Citizen blocked from creating or reading; Officer/Admin allowed)
  const emgId = 'EMG-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/emergencies/${emgId}`, tokCit1, {
        fields: toFsFields({
          emergencyId: emgId,
          vehicleCategory: 'Ambulance',
          originName: 'Park Street Trauma',
          originLat: 22.5529,
          originLng: 88.3526,
          destinationName: 'Apollo Hub',
          destinationLat: 22.5612,
          destinationLng: 88.4018,
          junctionIds: [jncId],
          junctionNames: ['Park Street Crossing'],
          routeCoordinates: ['22.5529,88.3526', '22.5612,88.4018'],
          distanceKm: 6.4,
          estimatedMinutes: 9,
          routingSource: 'Simulated Corridor Path',
          status: 'Active',
          createdBy: CIT1,
          createdByName: 'Saad',
          prioritySimulationOnly: true,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/emergencies/${emgId}`, tokOff1, {
        fields: toFsFields({
          emergencyId: emgId,
          vehicleCategory: 'Ambulance',
          originName: 'Park Street Trauma',
          originLat: 22.5529,
          originLng: 88.3526,
          destinationName: 'Apollo Hub',
          destinationLat: 22.5612,
          destinationLng: 88.4018,
          junctionIds: [jncId],
          junctionNames: ['Park Street Crossing'],
          routeCoordinates: ['22.5529,88.3526', '22.5612,88.4018'],
          distanceKm: 6.4,
          estimatedMinutes: 9,
          routingSource: 'Simulated Corridor Path',
          status: 'Active',
          createdBy: OFF1,
          createdByName: 'Atif',
          prioritySimulationOnly: true,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal((await fsRequest('GET', `users/office/emergencies/${emgId}`, tokCit1)).status, 403)
  assert.equal((await fsRequest('GET', `users/office/emergencies/${emgId}`, tokAdmin)).status, 200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/office/emergencies/${emgId}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'Completed', updatedAt: TS }) }
      )
    ).status,
    200
  )

  // 8. Stage 2 & 5: Citizen Incident -> Admin Assign -> Citizen blocked from resolving -> Assigned Officer resolves -> Admin publishes anonymized Public Notice -> Unauthenticated GET succeeds
  const incId = 'INC-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/incidents/${incId}`, tokCit1, {
        fields: toFsFields({
          incidentId: incId,
          reporterId: CIT1,
          reporterRole: 'citizen',
          reporterName: 'Saad',
          category: 'Broken Traffic Signal',
          severity: 'High',
          location: 'Park Street Crossing',
          latitude: 22.5529,
          longitude: 88.3526,
          description: 'Northbound traffic signal controller stuck on flashing amber.',
          evidenceHash: '',
          evidenceFileName: '',
          status: 'Submitted',
          assignedOfficerId: null,
          assignedOfficerName: '',
          resolutionNotes: '',
          isPublicAdvisory: false,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  // Citizen cannot resolve own incident
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incId}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionNotes&updateMask.fieldPaths=updatedAt`,
        tokCit1,
        { fields: toFsFields({ status: 'Resolved', resolutionNotes: 'Self-resolved', updatedAt: TS }) }
      )
    ).status,
    403
  )
  // Admin assigns incident to OFF1
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=assignedOfficerName&updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        {
          fields: toFsFields({
            assignedOfficerId: OFF1,
            assignedOfficerName: 'Atif',
            status: 'Assigned',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )
  // Unassigned officer OFF3 cannot resolve; assigned officer OFF1 resolves (200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incId}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionNotes&updateMask.fieldPaths=updatedAt`,
        tokOff3,
        { fields: toFsFields({ status: 'Resolved', resolutionNotes: 'Unauthorized', updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incId}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionNotes&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        {
          fields: toFsFields({
            status: 'Resolved',
            resolutionNotes: 'Signal controller reset and restored.',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )
  // Admin publishes anonymized publicNotice -> unauthenticated GET succeeds (200) -> Citizen denied creating publicNotice (403)
  const pubId = `PUB-${incId}`
  assert.equal(
    (
      await fsRequest('PATCH', `publicNotices/${pubId}`, tokCit1, {
        fields: toFsFields({
          noticeId: pubId,
          sourceIncidentId: incId,
          category: 'Broken Traffic Signal',
          severity: 'High',
          location: 'Park Street Crossing',
          latitude: 22.5529,
          longitude: 88.3526,
          advisoryStatus: 'Resolved',
          summary: 'Broken Traffic Signal around Park Street Crossing.',
          active: false,
          publishedAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', `publicNotices/${pubId}`, tokAdmin, {
        fields: toFsFields({
          noticeId: pubId,
          sourceIncidentId: incId,
          category: 'Broken Traffic Signal',
          severity: 'High',
          location: 'Park Street Crossing',
          latitude: 22.5529,
          longitude: 88.3526,
          advisoryStatus: 'Resolved',
          summary: 'Broken Traffic Signal reported around Park Street Crossing (Current status: Resolved).',
          active: false,
          publishedAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal((await fsRequest('GET', `publicNotices/${pubId}`, null)).status, 200)

  // 8b. SmartTraffic 3.0 Incident Conflict-of-Interest & Role-Assignment Guards:
  // Officer OFF1 reports INC-COI-1 -> Admin CANNOT assign INC-COI-1 back to OFF1 (403)
  // Admin CANNOT assign to Citizen CIT1 (403), Officer/Citizen CANNOT assign (403),
  // Admin assigns to independent OFF2 (200), reporter OFF1 CANNOT resolve (403), OFF2 resolves (200)
  const incCoiId = 'INC-COI-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/incidents/${incCoiId}`, tokOff1, {
        fields: toFsFields({
          incidentId: incCoiId,
          reporterId: OFF1,
          reporterRole: 'office',
          reporterName: 'Atif',
          category: 'Road Blockage',
          severity: 'High',
          location: 'Esplanade West Corridor',
          latitude: 22.5675,
          longitude: 88.3511,
          description: 'Fallen crane blocking two lanes near central bus terminus.',
          evidenceHash: '',
          evidenceFileName: '',
          status: 'Submitted',
          assignedOfficerId: null,
          assignedOfficerName: '',
          resolutionNotes: '',
          isPublicAdvisory: false,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  // Reporter self-assignment blocked (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incCoiId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=assignedOfficerName&updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        {
          fields: toFsFields({
            assignedOfficerId: OFF1,
            assignedOfficerName: 'Atif',
            status: 'Assigned',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    403
  )
  // Assigning to non-officer Citizen CIT1 blocked (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incCoiId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=assignedOfficerName&updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        {
          fields: toFsFields({
            assignedOfficerId: CIT1,
            assignedOfficerName: 'Saad',
            status: 'Assigned',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    403
  )
  // Unauthorized Officer OFF2 cannot assign incidents (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incCoiId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=assignedOfficerName&updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokOff2,
        {
          fields: toFsFields({
            assignedOfficerId: OFF2,
            assignedOfficerName: 'Prince',
            status: 'Assigned',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    403
  )
  // Admin assigns OFF1's incident to independent OFF2 -> 200
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incCoiId}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=assignedOfficerName&updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        {
          fields: toFsFields({
            assignedOfficerId: OFF2,
            assignedOfficerName: 'Prince',
            status: 'Assigned',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )
  // Reporter OFF1 cannot resolve INC-COI-1 assigned to OFF2 (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incCoiId}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionNotes&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'Resolved', resolutionNotes: 'Self check', updatedAt: TS }) }
      )
    ).status,
    403
  )
  // Assigned OFF2 resolves cleanly (200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/incidents/${incCoiId}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionNotes&updateMask.fieldPaths=updatedAt`,
        tokOff2,
        { fields: toFsFields({ status: 'Resolved', resolutionNotes: 'Road cleared safely.', updatedAt: TS }) }
      )
    ).status,
    200
  )

  // 9. Stage 4: Digital Evidence Vault (Officer logs SHA-256 -> Citizen denied read)
  const evdId = 'EVD-QA-1'
  const sha256Sample = 'a'.repeat(64)
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/evidenceVault/${evdId}`, tokOff1, {
        fields: toFsFields({
          evidenceId: evdId,
          relatedType: 'Violation',
          relatedId: vioId,
          fileName: 'red-light-frame.jpg',
          fileType: 'image/jpeg',
          fileSize: 204800,
          sha256Hash: sha256Sample,
          capturedLat: 22.7204,
          capturedLng: 88.4807,
          uploadedBy: OFF1,
          uploadedByRole: 'office',
          uploadedByName: 'Atif',
          verificationStatus: 'Recorded (SHA-256 Metadata Only)',
          storageNote: 'Firebase Spark Storage disabled: SHA-256 integrity hash & metadata logged cleanly.',
          accessCount: 0,
          lastAccessedAt: null,
          createdAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/office/evidenceVault/${evdId}?updateMask.fieldPaths=accessCount&updateMask.fieldPaths=lastAccessedAt`,
        tokOff1,
        { fields: toFsFields({ accessCount: 1, lastAccessedAt: TS }) }
      )
    ).status,
    200
  )
  assert.equal((await fsRequest('GET', `users/office/evidenceVault/${evdId}`, tokCit1)).status, 403)
  assert.equal((await fsRequest('GET', `users/office/evidenceVault/${evdId}`, tokOff2)).status, 403)
  assert.equal((await fsRequest('GET', `users/office/evidenceVault/${evdId}`, tokAdmin)).status, 200)

  // 10. Stage 4: Challan Appeals (Paid challan appeal, self-approval blocked, atomic Admin waiver on unpaid challan)
  const aplPaidId = 'APL-QA-PAID'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/appeals/${aplPaidId}`, tokCit1, {
        fields: toFsFields({
          appealId: aplPaidId,
          challanId,
          challanNumber: 'STMS-2026-000999',
          violationId: vioId,
          ownerId: CIT1,
          ownerName: 'Saad',
          registrationNumber: 'WB-99-QA-2026',
          reason: 'Emergency ambulance yield forced temporary line crossing; requesting record review.',
          evidenceReference: 'dashcam-clip.mp4',
          evidenceHash: sha256Sample,
          status: 'Submitted',
          adminDecisionNotes: '',
          reviewedBy: null,
          reviewedAt: null,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  // Citizen cannot self-approve their own appeal
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/appeals/${aplPaidId}?updateMask.fieldPaths=status&updateMask.fieldPaths=adminDecisionNotes&updateMask.fieldPaths=reviewedBy&updateMask.fieldPaths=reviewedAt&updateMask.fieldPaths=updatedAt`,
        tokCit1,
        {
          fields: toFsFields({
            status: 'Approved - Waived',
            adminDecisionNotes: 'Self-approved fraud attempt',
            reviewedBy: CIT1,
            reviewedAt: TS,
            updatedAt: TS,
          }),
        }
      )
    ).status,
    403
  )

  // Create second violation & unpaid challan for atomic Appeal Waiver test
  const vioId2 = 'VIO-QA-2'
  const challanId2 = `CHL-${vioId2}`
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/violations/${vioId2}`, tokOff1, {
        fields: toFsFields({
          violationId: vioId2,
          vehicleId: vehId1,
          ownerId: CIT1,
          violationTypeId: vtId,
          violationType: 'Signal Jumping',
          registrationNumber: 'WB-99-QA-2026',
          location: 'Park Street Crossing',
          latitude: 22.5529,
          longitude: 88.3526,
          violationDate: '2026-12-15',
          violationTime: '10:15',
          description: 'Second test violation for unpaid challan appeal waiver workflow.',
          evidenceReference: 'MANUAL-REPORT-2',
          evidenceUrl: '',
          evidenceType: 'Officer Photo',
          reportedBy: 'Atif',
          createdByOfficerId: OFF1,
          assignedOfficerId: null,
          detectionSource: 'Manual Report',
          reviewStatus: 'Pending Review',
          citizenNotes: '',
          reviewedBy: null,
          reviewedAt: null,
          fineAmountSnapshot: 1000,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/office/violations/${vioId2}?updateMask.fieldPaths=assignedOfficerId&updateMask.fieldPaths=reviewStatus&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ assignedOfficerId: OFF2, reviewStatus: 'Assigned', updatedAt: TS }) }
      )
    ).status,
    200
  )
  const approveTx2 = await fsCommit(tokOff2, [
    {
      update: {
        name: fullPath(`users/office/violations/${vioId2}`),
        fields: toFsFields({
          reviewStatus: 'Approved',
          citizenNotes: 'Approved for unpaid appeal waiver test.',
          rejectionReason: '',
          reviewedBy: OFF2,
          reviewedAt: TS,
          updatedAt: TS,
        }),
      },
      updateMask: {
        fieldPaths: ['reviewStatus', 'citizenNotes', 'rejectionReason', 'reviewedBy', 'reviewedAt', 'updatedAt'],
      },
    },
    {
      update: {
        name: fullPath(`users/office/challans/${challanId2}`),
        fields: toFsFields({
          challanId: challanId2,
          challanNumber: 'STMS-2026-001000',
          violationId: vioId2,
          vehicleId: vehId1,
          ownerId: CIT1,
          registrationNumber: 'WB-99-QA-2026',
          violationTypeId: vtId,
          violationType: 'Signal Jumping',
          violationDescription: 'Second test violation for unpaid challan appeal waiver workflow.',
          location: 'Park Street Crossing',
          fineAmount: 1000,
          status: 'Pending Payment',
          issuedAt: TS,
          dueAt: '2026-12-30',
          createdBy: OFF2,
          cancellationReason: '',
          cancelledAt: null,
          paidAt: null,
          paymentId: null,
          createdAt: TS,
          updatedAt: TS,
        }),
      },
      currentDocument: { exists: false },
    },
  ])
  assert.equal(approveTx2.ok, true, `OFF2 second approval failed: ${approveTx2.body}`)

  const aplUnpaidId = 'APL-QA-UNPAID'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/appeals/${aplUnpaidId}`, tokCit1, {
        fields: toFsFields({
          appealId: aplUnpaidId,
          challanId: challanId2,
          challanNumber: 'STMS-2026-001000',
          violationId: vioId2,
          ownerId: CIT1,
          ownerName: 'Saad',
          registrationNumber: 'WB-99-QA-2026',
          reason: 'Signal controller was malfunctioning per resolved incident INC-QA-1.',
          evidenceReference: 'INC-QA-1',
          evidenceHash: '',
          status: 'Submitted',
          adminDecisionNotes: '',
          reviewedBy: null,
          reviewedAt: null,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )

  // Admin atomically waives unpaid challan CHL-VIO-QA-2 via Appeal APL-QA-UNPAID
  const waiveTx = await fsCommit(tokAdmin, [
    {
      update: {
        name: fullPath(`users/office/challans/${challanId2}`),
        fields: toFsFields({
          status: 'Cancelled',
          cancellationReason: `Appeal ${aplUnpaidId} approved: Signal malfunction verified.`,
          cancelledBy: ADMIN,
          cancelledAt: TS,
          updatedAt: TS,
        }),
      },
      updateMask: {
        fieldPaths: ['status', 'cancellationReason', 'cancelledBy', 'cancelledAt', 'updatedAt'],
      },
    },
    {
      update: {
        name: fullPath(`users/citizen/appeals/${aplUnpaidId}`),
        fields: toFsFields({
          status: 'Approved - Waived',
          adminDecisionNotes: 'Signal malfunction verified.',
          reviewedBy: ADMIN,
          reviewedAt: TS,
          updatedAt: TS,
        }),
      },
      updateMask: {
        fieldPaths: ['status', 'adminDecisionNotes', 'reviewedBy', 'reviewedAt', 'updatedAt'],
      },
    },
  ])
  assert.equal(waiveTx.ok, true, `Admin atomic appeal waiver failed: ${waiveTx.body}`)

  // Activity logging check for new Stage 2-5 action strings
  assert.equal(
    (
      await fsRequest('PATCH', `users/admin/activities/ACT-QA-MOBILITY`, tokOff1, {
        fields: toFsFields({
          activityId: 'ACT-QA-MOBILITY',
          actorId: OFF1,
          actorRole: 'office',
          actorName: 'Atif',
          action: 'Emergency Corridor Completed',
          targetId: emgId,
          targetType: 'Emergency Operations',
          description: 'Marked emergency corridor EMG-QA-1 as Completed.',
          createdAt: TS,
        }),
      })
    ).status,
    200
  )

  console.log('ALL PHASE 12 + STAGE 2-5 FIRESTORE WORKFLOW & SECURITY INTEGRATION TESTS PASSED!')
}

runFullWorkflowIntegrationSuite().catch((err) => {
  console.error('INTEGRATION SUITE FAILED:', err)
  process.exit(1)
})
