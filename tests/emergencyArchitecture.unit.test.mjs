import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  canTransitionEmergencyStatus,
  EMERGENCY_COLLECTIONS,
  EMERGENCY_STATUS,
  EMERGENCY_STATUS_LIST,
  generateEmergencyAuditLogId,
  generateEmergencyReportId,
  generateMasterIncidentId,
  getAllowedNextEmergencyStatuses,
  validateEmergencyReportInput,
  validateMasterIncidentInput,
} from '../src/constants/emergencyConstants.js'
import { handleEmergencyAdminRequest } from '../api/_emergencyAdmin.js'

function createMockRes() {
  const headers = {}
  return {
    statusCode: 200,
    headers,
    body: '',
    setHeader(k, v) {
      headers[k.toLowerCase()] = v
    },
    end(payload = '') {
      this.body = String(payload)
    },
  }
}

test('Master Incident IDs and Citizen Report IDs are uniquely generated with strict prefixes', () => {
  const incidentIds = new Set()
  const reportIds = new Set()
  const auditIds = new Set()

  for (let i = 0; i < 100; i += 1) {
    const incId = generateMasterIncidentId()
    const rptId = generateEmergencyReportId()
    const audId = generateEmergencyAuditLogId()

    assert.match(incId, /^EMG-INC-\d{8}-[0-9A-F]{8}$/)
    assert.match(rptId, /^EMG-RPT-\d{8}-[0-9A-F]{8}$/)
    assert.match(audId, /^EMG-AUD-\d{8}-[0-9A-F]{8}$/)

    incidentIds.add(incId)
    reportIds.add(rptId)
    auditIds.add(audId)
  }

  assert.equal(incidentIds.size, 100)
  assert.equal(reportIds.size, 100)
  assert.equal(auditIds.size, 100)
})

test('Emergency status architecture defines all 11 required statuses and role-protected transitions', () => {
  assert.deepEqual(EMERGENCY_STATUS_LIST, [
    'REPORTED',
    'UNDER_REVIEW',
    'VERIFIED',
    'PENDING_ASSIGNMENT',
    'ASSIGNED',
    'ACCEPTED',
    'RESPONDING',
    'ON_SCENE',
    'RESOLVED',
    'CLOSED',
    'CANCELLED',
  ])

  // Citizens are strictly blocked from changing any incident status
  for (const fromStatus of EMERGENCY_STATUS_LIST) {
    assert.deepEqual(getAllowedNextEmergencyStatuses(fromStatus, 'citizen'), [])
    for (const toStatus of EMERGENCY_STATUS_LIST) {
      assert.equal(canTransitionEmergencyStatus(fromStatus, toStatus, 'citizen'), false)
    }
  }

  // Assigned officers can advance field response statuses only
  assert.equal(canTransitionEmergencyStatus('ASSIGNED', 'ACCEPTED', 'office'), true)
  assert.equal(canTransitionEmergencyStatus('ACCEPTED', 'RESPONDING', 'office'), true)
  assert.equal(canTransitionEmergencyStatus('RESPONDING', 'ON_SCENE', 'office'), true)
  assert.equal(canTransitionEmergencyStatus('ON_SCENE', 'RESOLVED', 'office'), true)

  // Officers cannot verify, close, cancel, or skip stages
  assert.equal(canTransitionEmergencyStatus('REPORTED', 'VERIFIED', 'office'), false)
  assert.equal(canTransitionEmergencyStatus('RESOLVED', 'CLOSED', 'office'), false)
  assert.equal(canTransitionEmergencyStatus('ASSIGNED', 'CANCELLED', 'office'), false)
  assert.equal(canTransitionEmergencyStatus('REPORTED', 'RESOLVED', 'office'), false)

  // Admins can execute valid lifecycle transitions, but cannot bypass terminal states
  assert.equal(canTransitionEmergencyStatus('REPORTED', 'UNDER_REVIEW', 'admin'), true)
  assert.equal(canTransitionEmergencyStatus('UNDER_REVIEW', 'VERIFIED', 'admin'), true)
  assert.equal(canTransitionEmergencyStatus('VERIFIED', 'PENDING_ASSIGNMENT', 'admin'), true)
  assert.equal(canTransitionEmergencyStatus('PENDING_ASSIGNMENT', 'ASSIGNED', 'admin'), true)
  assert.equal(canTransitionEmergencyStatus('RESOLVED', 'CLOSED', 'admin'), true)
  assert.equal(canTransitionEmergencyStatus('CLOSED', 'REPORTED', 'admin'), false)
  assert.equal(canTransitionEmergencyStatus('CANCELLED', 'VERIFIED', 'admin'), false)
})

