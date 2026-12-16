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
  if (val && typeof val === 'object') return { mapValue: { fields: toFsFields(val) } }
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
  const vehId3 = 'VEH-QA-3'
  for (const [vehId, reg, norm] of [
    [vehId1, 'WB-99-QA-2026', 'WB99QA2026'],
    [vehId2, 'WB-88-QA-2026', 'WB88QA2026'],
    [vehId3, 'WB-77-QA-2026', 'WB77QA2026'],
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

  // Citizen 2 cannot view or update Citizen 1 vehicle; Official cannot approve without verifiedBy/verifiedAt, suspend, or edit core fields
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
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/vehicles/${vehId1}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedAt&updateMask.fieldPaths=verifiedBy&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'Suspended', verifiedAt: TS, verifiedBy: OFF1, updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/vehicles/${vehId1}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedAt&updateMask.fieldPaths=verifiedBy&updateMask.fieldPaths=model&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'Verified', verifiedAt: TS, verifiedBy: OFF1, model: 'Corolla', updatedAt: TS }) }
      )
    ).status,
    403
  )

  // Official CAN verify a Pending Verification vehicle with verifiedBy == OFF1 and verifiedAt
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/vehicles/${vehId3}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedAt&updateMask.fieldPaths=verifiedBy&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'Verified', verifiedAt: TS, verifiedBy: OFF1, updatedAt: TS }) }
      )
    ).status,
    200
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
          advisoryStatus: 'PUBLISHED',
          summary: 'Broken Traffic Signal reported around Park Street Crossing (Status: PUBLISHED).',
          active: true,
          publishedAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal((await fsRequest('GET', `publicNotices/${pubId}`, null)).status, 200)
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
          advisoryStatus: 'ARCHIVED',
          summary: 'Broken Traffic Signal advisory archived.',
          active: false,
          publishedAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal((await fsRequest('GET', `publicNotices/${pubId}`, null)).status, 403)
  assert.equal((await fsRequest('GET', `publicNotices/${pubId}`, tokAdmin)).status, 200)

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

  // =========================================================================
  // 13. Admin Restructuring: Citizen Control, Grievances, Depts, Duties & 5-Role RBAC
  // =========================================================================

  // 13a. Citizen cannot self-activate/suspend own accountStatus (403); Admin can suspend & reactivate Puja (`puja`)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/citizen/users/puja?updateMask.fieldPaths=accountStatus&updateMask.fieldPaths=statusReason&updateMask.fieldPaths=updatedAt',
        tokCit2,
        { fields: toFsFields({ accountStatus: 'suspended', statusReason: 'Self-hack', updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/citizen/users/puja?updateMask.fieldPaths=accountStatus&updateMask.fieldPaths=statusReason&updateMask.fieldPaths=updatedAt',
        tokAdmin,
        { fields: toFsFields({ accountStatus: 'suspended', statusReason: 'Duplicate unverified plates', updatedAt: TS }) }
      )
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/citizen/users/puja?updateMask.fieldPaths=accountStatus&updateMask.fieldPaths=statusReason&updateMask.fieldPaths=updatedAt',
        tokAdmin,
        { fields: toFsFields({ accountStatus: 'active', statusReason: '', updatedAt: TS }) }
      )
    ).status,
    200
  )

  // 13b. Citizen Complaints & Grievances isolation
  const grvId = 'GRV-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/citizen/grievances/${grvId}`, tokCit1, {
        fields: toFsFields({
          grievanceId: grvId,
          ownerId: CIT1,
          ownerName: 'Saad',
          type: 'Grievance',
          category: 'Payment Dispute',
          subject: 'Duplicate receipt query',
          description: 'Need verification on payment transaction reference.',
          relatedRecordId: 'STMS-2026-000001',
          priority: 'Medium',
          status: 'Submitted',
          assignedOfficerId: null,
          adminNotes: '',
          reviewedBy: null,
          reviewedAt: null,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  // Another Citizen (CIT2) cannot read CIT1's grievance (403)
  assert.equal(
    (await fsRequest('GET', `users/citizen/grievances/${grvId}`, tokCit2)).status,
    403
  )
  // CIT1 cannot self-resolve own grievance (403); Admin resolves cleanly (200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/grievances/${grvId}?updateMask.fieldPaths=status&updateMask.fieldPaths=adminNotes&updateMask.fieldPaths=reviewedBy&updateMask.fieldPaths=reviewedAt&updateMask.fieldPaths=updatedAt`,
        tokCit1,
        { fields: toFsFields({ status: 'Resolved', adminNotes: 'Self approved', reviewedBy: CIT1, reviewedAt: TS, updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `users/citizen/grievances/${grvId}?updateMask.fieldPaths=status&updateMask.fieldPaths=adminNotes&updateMask.fieldPaths=reviewedBy&updateMask.fieldPaths=reviewedAt&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ status: 'Resolved', adminNotes: 'Verified receipt ledger cleanly.', reviewedBy: ADMIN, reviewedAt: TS, updatedAt: TS }) }
      )
    ).status,
    200
  )

  // 13c. Departments & Designations (Admin writes, Office reads, Citizen denied)
  assert.equal(
    (
      await fsRequest('PATCH', 'users/admin/departments/DEPT-QA', tokCit1, {
        fields: toFsFields({
          deptId: 'DEPT-QA',
          name: 'QA Dept',
          code: 'QA',
          headName: 'Test',
          description: 'Blocked citizen create',
          status: 'Active',
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', 'users/admin/departments/DEPT-QA', tokAdmin, {
        fields: toFsFields({
          deptId: 'DEPT-QA',
          name: 'Highway Enforcement Unit',
          code: 'HWY-ENF',
          headName: 'Prince',
          description: 'Highway radar and interceptor team.',
          status: 'Active',
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal(
    (await fsRequest('GET', 'users/admin/departments/DEPT-QA', tokOff1)).status,
    200
  )

  // 13d. Promote OFF2 (`prince`) to staffRole='department_manager' via Admin; verify anti-escalation blocks `super_admin` on office docs
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/office/users/prince?updateMask.fieldPaths=staffRole&updateMask.fieldPaths=updatedAt',
        tokAdmin,
        { fields: toFsFields({ staffRole: 'super_admin', updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/office/users/prince?updateMask.fieldPaths=staffRole&updateMask.fieldPaths=employeeId&updateMask.fieldPaths=designation&updateMask.fieldPaths=department&updateMask.fieldPaths=updatedAt',
        tokAdmin,
        {
          fields: toFsFields({
            staffRole: 'department_manager',
            employeeId: 'STMS-EMP-2026-0002',
            designation: 'Department Manager',
            department: 'Highway Enforcement Unit',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )
  // Regular officer OFF1 (`atif`) cannot self-promote to `department_manager` (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/office/users/atif?updateMask.fieldPaths=staffRole&updateMask.fieldPaths=updatedAt',
        tokOff1,
        { fields: toFsFields({ staffRole: 'department_manager', updatedAt: TS }) }
      )
    ).status,
    403
  )

  // 13e. Staff Duties & Attendance RBAC (Dept Manager assigns duties & marks team attendance; Traffic Police Officer can only self-check-in)
  const dutyId = 'DUTY-QA-1'
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/staffDuties/${dutyId}`, tokOff1, {
        fields: toFsFields({
          dutyId,
          officerUid: OFF3,
          officerName: 'Rudraneel',
          employeeId: 'STMS-EMP-2026-0003',
          department: 'Traffic Enforcement',
          assignedZone: 'Zone A — MG Road & Central Corridor',
          junctionId: null,
          junctionName: 'Park Street Crossing',
          dutyType: 'Patrol',
          dutyDate: '2026-12-15',
          shift: 'Morning',
          status: 'Scheduled',
          notes: 'Unauthorized',
          assignedBy: OFF1,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/staffDuties/${dutyId}`, tokOff2, {
        fields: toFsFields({
          dutyId,
          officerUid: OFF1,
          officerName: 'Atif',
          employeeId: 'STMS-EMP-2026-0001',
          department: 'Traffic Enforcement',
          assignedZone: 'Zone A — MG Road & Central Corridor',
          junctionId: null,
          junctionName: 'Park Street Crossing',
          dutyType: 'Patrol',
          dutyDate: '2026-12-15',
          shift: 'Morning',
          status: 'Scheduled',
          notes: 'Morning peak patrol shift.',
          assignedBy: OFF2,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  // Officer OFF1 marks own attendance (`200`), blocked from marking OFF3 attendance (`403`)
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/attendance/ATT-${OFF1}-2026-12-15`, tokOff1, {
        fields: toFsFields({
          attendanceId: `ATT-${OFF1}-2026-12-15`,
          officerUid: OFF1,
          officerName: 'Atif',
          employeeId: 'STMS-EMP-2026-0001',
          department: 'Traffic Enforcement',
          assignedZone: 'Zone A — MG Road & Central Corridor',
          date: '2026-12-15',
          shift: 'Morning',
          status: 'On Duty',
          checkInTime: '08:30',
          notes: 'Checked in at Park Street',
          recordedBy: OFF1,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest('PATCH', `users/office/attendance/ATT-${OFF3}-2026-12-15`, tokOff1, {
        fields: toFsFields({
          attendanceId: `ATT-${OFF3}-2026-12-15`,
          officerUid: OFF3,
          officerName: 'Rudraneel',
          employeeId: 'STMS-EMP-2026-0003',
          department: 'Traffic Enforcement',
          assignedZone: 'Zone C — Airport Expressway',
          date: '2026-12-15',
          shift: 'Morning',
          status: 'Absent',
          checkInTime: '',
          notes: 'Spoof attempt',
          recordedBy: OFF1,
          createdAt: TS,
          updatedAt: TS,
        }),
      })
    ).status,
    403
  )

  // =========================================================================
  // 14. Emergency Management System (Step 2 — Database Architecture & Security)
  // =========================================================================

  const emgRpt1 = 'EMG-RPT-QA-1'
  const emgRpt2 = 'EMG-RPT-QA-2'
  const emgInc1 = 'EMG-INC-QA-1'
  const emgAud1 = 'EMG-AUD-QA-1'

  // 14a. Citizens independently submit unique emergency reports without overwriting each other
  assert.equal(
    (
      await fsRequest('PATCH', `emergencyReports/${emgRpt1}`, tokCit1, {
        fields: toFsFields({
          reportId: emgRpt1,
          incidentId: null,
          citizenId: CIT1,
          incidentType: 'Road Accident',
          description: 'Two vehicles collided near Park Street crossing, ambulance needed urgently.',
          imageReferences: ['evidence://park-street-photo-1.jpg'],
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street Crossing, Kolkata',
          submittedAt: TS,
          verificationStatus: 'PENDING',
          linkedAt: null,
          linkedBy: null,
        }),
      })
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest('PATCH', `emergencyReports/${emgRpt2}`, tokCit2, {
        fields: toFsFields({
          reportId: emgRpt2,
          incidentId: null,
          citizenId: CIT2,
          incidentType: 'Road Accident',
          description: 'Second witness report: traffic backed up after collision at Park Street.',
          imageReferences: ['evidence://park-street-photo-2.jpg'],
          latitude: 22.5531,
          longitude: 88.3528,
          address: 'Park Street Crossing, Kolkata',
          submittedAt: TS,
          verificationStatus: 'PENDING',
          linkedAt: null,
          linkedBy: null,
        }),
      })
    ).status,
    200
  )

  // Citizen spoofing citizenId or pre-linking incidentId is blocked (403)
  assert.equal(
    (
      await fsRequest('PATCH', 'emergencyReports/EMG-RPT-SPOOF-1', tokCit1, {
        fields: toFsFields({
          reportId: 'EMG-RPT-SPOOF-1',
          incidentId: null,
          citizenId: CIT2,
          incidentType: 'Road Accident',
          description: 'Spoofed citizenId emergency report attempt.',
          imageReferences: [],
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street Crossing',
          submittedAt: TS,
          verificationStatus: 'PENDING',
          linkedAt: null,
          linkedBy: null,
        }),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', 'emergencyReports/EMG-RPT-PRELINK', tokCit1, {
        fields: toFsFields({
          reportId: 'EMG-RPT-PRELINK',
          incidentId: emgInc1,
          citizenId: CIT1,
          incidentType: 'Road Accident',
          description: 'Citizen attempting to pre-link incidentId directly.',
          imageReferences: [],
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street Crossing',
          submittedAt: TS,
          verificationStatus: 'PENDING',
          linkedAt: null,
          linkedBy: null,
        }),
      })
    ).status,
    403
  )

  // 14b. Unauthorized citizen access & mutation blocks
  assert.equal((await fsRequest('GET', `emergencyReports/${emgRpt1}`, tokCit1)).status, 200)
  assert.equal((await fsRequest('GET', `emergencyReports/${emgRpt1}`, tokCit2)).status, 403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${emgRpt1}?updateMask.fieldPaths=verificationStatus`,
        tokCit1,
        { fields: toFsFields({ verificationStatus: 'VERIFIED' }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', 'emergencyIncidents/EMG-INC-ROGUE', tokCit1, {
        fields: toFsFields({
          incidentId: 'EMG-INC-ROGUE',
          incidentType: 'Road Accident',
          title: 'Unauthorized Citizen Incident',
          description: 'Citizens must never create Master Incidents directly.',
          priority: 'critical',
          status: 'REPORTED',
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street Crossing',
          createdAt: TS,
          updatedAt: TS,
          firstReportedAt: TS,
          totalReports: 0,
          linkedReportIds: [],
          evidenceReferences: [],
          assignedOfficers: [],
          assignedTeams: [],
          verifiedBy: null,
          resolutionDetails: '',
        }),
      })
    ).status,
    403
  )

  // 14c. Admin creates Master Incident and links multiple citizen reports without overwriting citizen data
  assert.equal(
    (
      await fsRequest('PATCH', `emergencyIncidents/${emgInc1}`, tokAdmin, {
        fields: toFsFields({
          incidentId: emgInc1,
          incidentType: 'Road Accident',
          title: 'Park Street Multi-Vehicle Collision',
          description: 'Master incident created from incoming emergency reports at Park Street.',
          priority: 'high',
          status: 'REPORTED',
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street Crossing, Kolkata',
          createdAt: TS,
          updatedAt: TS,
          firstReportedAt: TS,
          totalReports: 0,
          linkedReportIds: [],
          evidenceReferences: [],
          assignedOfficers: [],
          assignedTeams: [],
          verifiedBy: null,
          resolutionDetails: '',
        }),
      })
    ).status,
    200
  )

  // Citizens cannot read or mutate Master Incidents directly (403)
  assert.equal((await fsRequest('GET', `emergencyIncidents/${emgInc1}`, tokCit1)).status, 403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokCit1,
        { fields: toFsFields({ status: 'VERIFIED', updatedAt: TS }) }
      )
    ).status,
    403
  )

  // Link both CIT1 and CIT2 reports to EMG-INC-QA-1 atomically
  const linkReportsTx = await fsCommit(tokAdmin, [
    {
      update: {
        name: fullPath(`emergencyReports/${emgRpt1}`),
        fields: toFsFields({
          incidentId: emgInc1,
          verificationStatus: 'LINKED',
          linkedAt: TS,
          linkedBy: ADMIN,
        }),
      },
      updateMask: { fieldPaths: ['incidentId', 'verificationStatus', 'linkedAt', 'linkedBy'] },
    },
    {
      update: {
        name: fullPath(`emergencyReports/${emgRpt2}`),
        fields: toFsFields({
          incidentId: emgInc1,
          verificationStatus: 'LINKED',
          linkedAt: TS,
          linkedBy: ADMIN,
        }),
      },
      updateMask: { fieldPaths: ['incidentId', 'verificationStatus', 'linkedAt', 'linkedBy'] },
    },
    {
      update: {
        name: fullPath(`emergencyIncidents/${emgInc1}`),
        fields: toFsFields({
          totalReports: 2,
          linkedReportIds: [emgRpt1, emgRpt2],
          evidenceReferences: ['evidence://park-street-photo-1.jpg', 'evidence://park-street-photo-2.jpg'],
          updatedAt: TS,
        }),
      },
      updateMask: {
        fieldPaths: ['totalReports', 'linkedReportIds', 'evidenceReferences', 'updatedAt'],
      },
    },
  ])
  assert.equal(linkReportsTx.ok, true, `Linking citizen reports failed: ${linkReportsTx.body}`)

  // Even Admin cannot overwrite a citizen's original report description or citizenId (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${emgRpt1}?updateMask.fieldPaths=description`,
        tokAdmin,
        { fields: toFsFields({ description: 'Tampered citizen description attempt.' }) }
      )
    ).status,
    403
  )

  // 14d. Protected status transitions & officer assignment
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=verifiedBy&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ status: 'VERIFIED', verifiedBy: ADMIN, updatedAt: TS }) }
      )
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=assignedOfficers&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ status: 'ASSIGNED', assignedOfficers: [OFF1], updatedAt: TS }) }
      )
    ).status,
    200
  )
  // Invalid status jump ASSIGNED -> CLOSED blocked (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ status: 'CLOSED', updatedAt: TS }) }
      )
    ).status,
    403
  )

  // 14e. Officer scoping: Unassigned OFF3 denied; Assigned OFF1 allowed field status progression only
  assert.equal((await fsRequest('GET', `emergencyIncidents/${emgInc1}`, tokOff3)).status, 403)
  assert.equal((await fsRequest('GET', `emergencyReports/${emgRpt1}`, tokOff3)).status, 403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokOff3,
        { fields: toFsFields({ status: 'ACCEPTED', updatedAt: TS }) }
      )
    ).status,
    403
  )

  assert.equal((await fsRequest('GET', `emergencyIncidents/${emgInc1}`, tokOff1)).status, 200)
  assert.equal((await fsRequest('GET', `emergencyReports/${emgRpt1}`, tokOff1)).status, 200)

  for (const nextStatus of ['ACCEPTED', 'RESPONDING', 'ON_SCENE', 'RESOLVED']) {
    assert.equal(
      (
        await fsRequest(
          'PATCH',
          `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=resolutionDetails&updateMask.fieldPaths=updatedAt`,
          tokOff1,
          {
            fields: toFsFields({
              status: nextStatus,
              resolutionDetails: nextStatus === 'RESOLVED' ? 'Scene cleared and ambulance departed.' : '',
              updatedAt: TS,
            }),
          }
        )
      ).status,
      200
    )
  }

  // Assigned Officer OFF1 cannot close incident or alter assignedOfficers/verifiedBy (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ status: 'CLOSED', updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=assignedOfficers&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ assignedOfficers: [OFF1, OFF2], updatedAt: TS }) }
      )
    ).status,
    403
  )

  // Admin can close RESOLVED incident (200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${emgInc1}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        { fields: toFsFields({ status: 'CLOSED', updatedAt: TS }) }
      )
    ).status,
    200
  )

  // 14f. Emergency Audit Logs: append-only, role-matched actor, strictly immutable & non-deletable
  assert.equal(
    (
      await fsRequest('PATCH', `emergencyAuditLogs/${emgAud1}`, tokAdmin, {
        fields: toFsFields({
          logId: emgAud1,
          incidentId: emgInc1,
          action: 'INCIDENT_STATUS_UPDATED',
          performedBy: ADMIN,
          performedByRole: 'admin',
          previousValue: 'RESOLVED',
          newValue: 'CLOSED',
          timestamp: TS,
        }),
      })
    ).status,
    200
  )
  // Spoofing performedBy is blocked (403)
  assert.equal(
    (
      await fsRequest('PATCH', 'emergencyAuditLogs/EMG-AUD-SPOOF', tokCit1, {
        fields: toFsFields({
          logId: 'EMG-AUD-SPOOF',
          incidentId: emgInc1,
          action: 'INCIDENT_STATUS_UPDATED',
          performedBy: ADMIN,
          performedByRole: 'admin',
          previousValue: 'REPORTED',
          newValue: 'CLOSED',
          timestamp: TS,
        }),
      })
    ).status,
    403
  )
  // Assigned officer reads audit log (200); unassigned officer & citizen blocked (403)
  assert.equal((await fsRequest('GET', `emergencyAuditLogs/${emgAud1}`, tokOff1)).status, 200)
  assert.equal((await fsRequest('GET', `emergencyAuditLogs/${emgAud1}`, tokOff3)).status, 403)
  assert.equal((await fsRequest('GET', `emergencyAuditLogs/${emgAud1}`, tokCit1)).status, 403)

  // Audit log update & delete strictly blocked for ALL roles including Admin (403)
  for (const tok of [tokCit1, tokOff1, tokAdmin]) {
    assert.equal(
      (
        await fsRequest(
          'PATCH',
          `emergencyAuditLogs/${emgAud1}?updateMask.fieldPaths=newValue`,
          tok,
          { fields: toFsFields({ newValue: 'TAMPERED' }) }
        )
      ).status,
      403
    )
    assert.equal((await fsRequest('DELETE', `emergencyAuditLogs/${emgAud1}`, tok)).status, 403)
  }

  // =========================================================================
  // 15. Emergency Management System (Step 3 — Citizen Emergency SOS Atomic Flow)
  // =========================================================================

  const sosRptId = 'EMG-RPT-SOS-1'
  const sosIncId = 'EMG-INC-SOS-1'
  const sosAudId = 'EMG-AUD-SOS-1'

  // 15a. Unauthenticated Citizen SOS atomic batch is rejected (403)
  const unauthSosTx = await fsCommit(null, [
    {
      update: {
        name: fullPath(`emergencyIncidents/${sosIncId}`),
        fields: toFsFields({
          incidentId: sosIncId,
          incidentType: 'Fire Emergency',
          title: 'Fire Emergency — Salt Lake Sector V',
          description: 'Smoke and flames spotted near main traffic junction.',
          priority: 'critical',
          status: 'REPORTED',
          latitude: 22.5726,
          longitude: 88.4312,
          address: 'Salt Lake Sector V, Kolkata',
          createdAt: TS,
          updatedAt: TS,
          firstReportedAt: TS,
          totalReports: 1,
          linkedReportIds: [sosRptId],
          evidenceReferences: [],
          assignedOfficers: [],
          assignedTeams: [],
          verifiedBy: null,
          resolutionDetails: '',
        }),
      },
      currentDocument: { exists: false },
    },
    {
      update: {
        name: fullPath(`emergencyReports/${sosRptId}`),
        fields: toFsFields({
          reportId: sosRptId,
          incidentId: sosIncId,
          citizenId: CIT1,
          incidentType: 'Fire Emergency',
          description: 'Smoke and flames spotted near main traffic junction.',
          imageReferences: [],
          latitude: 22.5726,
          longitude: 88.4312,
          address: 'Salt Lake Sector V, Kolkata',
          submittedAt: TS,
          verificationStatus: 'LINKED',
          linkedAt: TS,
          linkedBy: null,
          priority: 'critical',
          incidentStatus: 'REPORTED',
          statusUpdatedAt: TS,
          responseSummary: '',
          locationAccuracyMeters: 15,
          locationSource: 'gps',
          incidentOccurredAt: '2026-12-15T10:30',
          reporterName: 'Saad',
          reporterEmail: 'saad@stms.demo',
          reporterPhone: '',
          idempotencyKey: 'SOS-UNAUTH-1',
          storageProvider: 'spark-local-metadata',
        }),
      },
      currentDocument: { exists: false },
    },
  ])
  assert.equal(unauthSosTx.status, 403)

  // 15b. Citizen impersonating another citizen in atomic SOS batch is rejected (403)
  const spoofSosTx = await fsCommit(tokCit1, [
    {
      update: {
        name: fullPath(`emergencyIncidents/EMG-INC-SOS-SPOOF`),
        fields: toFsFields({
          incidentId: 'EMG-INC-SOS-SPOOF',
          incidentType: 'Medical Emergency',
          title: 'Medical Emergency — Park Street',
          description: 'Spoofed identity attempt.',
          priority: 'critical',
          status: 'REPORTED',
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street, Kolkata',
          createdAt: TS,
          updatedAt: TS,
          firstReportedAt: TS,
          totalReports: 1,
          linkedReportIds: ['EMG-RPT-SOS-SPOOF'],
          evidenceReferences: [],
          assignedOfficers: [],
          assignedTeams: [],
          verifiedBy: null,
          resolutionDetails: '',
        }),
      },
      currentDocument: { exists: false },
    },
    {
      update: {
        name: fullPath(`emergencyReports/EMG-RPT-SOS-SPOOF`),
        fields: toFsFields({
          reportId: 'EMG-RPT-SOS-SPOOF',
          incidentId: 'EMG-INC-SOS-SPOOF',
          citizenId: CIT2,
          incidentType: 'Medical Emergency',
          description: 'Spoofed identity attempt.',
          imageReferences: [],
          latitude: 22.5529,
          longitude: 88.3526,
          address: 'Park Street, Kolkata',
          submittedAt: TS,
          verificationStatus: 'LINKED',
          linkedAt: TS,
          linkedBy: null,
          priority: 'critical',
          incidentStatus: 'REPORTED',
          statusUpdatedAt: TS,
          responseSummary: '',
        }),
      },
      currentDocument: { exists: false },
    },
  ])
  assert.equal(spoofSosTx.status, 403)

  // 15c. Valid Authenticated Citizen Atomic SOS Submission (Master Incident + Report + Audit Log) succeeds (200)
  const validSosTx = await fsCommit(tokCit1, [
    {
      update: {
        name: fullPath(`emergencyIncidents/${sosIncId}`),
        fields: toFsFields({
          incidentId: sosIncId,
          incidentType: 'Fire Emergency',
          title: 'Fire Emergency — Salt Lake Sector V',
          description: 'Smoke and flames spotted near main traffic junction.',
          priority: 'critical',
          status: 'REPORTED',
          latitude: 22.5726,
          longitude: 88.4312,
          address: 'Salt Lake Sector V, Kolkata',
          createdAt: TS,
          updatedAt: TS,
          firstReportedAt: TS,
          totalReports: 1,
          linkedReportIds: [sosRptId],
          evidenceReferences: [],
          assignedOfficers: [],
          assignedTeams: [],
          verifiedBy: null,
          resolutionDetails: '',
        }),
      },
      currentDocument: { exists: false },
    },
    {
      update: {
        name: fullPath(`emergencyReports/${sosRptId}`),
        fields: toFsFields({
          reportId: sosRptId,
          incidentId: sosIncId,
          citizenId: CIT1,
          incidentType: 'Fire Emergency',
          description: 'Smoke and flames spotted near main traffic junction.',
          imageReferences: [],
          latitude: 22.5726,
          longitude: 88.4312,
          address: 'Salt Lake Sector V, Kolkata',
          submittedAt: TS,
          verificationStatus: 'LINKED',
          linkedAt: TS,
          linkedBy: null,
          priority: 'critical',
          incidentStatus: 'REPORTED',
          statusUpdatedAt: TS,
          responseSummary: '',
          locationAccuracyMeters: 15,
          locationSource: 'gps',
          incidentOccurredAt: '2026-12-15T10:30',
          reporterName: 'Saad',
          reporterEmail: 'saad@stms.demo',
          reporterPhone: '',
          idempotencyKey: 'SOS-VALID-1',
          storageProvider: 'spark-local-metadata',
        }),
      },
      currentDocument: { exists: false },
    },
    {
      update: {
        name: fullPath(`emergencyAuditLogs/${sosAudId}`),
        fields: toFsFields({
          logId: sosAudId,
          incidentId: sosIncId,
          action: 'CITIZEN_REPORT_SUBMITTED',
          performedBy: CIT1,
          performedByRole: 'citizen',
          previousValue: '',
          newValue: `reportId=${sosRptId}; incidentId=${sosIncId}; type=Fire Emergency; priority=critical`,
          timestamp: TS,
        }),
      },
      currentDocument: { exists: false },
    },
  ])
  assert.equal(validSosTx.ok, true, `Valid Citizen SOS atomic commit failed: ${validSosTx.body}`)

  // 15d. Citizen privacy & read-only enforcement on Step 3 SOS records
  // CIT1 can read own SOS report (200); CIT2 cannot (403); CIT1 cannot read Master Incident directly (403)
  assert.equal((await fsRequest('GET', `emergencyReports/${sosRptId}`, tokCit1)).status, 200)
  assert.equal((await fsRequest('GET', `emergencyReports/${sosRptId}`, tokCit2)).status, 403)
  assert.equal((await fsRequest('GET', `emergencyIncidents/${sosIncId}`, tokCit1)).status, 403)

  // CIT1 cannot modify incidentStatus, verificationStatus, or responseSummary on own report (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${sosRptId}?updateMask.fieldPaths=incidentStatus&updateMask.fieldPaths=responseSummary`,
        tokCit1,
        { fields: toFsFields({ incidentStatus: 'VERIFIED', responseSummary: 'Self verified' }) }
      )
    ).status,
    403
  )

  // Admin can propagate authorized status update and responseSummary to citizen's linked report (200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${sosRptId}?updateMask.fieldPaths=verificationStatus&updateMask.fieldPaths=incidentStatus&updateMask.fieldPaths=statusUpdatedAt&updateMask.fieldPaths=responseSummary`,
        tokAdmin,
        {
          fields: toFsFields({
            verificationStatus: 'VERIFIED',
            incidentStatus: 'VERIFIED',
            statusUpdatedAt: TS,
            responseSummary: 'Verified by Traffic Command; awaiting responder assignment.',
          }),
        }
      )
    ).status,
    200
  )

  // =========================================================================
  // 16. Emergency Management System (Step 4 — Duplicate Review, Merge & Relink)
  // =========================================================================

  // 16a. Admin can update Step 4 duplicate review metadata on emergencyReports
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${sosRptId}?updateMask.fieldPaths=duplicateMatchStatus&updateMask.fieldPaths=duplicateConfidence&updateMask.fieldPaths=duplicateScore&updateMask.fieldPaths=reviewedBy&updateMask.fieldPaths=reviewedAt&updateMask.fieldPaths=reviewDecision&updateMask.fieldPaths=reviewNotes`,
        tokAdmin,
        {
          fields: toFsFields({
            duplicateMatchStatus: 'SEPARATE_INCIDENT',
            duplicateConfidence: 'MEDIUM',
            duplicateScore: 0.64,
            reviewedBy: ADMIN,
            reviewedAt: TS,
            reviewDecision: 'KEEP_SEPARATE',
            reviewNotes: 'Confirmed distinct incident from nearby collision.',
          }),
        }
      )
    ).status,
    200
  )

  // 16b. Citizen & Officer are strictly blocked (403) from modifying duplicateMatchStatus or merging incidents
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${sosRptId}?updateMask.fieldPaths=duplicateMatchStatus`,
        tokCit1,
        { fields: toFsFields({ duplicateMatchStatus: 'CONFIRMED_MATCH' }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyReports/${sosRptId}?updateMask.fieldPaths=duplicateMatchStatus`,
        tokOff1,
        { fields: toFsFields({ duplicateMatchStatus: 'CONFIRMED_MATCH' }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${sosIncId}?updateMask.fieldPaths=mergedInto&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        { fields: toFsFields({ mergedInto: emgInc1, updatedAt: TS }) }
      )
    ).status,
    403
  )

  // 16c. Admin can record manual merge metadata (mergedInto, mergedBy, mergedAt, mergeReason) on Master Incident
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyIncidents/${sosIncId}?updateMask.fieldPaths=mergedInto&updateMask.fieldPaths=mergedBy&updateMask.fieldPaths=mergedAt&updateMask.fieldPaths=mergeReason&updateMask.fieldPaths=updatedAt`,
        tokAdmin,
        {
          fields: toFsFields({
            mergedInto: emgInc1,
            mergedBy: ADMIN,
            mergedAt: TS,
            mergeReason: 'Confirmed duplicate during Step 4 integration test.',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )

  // =========================================================================
  // 17. Emergency Management System (Step 5 — Officer Availability & Dispatch)
  // =========================================================================

  // 17a. Officer OFF1 updates own availabilityStatus & availabilityUpdatedAt (200)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/office/users/atif?updateMask.fieldPaths=availabilityStatus&updateMask.fieldPaths=availabilityUpdatedAt&updateMask.fieldPaths=availabilityNote&updateMask.fieldPaths=updatedAt',
        tokOff1,
        {
          fields: toFsFields({
            availabilityStatus: 'AVAILABLE',
            availabilityUpdatedAt: TS,
            availabilityNote: 'Ready at Zone A',
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )

  // 17b. Officer OFF1 blocked from modifying employeeId, staffRole, or maxEmergencyWorkload (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/office/users/atif?updateMask.fieldPaths=employeeId&updateMask.fieldPaths=updatedAt',
        tokOff1,
        { fields: toFsFields({ employeeId: 'SPOOF-999', updatedAt: TS }) }
      )
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        'users/office/users/atif?updateMask.fieldPaths=maxEmergencyWorkload&updateMask.fieldPaths=updatedAt',
        tokOff1,
        { fields: toFsFields({ maxEmergencyWorkload: 9, updatedAt: TS }) }
      )
    ).status,
    403
  )

  // 17c. Admin & Department Manager (OFF2) create emergencyAssignments (200); Citizen & regular Officer blocked (403)
  const asnId1 = 'EMG-ASN-QA-1'
  const asnId2 = 'EMG-ASN-QA-2'
  const makeAsnFields = (assignmentId, officerId, assignedBy) =>
    toFsFields({
      assignmentId,
      incidentId: emgInc1,
      officerId,
      officerName: 'Atif',
      officerEmployeeId: 'STMS-EMP-2026-0001',
      officerDesignation: 'Traffic Police Officer',
      officerDepartment: 'Traffic Enforcement',
      officerZone: 'Zone A',
      assignedRole: 'Lead Traffic Officer',
      isLeadRole: true,
      assignedBy,
      assignedByName: 'Commander',
      status: 'OFFERED',
      offeredAt: TS,
      respondedAt: null,
      acceptedAt: null,
      rejectedAt: null,
      rejectionReason: '',
      overrideWorkloadLimit: false,
      overrideReason: '',
      idempotencyKey: `KEY-${assignmentId}`,
      history: [],
      incidentType: 'Road Accident',
      incidentPriority: 'high',
      incidentTitle: 'Park Street Multi-Vehicle Collision',
      incidentAddress: 'Park Street Crossing, Kolkata',
      incidentDescription: 'Multi-vehicle collision reported.',
      incidentTotalReports: 2,
      createdAt: TS,
      updatedAt: TS,
    })

  // Citizen & regular Officer blocked from creating assignments (403)
  assert.equal(
    (
      await fsRequest('PATCH', 'emergencyAssignments/EMG-ASN-CIT', tokCit1, {
        fields: makeAsnFields('EMG-ASN-CIT', OFF1, CIT1),
      })
    ).status,
    403
  )
  assert.equal(
    (
      await fsRequest('PATCH', 'emergencyAssignments/EMG-ASN-OFF', tokOff1, {
        fields: makeAsnFields('EMG-ASN-OFF', OFF3, OFF1),
      })
    ).status,
    403
  )
  // Admin creates EMG-ASN-QA-1 (200) and Department Manager OFF2 creates EMG-ASN-QA-2 (200)
  assert.equal(
    (
      await fsRequest('PATCH', `emergencyAssignments/${asnId1}`, tokAdmin, {
        fields: makeAsnFields(asnId1, OFF1, ADMIN),
      })
    ).status,
    200
  )
  assert.equal(
    (
      await fsRequest('PATCH', `emergencyAssignments/${asnId2}`, tokOff2, {
        fields: makeAsnFields(asnId2, OFF3, OFF2),
      })
    ).status,
    200
  )

  // 17d. Read scoping: Citizen blocked (403), unrelated OFF3 blocked (403), assigned OFF1 allowed (200)
  assert.equal((await fsRequest('GET', `emergencyAssignments/${asnId1}`, tokCit1)).status, 403)
  assert.equal((await fsRequest('GET', `emergencyAssignments/${asnId1}`, tokOff3)).status, 403)
  assert.equal((await fsRequest('GET', `emergencyAssignments/${asnId1}`, tokOff1)).status, 200)

  // 17e. OFF1 accepts own OFFERED assignment (200); DELETE blocked for ALL roles including Admin (403)
  assert.equal(
    (
      await fsRequest(
        'PATCH',
        `emergencyAssignments/${asnId1}?updateMask.fieldPaths=status&updateMask.fieldPaths=acceptedAt&updateMask.fieldPaths=respondedAt&updateMask.fieldPaths=updatedAt`,
        tokOff1,
        {
          fields: toFsFields({
            status: 'ACCEPTED',
            acceptedAt: TS,
            respondedAt: TS,
            updatedAt: TS,
          }),
        }
      )
    ).status,
    200
  )
  for (const tok of [tokCit1, tokOff1, tokOff2, tokAdmin]) {
    assert.equal((await fsRequest('DELETE', `emergencyAssignments/${asnId1}`, tok)).status, 403)
  }

  // Step 7: Officer Operational Location privacy & Incident closure restrictions
  {
    assert.equal(
      (
        await fsRequest('POST', `officerOperationalLocations?documentId=${OFF1}`, tokOff1, {
          fields: toFsFields({
            officerId: OFF1,
            sharingEnabled: true,
            activeIncidentId: incCoiId,
            activeAssignmentId: asnId1,
            lat: 22.5726,
            lng: 88.3639,
            accuracyMeters: 15,
            shareApproximateWithCitizen: false,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    // Admin & Office can read, Citizen is blocked (403), other officer cannot write (403)
    assert.equal((await fsRequest('GET', `officerOperationalLocations/${OFF1}`, tokAdmin)).status, 200)
    assert.equal((await fsRequest('GET', `officerOperationalLocations/${OFF1}`, tokCit1)).status, 403)
    assert.equal(
      (
        await fsRequest('POST', `officerOperationalLocations?documentId=${OFF1}`, tokOff2, {
          fields: toFsFields({
            officerId: OFF1,
            sharingEnabled: true,
            lat: 22.5726,
            lng: 88.3639,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )
    // Citizen cannot resolve or close an emergency incident
    assert.equal(
      (
        await fsRequest(
          'PATCH',
          `emergencyIncidents/${incCoiId}?updateMask.fieldPaths=status`,
          tokCit1,
          { fields: toFsFields({ status: 'RESOLVED' }) }
        )
      ).status,
      403
    )
    // Regular officer cannot close an incident
    assert.equal(
      (
        await fsRequest(
          'PATCH',
          `emergencyIncidents/${incCoiId}?updateMask.fieldPaths=status`,
          tokOff1,
          { fields: toFsFields({ status: 'CLOSED' }) }
        )
      ).status,
      403
    )
  }

  // v4: Stolen Vehicle RBAC (Officer/Admin allowed, Citizen denied) & Public Road Closures
  {
    const stvId = 'STV-QA-1'
    assert.equal(
      (
        await fsRequest('POST', `stolenVehicles?documentId=${stvId}`, tokOff1, {
          fields: toFsFields({
            vehicleId: stvId,
            registrationNumber: 'WB06AB1234',
            normalizedRegistrationNumber: 'WB06AB1234',
            status: 'ACTIVE',
            reportedByUid: OFF1,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal((await fsRequest('GET', `stolenVehicles/${stvId}`, tokOff1)).status, 200)
    assert.equal((await fsRequest('GET', `stolenVehicles/${stvId}`, tokCit1)).status, 403)

    const rclId = 'RCL-QA-1'
    assert.equal(
      (
        await fsRequest('POST', `roadClosures?documentId=${rclId}`, tokOff1, {
          fields: toFsFields({
            closureId: rclId,
            title: 'Bridge Maintenance',
            affectedRoad: 'Howrah Bridge Approach',
            reason: 'Routine structural inspection',
            alternativeRoute: 'Vidyasagar Setu',
            status: 'ACTIVE',
            startAt: TS,
            expectedEndAt: TS,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    // Public / Citizen can read roadClosures, but Citizen cannot create
    assert.equal((await fsRequest('GET', `roadClosures/${rclId}`, tokCit1)).status, 200)
    assert.equal(
      (
        await fsRequest('POST', 'roadClosures?documentId=RCL-CIT-BLOCK', tokCit1, {
          fields: toFsFields({
            closureId: 'RCL-CIT-BLOCK',
            title: 'Unauthorized',
            affectedRoad: 'Test Road',
            reason: 'Unauthorized test',
            alternativeRoute: 'None',
            status: 'ACTIVE',
            startAt: TS,
            expectedEndAt: TS,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )
  }

  // Citizen Mobility Expansion: Wallet privacy & City Resource Admin-only RBAC
  {
    const walId = 'WAL-QA-1'
    assert.equal(
      (
        await fsRequest('POST', `vehicleWalletDocs?documentId=${walId}`, tokCit1, {
          fields: toFsFields({
            id: walId,
            ownerId: CIT1,
            registrationNumber: 'WB06AB1234',
            docType: 'RC',
            documentRefNumber: 'RC-2026-001',
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal((await fsRequest('GET', `vehicleWalletDocs/${walId}`, tokCit1)).status, 200)
    // Other citizen cannot read owner's private wallet doc
    assert.equal((await fsRequest('GET', `vehicleWalletDocs/${walId}`, tokCit2)).status, 403)

    // City Traffic Resources: Admin write allowed (200), Citizen write blocked (403)
    assert.equal(
      (
        await fsRequest('POST', 'cityTrafficResources?documentId=RES-QA-1', tokAdmin, {
          fields: toFsFields({
            id: 'RES-QA-1',
            name: 'Park Street ANPR Cam',
            assetType: 'Traffic Camera',
            location: 'Park Street',
            status: 'Operational',
            allocatedBudgetInr: 25000,
            maintenanceExpenseInr: 2000,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal(
      (
        await fsRequest('POST', 'cityTrafficResources?documentId=RES-CIT-BLOCK', tokCit1, {
          fields: toFsFields({
            id: 'RES-CIT-BLOCK',
            name: 'Unauthorized',
            assetType: 'Traffic Camera',
            location: 'Test',
            status: 'Operational',
            allocatedBudgetInr: 100,
            maintenanceExpenseInr: 0,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )
  }

  // v5: School Zones, Fine Rules & Camera Installations RBAC
  {
    assert.equal(
      (
        await fsRequest('POST', 'schoolZones?documentId=SCH-QA-1', tokOff1, {
          fields: toFsFields({
            id: 'SCH-QA-1',
            schoolName: 'Model High School',
            location: 'College Street',
            speedLimitKmph: 25,
            operatingHours: '07:00 - 16:00',
            status: 'Active',
            createdByUid: OFF1,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal((await fsRequest('GET', 'schoolZones/SCH-QA-1', tokCit1)).status, 200)
    assert.equal(
      (
        await fsRequest('POST', 'schoolZones?documentId=SCH-CIT-BLOCK', tokCit1, {
          fields: toFsFields({
            id: 'SCH-CIT-BLOCK',
            schoolName: 'Fake School',
            location: 'Fake Rd',
            speedLimitKmph: 25,
            status: 'Active',
            createdByUid: CIT1,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )

    // Camera Installations: Admin write allowed (200), Citizen read blocked (403)
    assert.equal(
      (
        await fsRequest('POST', 'cameraInstallations?documentId=CAM-QA-1', tokAdmin, {
          fields: toFsFields({
            id: 'CAM-QA-1',
            name: 'Sector V ANPR-1',
            cameraType: 'ANPR',
            location: 'Sector V',
            status: 'Operational',
            createdByUid: 'uid-admin-qa',
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal((await fsRequest('GET', 'cameraInstallations/CAM-QA-1', tokCit1)).status, 403)
  }

  // 21. Post-Fix Audit: Public Advisory Collection Query & Senior Officer Assignment Isolation
  {
    const pubLiveId = 'PUB-AUDIT-LIVE'
    const pubDraftId = 'PUB-AUDIT-DRAFT'
    const pubLegacyInactiveId = 'PUB-AUDIT-LEGACY-INACTIVE'
    assert.equal(
      (
        await fsRequest('PATCH', `publicNotices/${pubLiveId}`, tokAdmin, {
          fields: toFsFields({
            noticeId: pubLiveId,
            sourceIncidentId: 'INC-AUDIT-1',
            category: 'Broken Traffic Signal',
            severity: 'High',
            location: 'Salt Lake Sec V',
            advisoryStatus: 'PUBLISHED',
            summary: 'Published signal advisory.',
            active: true,
            publishedAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal(
      (
        await fsRequest('PATCH', `publicNotices/${pubDraftId}`, tokAdmin, {
          fields: toFsFields({
            noticeId: pubDraftId,
            sourceIncidentId: 'INC-AUDIT-2',
            category: 'Road Damage',
            severity: 'Medium',
            location: 'Internal Draft Zone',
            advisoryStatus: 'UNDER_REVIEW',
            summary: 'Internal review draft.',
            active: false,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal(
      (
        await fsRequest('PATCH', `publicNotices/${pubLegacyInactiveId}`, tokAdmin, {
          fields: toFsFields({
            noticeId: pubLegacyInactiveId,
            sourceIncidentId: 'INC-AUDIT-3',
            category: 'Traffic Congestion',
            severity: 'Low',
            location: 'Legacy Inactive',
            advisoryStatus: 'Active',
            summary: 'Legacy inactive notice.',
            active: false,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )

    // Unauthenticated unfiltered collection query on publicNotices MUST be denied (403)
    const unauthUnfiltered = await fsRunQuery('', null, {
      from: [{ collectionId: 'publicNotices' }],
      limit: 50,
    })
    assert.equal(unauthUnfiltered.status, 403)

    // Unauthenticated filtered collection query matching published & active MUST succeed (200)
    const unauthPublished = await fsRunQuery('', null, {
      from: [{ collectionId: 'publicNotices' }],
      where: {
        compositeFilter: {
          op: 'AND',
          filters: [
            {
              fieldFilter: {
                field: { fieldPath: 'advisoryStatus' },
                op: 'IN',
                value: {
                  arrayValue: {
                    values: [{ stringValue: 'PUBLISHED' }, { stringValue: 'Active' }],
                  },
                },
              },
            },
            {
              fieldFilter: {
                field: { fieldPath: 'active' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
          ],
        },
      },
      limit: 50,
    })
    assert.equal(unauthPublished.status, 200)
    const returnedIds = (Array.isArray(unauthPublished.body) ? unauthPublished.body : [])
      .map((row) => row?.document?.name?.split('/')?.pop())
      .filter(Boolean)
    assert.equal(returnedIds.includes(pubLiveId), true)
    assert.equal(returnedIds.includes(pubDraftId), false)
    assert.equal(returnedIds.includes(pubLegacyInactiveId), false)

    // Senior Officer (OFF3) cannot read another officer's (OFF1) emergencyAssignment (403)
    assert.equal((await fsRequest('GET', `emergencyAssignments/EMG-ASN-101`, tokOff3)).status, 403)
  }

  // 22. Regression Audit: Emergency Audit Log metadata, V4 schemas, and Public Notice lifecycle
  {
    // #1: Emergency Audit Logs with allowed metadata keys succeed (200); arbitrary metadata rejected (403)
    const logProgId = 'ALOG-META-PROG'
    assert.equal(
      (
        await fsRequest('PATCH', `emergencyAuditLogs/${logProgId}`, tokOff1, {
          fields: toFsFields({
            logId: logProgId,
            incidentId: 'EMG-INC-101',
            action: 'OFFICER_RESPONDING',
            performedBy: OFF1,
            performedByRole: 'office',
            previousValue: 'ACCEPTED',
            newValue: 'RESPONDING',
            metadata: { assignmentId: 'EMG-ASN-101', stage: 'RESPONDING', note: 'En route' },
            timestamp: TS,
          }),
        })
      ).status,
      200
    )

    const logResId = 'ALOG-META-RES'
    assert.equal(
      (
        await fsRequest('PATCH', `emergencyAuditLogs/${logResId}`, tokOff1, {
          fields: toFsFields({
            logId: logResId,
            incidentId: 'EMG-INC-101',
            action: 'RESOLUTION_SUBMITTED',
            performedBy: OFF1,
            performedByRole: 'office',
            previousValue: 'ON_SCENE',
            newValue: 'RESOLVED',
            metadata: { assignmentId: 'EMG-ASN-101', resolutionCategory: 'Cleared' },
            timestamp: TS,
          }),
        })
      ).status,
      200
    )

    const logRevId = 'ALOG-META-REV'
    assert.equal(
      (
        await fsRequest('PATCH', `emergencyAuditLogs/${logRevId}`, tokAdmin, {
          fields: toFsFields({
            logId: logRevId,
            incidentId: 'EMG-INC-101',
            action: 'RESOLUTION_APPROVED',
            performedBy: ADMIN,
            performedByRole: 'admin',
            previousValue: 'RESOLVED',
            newValue: 'CLOSED',
            metadata: { reviewNotes: 'Verified clearance.' },
            timestamp: TS,
          }),
        })
      ).status,
      200
    )

    // Disallowed metadata key must be rejected (403)
    assert.equal(
      (
        await fsRequest('PATCH', `emergencyAuditLogs/ALOG-META-BAD`, tokOff1, {
          fields: toFsFields({
            logId: 'ALOG-META-BAD',
            incidentId: 'EMG-INC-101',
            action: 'OFFICER_RESPONDING',
            performedBy: OFF1,
            performedByRole: 'office',
            previousValue: 'ACCEPTED',
            newValue: 'RESPONDING',
            metadata: { arbitraryInjectedKey: 'evil' },
            timestamp: TS,
          }),
        })
      ).status,
      403
    )

    // Citizen cannot create audit log (403) and nobody can update/delete audit logs (403)
    assert.equal(
      (
        await fsRequest('PATCH', `emergencyAuditLogs/ALOG-CIT-BAD`, tokCit1, {
          fields: toFsFields({
            logId: 'ALOG-CIT-BAD',
            incidentId: 'EMG-INC-101',
            action: 'TAMPER',
            performedBy: CIT1,
            performedByRole: 'citizen',
            previousValue: '',
            newValue: 'X',
            timestamp: TS,
          }),
        })
      ).status,
      403
    )
    assert.equal((await fsRequest('DELETE', `emergencyAuditLogs/${logProgId}`, tokAdmin)).status, 403)

    // #3: Public Notice lifecycle (DRAFT -> UNDER_REVIEW -> APPROVED -> PUBLISHED -> ARCHIVED)
    const pubCycleId = 'PUB-LIFECYCLE-1'
    for (const stage of ['DRAFT', 'UNDER_REVIEW', 'APPROVED']) {
      assert.equal(
        (
          await fsRequest('PATCH', `publicNotices/${pubCycleId}`, tokAdmin, {
            fields: toFsFields({
              noticeId: pubCycleId,
              sourceIncidentId: 'INC-LC-1',
              category: 'Road Blockage',
              severity: 'Medium',
              location: 'EM Bypass',
              advisoryStatus: stage,
              summary: `Notice in ${stage}.`,
              active: false,
              updatedAt: TS,
            }),
          })
        ).status,
        200
      )
      assert.equal((await fsRequest('GET', `publicNotices/${pubCycleId}`, null)).status, 403)
    }

    // publishedAt: null must be rejected (403)
    assert.equal(
      (
        await fsRequest('PATCH', `publicNotices/PUB-NULL-DATE`, tokAdmin, {
          fields: toFsFields({
            noticeId: 'PUB-NULL-DATE',
            sourceIncidentId: 'INC-LC-2',
            category: 'Road Blockage',
            severity: 'Medium',
            location: 'EM Bypass',
            advisoryStatus: 'DRAFT',
            summary: 'Invalid null publishedAt.',
            active: false,
            publishedAt: null,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )

    // PUBLISHED with timestamp -> public read allowed (200), then ARCHIVED -> public read denied (403)
    assert.equal(
      (
        await fsRequest('PATCH', `publicNotices/${pubCycleId}`, tokAdmin, {
          fields: toFsFields({
            noticeId: pubCycleId,
            sourceIncidentId: 'INC-LC-1',
            category: 'Road Blockage',
            severity: 'Medium',
            location: 'EM Bypass',
            advisoryStatus: 'PUBLISHED',
            summary: 'Notice published.',
            active: true,
            publishedAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal((await fsRequest('GET', `publicNotices/${pubCycleId}`, null)).status, 200)
    assert.equal(
      (
        await fsRequest('PATCH', `publicNotices/${pubCycleId}`, tokAdmin, {
          fields: toFsFields({
            noticeId: pubCycleId,
            sourceIncidentId: 'INC-LC-1',
            category: 'Road Blockage',
            severity: 'Medium',
            location: 'EM Bypass',
            advisoryStatus: 'ARCHIVED',
            summary: 'Notice archived.',
            active: false,
            publishedAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal((await fsRequest('GET', `publicNotices/${pubCycleId}`, null)).status, 403)

    // #4: V4 Stolen Vehicles, Alerts & Road Closures exact schemas
    const stvId = 'STV-REG-1'
    assert.equal(
      (
        await fsRequest('PATCH', `stolenVehicles/${stvId}`, tokOff1, {
          fields: toFsFields({
            vehicleId: stvId,
            registrationNumber: 'WB02AB1234',
            normalizedRegistrationNumber: 'WB02AB1234',
            vehicleType: 'Car',
            firNumber: 'FIR-2026-99',
            notes: 'Reported stolen.',
            status: 'ACTIVE',
            reportedByUid: OFF1,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal(
      (
        await fsRequest('PATCH', `stolenVehicles/STV-CIT-BAD`, tokCit1, {
          fields: toFsFields({
            vehicleId: 'STV-CIT-BAD',
            registrationNumber: 'WB02AB9999',
            normalizedRegistrationNumber: 'WB02AB9999',
            status: 'ACTIVE',
            reportedByUid: CIT1,
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )

    const rclId = 'RCL-REG-1'
    assert.equal(
      (
        await fsRequest('PATCH', `roadClosures/${rclId}`, tokOff1, {
          fields: toFsFields({
            closureId: rclId,
            title: 'Flyover Maintenance',
            affectedRoad: 'Maa Flyover Westbound',
            reason: 'Structural girder inspection',
            alternativeRoute: 'Use Park Circus connector',
            status: 'ACTIVE',
            startAt: '2026-12-16T00:00:00.000Z',
            expectedEndAt: '2026-12-16T04:00:00.000Z',
            latitude: 22.541,
            longitude: 88.395,
            severity: 'Medium',
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      200
    )
    assert.equal(
      (
        await fsRequest('PATCH', `roadClosures/RCL-CIT-BAD`, tokCit1, {
          fields: toFsFields({
            closureId: 'RCL-CIT-BAD',
            title: 'Unauthorized Closure',
            affectedRoad: 'Main Rd',
            reason: 'Test',
            alternativeRoute: 'Side Rd',
            status: 'ACTIVE',
            startAt: '2026-12-16T00:00:00.000Z',
            expectedEndAt: '2026-12-16T04:00:00.000Z',
            createdAt: TS,
            updatedAt: TS,
          }),
        })
      ).status,
      403
    )

    // #5: Privacy-safe officerEmergencyBroadcasts/{alertId}
    const oebId = 'OEB-QA-1'
    const oebBase = {
      alertId: oebId,
      incidentId: 'INC-QA-1',
      category: 'Accident & Medical Emergency',
      priority: 'Critical',
      locationLabel: 'Park Circus 7-Point Crossing',
      latitude: 22.543,
      longitude: 88.366,
      createdByUid: CIT1,
      status: 'ACTIVE',
      acknowledgedBy: null,
      acknowledgedAt: null,
      createdAt: TS,
      updatedAt: TS,
    }

    // Citizen can create own ACTIVE broadcast
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/${oebId}`, tokCit1, {
          fields: toFsFields(oebBase),
        })
      ).status,
      200
    )

    // Citizen cannot spoof createdByUid
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/OEB-SPOOF`, tokCit1, {
          fields: toFsFields({ ...oebBase, alertId: 'OEB-SPOOF', createdByUid: CIT2 }),
        })
      ).status,
      403
    )

    // Citizen cannot create already ACKNOWLEDGED broadcast
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/OEB-PREACK`, tokCit1, {
          fields: toFsFields({
            ...oebBase,
            alertId: 'OEB-PREACK',
            status: 'ACKNOWLEDGED',
            acknowledgedBy: OFF1,
            acknowledgedAt: TS,
          }),
        })
      ).status,
      403
    )

    // Schema rejects extra PII fields & invalid priority
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/OEB-PII`, tokCit1, {
          fields: toFsFields({
            ...oebBase,
            alertId: 'OEB-PII',
            reporterPhone: '+919999999999',
          }),
        })
      ).status,
      403
    )
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/OEB-PRIO`, tokCit1, {
          fields: toFsFields({
            ...oebBase,
            alertId: 'OEB-PRIO',
            priority: 'Low',
          }),
        })
      ).status,
      403
    )

    // Read scoping: unauthenticated & other citizen denied; creator, office, admin allowed
    assert.equal((await fsRequest('GET', `officerEmergencyBroadcasts/${oebId}`, null)).status, 403)
    assert.equal((await fsRequest('GET', `officerEmergencyBroadcasts/${oebId}`, tokCit2)).status, 403)
    assert.equal((await fsRequest('GET', `officerEmergencyBroadcasts/${oebId}`, tokCit1)).status, 200)
    assert.equal((await fsRequest('GET', `officerEmergencyBroadcasts/${oebId}`, tokOff1)).status, 200)
    assert.equal((await fsRequest('GET', `officerEmergencyBroadcasts/${oebId}`, tokAdmin)).status, 200)

    // Update: citizen cannot acknowledge
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/${oebId}`, tokCit1, {
          fields: toFsFields({
            ...oebBase,
            status: 'ACKNOWLEDGED',
            acknowledgedBy: CIT1,
            acknowledgedAt: TS,
          }),
        })
      ).status,
      403
    )

    // Update: office cannot spoof acknowledgedBy or mutate immutable fields
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/${oebId}`, tokOff1, {
          fields: toFsFields({
            ...oebBase,
            status: 'ACKNOWLEDGED',
            acknowledgedBy: OFF2,
            acknowledgedAt: TS,
          }),
        })
      ).status,
      403
    )
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/${oebId}`, tokOff1, {
          fields: toFsFields({
            ...oebBase,
            locationLabel: 'Tampered Location',
            status: 'ACKNOWLEDGED',
            acknowledgedBy: OFF1,
            acknowledgedAt: TS,
          }),
        })
      ).status,
      403
    )

    // Update: office can acknowledge ACTIVE -> ACKNOWLEDGED
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/${oebId}`, tokOff1, {
          fields: toFsFields({
            ...oebBase,
            status: 'ACKNOWLEDGED',
            acknowledgedBy: OFF1,
            acknowledgedAt: TS,
          }),
        })
      ).status,
      200
    )

    // Update: cannot re-acknowledge an already ACKNOWLEDGED broadcast
    assert.equal(
      (
        await fsRequest('PATCH', `officerEmergencyBroadcasts/${oebId}`, tokOff2, {
          fields: toFsFields({
            ...oebBase,
            status: 'ACKNOWLEDGED',
            acknowledgedBy: OFF2,
            acknowledgedAt: TS,
          }),
        })
      ).status,
      403
    )

    // Delete: denied for all roles
    assert.equal((await fsRequest('DELETE', `officerEmergencyBroadcasts/${oebId}`, tokCit1)).status, 403)
    assert.equal((await fsRequest('DELETE', `officerEmergencyBroadcasts/${oebId}`, tokOff1)).status, 403)
    assert.equal((await fsRequest('DELETE', `officerEmergencyBroadcasts/${oebId}`, tokAdmin)).status, 403)
  }

  console.log('ALL PHASE 12 + STAGE 2-5 + ADMIN RBAC + EMERGENCY + V4 + MOBILITY + V5 FIRESTORE INTEGRATION TESTS PASSED!')
}

runFullWorkflowIntegrationSuite().catch((err) => {
  console.error('INTEGRATION SUITE FAILED:', err)
  process.exit(1)
})