test('Multiple independent citizen reports link cleanly to one Master Incident without overwriting', () => {
  const incidentId = generateMasterIncidentId()
  const reportA = {
    reportId: generateEmergencyReportId(),
    incidentId: null,
    citizenId: 'uid-citizen-1',
    incidentType: 'Road Accident',
    description: 'Two-car collision blocking northbound lane near Park Street.',
    imageReferences: ['evd-photo-a1.jpg'],
    latitude: 22.5529,
    longitude: 88.3526,
    submittedAt: '2026-12-15T09:00:00Z',
    verificationStatus: 'PENDING',
  }
  const reportB = {
    reportId: generateEmergencyReportId(),
    incidentId: null,
    citizenId: 'uid-citizen-2',
    incidentType: 'Road Accident',
    description: 'Traffic backed up after crash near Park Street metro gate.',
    imageReferences: ['evd-photo-b1.jpg', 'evd-photo-b2.jpg'],
    latitude: 22.5531,
    longitude: 88.3528,
    submittedAt: '2026-12-15T09:01:30Z',
    verificationStatus: 'PENDING',
  }

  assert.equal(validateEmergencyReportInput(reportA).valid, true)
  assert.equal(validateEmergencyReportInput(reportB).valid, true)
  assert.notEqual(reportA.reportId, reportB.reportId)

  const masterIncident = {
    incidentId,
    incidentType: 'Road Accident',
    title: 'Park Street Northbound Collision',
    description: 'Confirmed multi-vehicle collision requiring emergency response.',
    priority: 'critical',
    status: EMERGENCY_STATUS.VERIFIED,
    latitude: 22.5529,
    longitude: 88.3526,
    address: 'Park Street Crossing, Kolkata',
    totalReports: 0,
    linkedReportIds: [],
    evidenceReferences: [],
  }
  assert.equal(validateMasterIncidentInput(masterIncident).valid, true)

  // Simulate atomic 1-to-many linking without mutating original citizen report fields
  const linkedReports = [reportA, reportB].map((rpt) => ({
    ...rpt,
    incidentId,
    verificationStatus: 'LINKED',
  }))

  masterIncident.totalReports = linkedReports.length
  masterIncident.linkedReportIds = linkedReports.map((r) => r.reportId)
  masterIncident.evidenceReferences = linkedReports.flatMap((r) => r.imageReferences)

  assert.equal(masterIncident.totalReports, 2)
  assert.equal(masterIncident.linkedReportIds.length, 2)
  assert.equal(masterIncident.evidenceReferences.length, 3)
  assert.equal(linkedReports[0].citizenId, 'uid-citizen-1')
  assert.equal(linkedReports[1].citizenId, 'uid-citizen-2')
  assert.equal(linkedReports[0].submittedAt, '2026-12-15T09:00:00Z')
  assert.equal(linkedReports[1].submittedAt, '2026-12-15T09:01:30Z')
})

test('Emergency serverless endpoint fails closed when Admin SDK credentials are absent', async () => {
  const getRes = createMockRes()
  await handleEmergencyAdminRequest({ method: 'GET', headers: {} }, getRes, {})
  assert.equal(getRes.statusCode, 200)
  assert.equal(JSON.parse(getRes.body).configured, false)

  const postRes = createMockRes()
  await handleEmergencyAdminRequest({ method: 'POST', headers: {}, body: {} }, postRes, {})
  assert.equal(postRes.statusCode, 503)
  assert.equal(JSON.parse(postRes.body).code, 'ADMIN_SDK_NOT_CONFIGURED')

  const putRes = createMockRes()
  await handleEmergencyAdminRequest({ method: 'PUT', headers: {} }, putRes, {})
  assert.equal(putRes.statusCode, 405)
})

test('Firestore security rules protect emergency collections and audit log immutability', () => {
  const rulesText = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')

  assert.equal(rulesText.includes('allow read, write: if true'), false)
  assert.equal(rulesText.includes(`match /${EMERGENCY_COLLECTIONS.INCIDENTS}/{incidentId}`), true)
  assert.equal(rulesText.includes(`match /${EMERGENCY_COLLECTIONS.REPORTS}/{reportId}`), true)
  assert.equal(rulesText.includes(`match /${EMERGENCY_COLLECTIONS.AUDIT_LOGS}/{logId}`), true)
  assert.equal(rulesText.includes('isAllowedEmergencyStatusTransition'), true)
  assert.equal(rulesText.includes('request.auth.uid in resource.data.assignedOfficers'), true)
})
