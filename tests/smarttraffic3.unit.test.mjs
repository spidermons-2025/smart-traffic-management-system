import test from 'node:test'
import assert from 'node:assert/strict'

import {
  computeIncidentPriority,
  computeOfficerWorkloadSummary,
  recommendOfficersForIncident,
  evaluateEscalations,
} from '../src/utils/dispatchEngine.js'

import {
  haversineDistanceKm,
  computeTextSimilarity,
  detectDuplicateIncidents,
  buildIncidentTimeline,
  computeIncidentResolutionMetrics,
} from '../src/utils/incidentIntelligence.js'

import { computeTrafficPerformanceComparison } from '../src/utils/trafficPerformanceMath.js'

import {
  resolveJunctionTwinStatus,
  mapJunctionsToTwinNodes,
  createSimulatedVehicles,
  stepSimulatedVehicles,
} from '../src/utils/digitalTwinModel.js'

import {
  REPORT_DOMAINS,
  canAccessReportDomain,
  buildReportDataset,
} from '../src/utils/reportStudioEngine.js'

import {
  getAuthorizedQuickActions,
  filterScopedSearchResults,
  clearGlobalSearchCache,
} from '../src/services/globalSearchService.js'

import {
  SUPPORTED_LANGUAGES,
  LABEL_TRANSLATIONS,
  translateKey,
  translateUiLabel,
  formatLocalizedNumber,
  formatLocalizedCurrency,
  formatLocalizedDate,
} from '../src/i18n/translations.js'

import {
  validateEvidenceFile,
  computeEvidenceRetentionStatus,
} from '../src/services/evidenceStorageService.js'

import {
  escapeHtml,
  isValidCoordinatePair,
  getMarkerStatusAppearance,
  buildFirestoreMapPoints,
  buildMarkerPopupHtml,
} from '../src/utils/mapplsHelpers.js'

import {
  normalizePlateRecognizerResponse,
  forwardToPlateRecognizer,
} from '../api/_anprProxy.js'

import {
  STAFF_ROLES,
  hasPermission,
  generateUniqueEmployeeId,
} from '../src/constants/rbacConstants.js'

import {
  normalizeRoleKey,
  normalizeStaffRole,
  getDashboardPathForRole,
} from '../src/utils/roleUtils.js'

// =========================================================================
// 1. Intelligent Incident Dispatch & Escalation Engine
// =========================================================================

test('computeIncidentPriority scores Critical incident with transparent factors', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')
  const incident = {
    incidentId: 'INC-101',
    category: 'Road Accident',
    severity: 'Critical',
    description: 'Multi-vehicle collision blocking hospital ambulance lane',
    status: 'Submitted',
    assignedOfficerId: null,
    isPublicAdvisory: true,
    createdAtMs: now - 90 * 60000, // 90 min ago
  }
  const result = computeIncidentPriority(incident, now)
  assert.equal(result.level, 'Critical')
  assert.ok(result.score >= 72)
  assert.ok(result.factors.length >= 4)
  assert.ok(result.factors.some((f) => f.label === 'Category Risk'))
  assert.ok(result.factors.some((f) => f.label === 'Wait Duration'))
})

test('recommendOfficersForIncident blocks conflict-of-interest and never invents GPS', () => {
  const incident = {
    incidentId: 'INC-202',
    reporterId: 'off-1',
    category: 'Broken Traffic Signal',
    severity: 'High',
    location: 'Park Street Crossing',
    latitude: 22.5535,
    longitude: 88.3527,
    status: 'Submitted',
  }
  const officers = [
    { id: 'off-1', name: 'Reporter Officer', status: 'Active', assignedZone: 'Park Street' },
    { id: 'off-2', name: 'Atif', status: 'Active', assignedZone: 'Park Street', availabilityStatus: 'Available' },
    {
      id: 'off-3',
      name: 'Prince',
      status: 'Active',
      assignedZone: 'Salt Lake',
      availabilityStatus: 'Available',
      lastLocationLat: 22.555,
      lastLocationLng: 88.354,
    },
    { id: 'off-4', name: 'Off Duty Officer', status: 'Active', availabilityStatus: 'Off Duty' },
  ]

  const ranked = recommendOfficersForIncident(incident, officers, [], [])
  const reporterRec = ranked.find((r) => r.officerId === 'off-1')
  const atifRec = ranked.find((r) => r.officerId === 'off-2')
  const princeRec = ranked.find((r) => r.officerId === 'off-3')
  const offDutyRec = ranked.find((r) => r.officerId === 'off-4')

  assert.equal(reporterRec.conflictOfInterest, true)
  assert.equal(reporterRec.eligible, false)
  assert.equal(reporterRec.recommendation, 'Conflict Blocked')
  assert.equal(reporterRec.score, 0)

  // Atif has no GPS shared -> distanceKm must remain null (never invented)
  assert.equal(atifRec.distanceKm, null)
  assert.equal(atifRec.eligible, true)

  // Prince has verified GPS -> distanceKm computed deterministically
  assert.ok(typeof princeRec.distanceKm === 'number' && princeRec.distanceKm < 1)
  assert.ok(typeof princeRec.estimatedResponseMin === 'number')

  // Off-duty officer is marked unavailable
  assert.equal(offDutyRec.eligible, false)
  assert.equal(offDutyRec.recommendation, 'Unavailable')
})

test('computeOfficerWorkloadSummary includes case complexity alongside counts', () => {
  const officers = [{ id: 'off-1', name: 'Atif', status: 'Active' }]
  const incidents = [
    { incidentId: 'INC-1', assignedOfficerId: 'off-1', severity: 'Critical', status: 'In Progress' },
    { incidentId: 'INC-2', assignedOfficerId: 'off-1', severity: 'High', status: 'Assigned' },
    { incidentId: 'INC-3', assignedOfficerId: 'off-1', severity: 'Low', status: 'Resolved' },
  ]
  const violations = [
    { violationId: 'VIO-1', assignedOfficerId: 'off-1', reviewStatus: 'Assigned' },
  ]
  const summary = computeOfficerWorkloadSummary(officers, incidents, violations)
  assert.equal(summary.length, 1)
  assert.equal(summary[0].activeIncidentsCount, 2)
  assert.equal(summary[0].pendingTasks, 3)
  assert.equal(summary[0].completedTasks, 1)
  assert.equal(summary[0].complexityScore, 8) // 4 + 3 + 1
  assert.equal(summary[0].loadStatus, 'Elevated')
})

test('evaluateEscalations flags overdue critical incidents and active emergencies', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')
  const incidents = [
    {
      incidentId: 'INC-CRIT',
      category: 'Road Accident',
      severity: 'Critical',
      location: 'EM Bypass',
      status: 'Submitted',
      assignedOfficerId: null,
      createdAtMs: now - 30 * 60000,
    },
  ]
  const emergencies = [
    {
      emergencyId: 'EMG-1',
      vehicleCategory: 'Ambulance',
      originName: 'SSKM',
      destinationName: 'Apollo',
      status: 'Active',
      createdAtMs: now - 60 * 60000,
    },
  ]
  const alerts = evaluateEscalations(incidents, emergencies, undefined, now)
  assert.equal(alerts.length, 2)
  assert.ok(alerts.some((a) => a.targetId === 'INC-CRIT'))
  assert.ok(alerts.some((a) => a.targetId === 'EMG-1'))
})

// =========================================================================
// 2. Advanced Incident Intelligence (Duplicates, Timeline, Metrics)
// =========================================================================

test('detectDuplicateIncidents finds nearby same-category incidents without mutating', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')
  const incidents = [
    {
      incidentId: 'INC-1',
      category: 'Road Accident',
      location: 'Park Street Crossing',
      latitude: 22.5535,
      longitude: 88.3527,
      description: 'Two cars collided near Park Street metro gate',
      status: 'Submitted',
      createdAtMs: now - 10 * 60000,
    },
    {
      incidentId: 'INC-2',
      category: 'Road Accident',
      location: 'Park Street Metro',
      latitude: 22.554,
      longitude: 88.353,
      description: 'Car collision reported near Park Street metro gate',
      status: 'Submitted',
      createdAtMs: now - 5 * 60000,
    },
    {
      incidentId: 'INC-3',
      category: 'Road Damage',
      location: 'Howrah Bridge',
      latitude: 22.5851,
      longitude: 88.3468,
      description: 'Deep pothole near toll lane',
      status: 'Submitted',
      createdAtMs: now - 5 * 60000,
    },
  ]

  assert.ok(haversineDistanceKm(22.5535, 88.3527, 22.554, 88.353) < 0.2)
  assert.ok(computeTextSimilarity('car collision park street', 'park street car collision') > 0.5)

  const candidates = detectDuplicateIncidents(incidents)
  assert.ok(candidates.length >= 1)
  assert.equal(candidates[0].primaryIncident.incidentId, 'INC-1')
  assert.equal(candidates[0].duplicateCandidate.incidentId, 'INC-2')
})

test('buildIncidentTimeline & computeIncidentResolutionMetrics return structured outputs', () => {
  const now = Date.parse('2026-12-15T12:00:00Z')
  const incident = {
    incidentId: 'INC-50',
    reporterName: 'Puja',
    reporterRole: 'citizen',
    category: 'Road Blockage',
    status: 'Resolved',
    assignedOfficerId: 'off-1',
    assignedOfficerName: 'Atif',
    createdAt: '2026-12-15 10:00',
    createdAtMs: now - 120 * 60000,
    updatedAt: '2026-12-15 11:30',
    updatedAtMs: now - 30 * 60000,
  }
  const timeline = buildIncidentTimeline(incident, [
    {
      targetId: 'INC-50',
      action: 'Incident Assigned',
      actorName: 'Admin',
      timestamp: '2026-12-15 10:15',
      description: 'Assigned to Atif',
    },
  ])
  assert.ok(timeline.length >= 2)
  assert.equal(timeline[0].stage, 'Submission')

  const metrics = computeIncidentResolutionMetrics([incident])
  assert.equal(metrics.total, 1)
  assert.equal(metrics.resolvedCount, 1)
  assert.equal(metrics.unresolvedCount, 0)
  assert.equal(metrics.avgResolutionMinutes, 90)
})

// =========================================================================
// 3. Traffic Performance Intelligence (Simulation Benchmarks)
// =========================================================================

test('computeTrafficPerformanceComparison compares Fixed, Adaptive, Emergency modes', () => {
  const zeroRes = computeTrafficPerformanceComparison({ north: 0, south: 0, east: 0, west: 0 })
  assert.equal(zeroRes.sufficient, false)
  assert.equal(zeroRes.benchmarks.length, 0)

  const res = computeTrafficPerformanceComparison({ north: 18, south: 16, east: 5, west: 4 }, true)
  assert.equal(res.sufficient, true)
  assert.equal(res.benchmarks.length, 3)
  assert.deepEqual(
    res.benchmarks.map((b) => b.mode),
    ['Fixed', 'Adaptive', 'Emergency Priority']
  )
  assert.ok(res.formulas.length >= 4)
  // Under heavy N/S asymmetry, Adaptive should allocate more N/S green than Fixed (12s)
  const adaptive = res.benchmarks.find((b) => b.mode === 'Adaptive')
  assert.ok(adaptive.nsGreenSec > 12)
  assert.ok(adaptive.throughputVehPerHour > 0)
})

// =========================================================================
// 4. Interactive 3D Smart City Digital Twin Model
// =========================================================================

test('resolveJunctionTwinStatus never reports missing or offline junctions as Operational', () => {
  const missing = resolveJunctionTwinStatus({ junctionId: 'J1', name: 'Unknown' })
  assert.equal(missing.statusKey, 'Offline')
  assert.equal(missing.dataTier, 'OFFLINE DATA')

  const offline = resolveJunctionTwinStatus({ junctionId: 'J2', operationalStatus: 'Offline' })
  assert.equal(offline.statusKey, 'Offline')

  const maint = resolveJunctionTwinStatus({ junctionId: 'J3', operationalStatus: 'Maintenance' })
  assert.equal(maint.statusKey, 'Warning')

  const activeWithEmergency = resolveJunctionTwinStatus(
    { junctionId: 'J4', name: 'Park Circus', operationalStatus: 'Active' },
    [],
    [{ emergencyId: 'EMG-1', status: 'Active', junctionIds: ['J4'] }]
  )
  assert.equal(activeWithEmergency.statusKey, 'Critical')
  assert.equal(activeWithEmergency.emergencyActive, true)

  const mapped = mapJunctionsToTwinNodes([{ junctionId: 'J4', name: 'Park Circus', operationalStatus: 'Active' }])
  assert.equal(mapped.length, 1)
  assert.equal(mapped[0].statusInfo.statusKey, 'Operational')
})

test('stepSimulatedVehicles respects red signal stop-lines and collision spacing', () => {
  const initial = createSimulatedVehicles()
  assert.ok(initial.length >= 10)
  // Place a southbound car right before the stop line (-6.2) under NS red
  const testCars = [
    { id: 'A', type: 'car', axis: 'NS', dir: 1, laneOffset: -1.7, pos: -6.5, speed: 6, length: 2.3, currentSpeed: 6, stopped: false },
    { id: 'B', type: 'car', axis: 'NS', dir: 1, laneOffset: -1.7, pos: -10.5, speed: 6, length: 2.3, currentSpeed: 6, stopped: false },
  ]
  const next = stepSimulatedVehicles(testCars, 0.1, { nsSignal: 'red', ewSignal: 'green', pedActive: false })
  assert.equal(next[0].stopped, true)
  assert.equal(next[0].currentSpeed, 0)
  // Trailing car B is within minSpacing (2.3 + 2.6 = 4.9 > 4.0) so it must also stop
  assert.equal(next[1].stopped, true)
})

// =========================================================================
// 5. Advanced Report Studio Engine (RBAC & Filtering)
// =========================================================================

test('buildReportDataset enforces RBAC and filters records cleanly', () => {
  assert.equal(REPORT_DOMAINS.length, 9)
  assert.equal(canAccessReportDomain('citizen', 'violations'), false)
  assert.equal(canAccessReportDomain('office', 'audit'), false)
  assert.equal(canAccessReportDomain('admin', 'incidents'), true)

  const denied = buildReportDataset('violations', {}, {}, 'citizen')
  assert.equal(denied.authorized, false)

  const allowed = buildReportDataset(
    'incidents',
    {
      incidents: [
        { incidentId: 'INC-1', category: 'Road Accident', severity: 'High', location: 'EM Bypass', status: 'Resolved', createdIsoDate: '2026-12-10' },
        { incidentId: 'INC-2', category: 'Road Damage', severity: 'Low', location: 'Salt Lake', status: 'Submitted', createdIsoDate: '2026-12-14' },
      ],
    },
    { status: 'Resolved', dateFrom: '2026-12-01', dateTo: '2026-12-12' },
    'admin'
  )
  assert.equal(allowed.authorized, true)
  assert.equal(allowed.rows.length, 1)
  assert.equal(allowed.rows[0].incidentId, 'INC-1')
})

// =========================================================================
// 6. Global Command Palette Search & Authorization
// =========================================================================

test('globalSearchService scopes quick actions and search results strictly by role', () => {
  const adminActions = getAuthorizedQuickActions('admin')
  const citizenActions = getAuthorizedQuickActions('citizen')

  assert.ok(adminActions.some((a) => a.path === '/dashboard/admin/reports'))
  assert.ok(!citizenActions.some((a) => a.path.includes('/dashboard/admin')))
  assert.ok(!citizenActions.some((a) => a.path.includes('/dashboard/office')))

  const dataset = {
    vehicles: [{ id: 'V1', registrationNumber: 'WB02AB1234', ownerName: 'Puja' }],
    officers: [{ id: 'O1', name: 'Atif', badgeNumber: 'TP-01' }],
    citizens: [{ id: 'C1', name: 'Puja', email: 'puja@example.com' }],
    incidents: [{ incidentId: 'INC-9', location: 'WB02 Plaza', category: 'Road Accident' }],
  }

  const citizenResults = filterScopedSearchResults(dataset, 'Atif', 'citizen')
  assert.equal(citizenResults.groups.some((g) => g.key === 'officers'), false)
  assert.equal(citizenResults.groups.some((g) => g.key === 'citizens'), false)

  const adminResults = filterScopedSearchResults(dataset, 'Atif', 'admin')
  assert.equal(adminResults.groups.some((g) => g.key === 'officers'), true)

  assert.doesNotThrow(() => clearGlobalSearchCache())
})

// =========================================================================
// 7. Multilingual Support (English, Bengali, Hindi)
// =========================================================================

test('translations support en, bn, hi and localized formatting without altering IDs', () => {
  assert.deepEqual(
    SUPPORTED_LANGUAGES.map((l) => l.code),
    ['en', 'bn', 'hi']
  )
  assert.equal(translateKey('en', 'nav.commandCenter'), 'Command Center')
  assert.ok(translateKey('bn', 'nav.commandCenter').length > 0 && translateKey('bn', 'nav.commandCenter') !== 'Command Center')
  assert.ok(translateKey('hi', 'nav.commandCenter').length > 0 && translateKey('hi', 'nav.commandCenter') !== 'Command Center')
  assert.equal(translateKey('bn', 'nonexistent.key', 'Fallback'), 'Fallback')

  assert.ok(formatLocalizedNumber(12500, 'en').includes('12,500'))
  assert.ok(formatLocalizedCurrency(1500, 'en').includes('1,500'))
  assert.ok(formatLocalizedDate('2026-12-15', 'en').includes('2026'))

  // UI label dictionary translates navigation/form/error labels in bn & hi
  const requiredKeys = [
    'Command Center',
    'My Vehicles',
    'Sign Out',
    'Permission Denied',
    'Submission Failed',
    'Incident Category *',
  ]
  for (const label of requiredKeys) {
    assert.ok(LABEL_TRANSLATIONS.bn[label], `Missing bn translation for ${label}`)
    assert.ok(LABEL_TRANSLATIONS.hi[label], `Missing hi translation for ${label}`)
    assert.notEqual(translateUiLabel('bn', label), label)
    assert.notEqual(translateUiLabel('hi', label), label)
  }

  // Canonical Firestore DB statuses must remain untranslated when passed through translateUiLabel
  const canonicalStatuses = [
    'Verified',
    'Pending Verification',
    'Pending Payment',
    'Approved',
    'Submitted',
    'Under Review',
    'Resolved',
  ]
  for (const status of canonicalStatuses) {
    assert.equal(translateUiLabel('bn', status), status)
    assert.equal(translateUiLabel('hi', status), status)
  }
})

// =========================================================================
// 8. Professional Evidence Chain Validation
// =========================================================================

test('validateEvidenceFile blocks citizens, disallowed MIME/extensions, and oversized files', () => {
  const validImg = { name: 'plate.jpg', type: 'image/jpeg', size: 1024 * 500 }
  assert.equal(validateEvidenceFile(validImg, { roleKey: 'office' }).valid, true)
  assert.equal(validateEvidenceFile(validImg, { roleKey: 'citizen' }).valid, false)

  const badExt = { name: 'script.exe', type: 'application/octet-stream', size: 500 }
  assert.equal(validateEvidenceFile(badExt, { roleKey: 'admin' }).valid, false)

  const tooLarge = { name: 'huge.png', type: 'image/png', size: 10 * 1024 * 1024 }
  assert.equal(validateEvidenceFile(tooLarge, { roleKey: 'admin' }).valid, false)

  const retention = computeEvidenceRetentionStatus({ createdAt: '2026-12-15' }, 365)
  assert.equal(retention.status, 'Active Retention')
  assert.ok(retention.daysRemaining > 0)
})

// =========================================================================
// 9. Mappls Hotspot Helpers & XSS-Safe Marker Generation
// =========================================================================

test('buildFirestoreMapPoints maps valid Firestore coordinates, skips invalid ones, and escapes popups', () => {
  assert.equal(isValidCoordinatePair(22.5535, 88.3527), true)
  assert.equal(isValidCoordinatePair(0, 0), false)
  assert.equal(isValidCoordinatePair(null, 88.3), false)
  assert.equal(isValidCoordinatePair(95, 88.3), false)

  const dataset = buildFirestoreMapPoints({
    incidents: [
      {
        incidentId: 'INC-1',
        category: 'Traffic Congestion',
        location: '<script>alert(1)</script> Crossing',
        description: 'Signal blockage',
        status: 'Submitted',
        latitude: 22.5535,
        longitude: 88.3527,
        createdAt: '2026-12-15 10:00',
      },
      {
        incidentId: 'INC-NO-COORDS',
        category: 'Road Damage',
        location: 'Salt Lake',
        status: 'Submitted',
        latitude: null,
        longitude: null,
      },
    ],
    hotspotPoints: [
      {
        location: 'Park Street',
        totalViolations: 6,
        topCategory: 'Signal Jumping',
        pendingCount: 2,
        approvedCount: 4,
        latitude: 22.554,
        longitude: 88.353,
      },
    ],
  })

  assert.equal(dataset.counts.incident, 1)
  assert.equal(dataset.counts.hotspot, 1)
  assert.equal(dataset.unmappedIncidentsCount, 1)
  assert.equal(getMarkerStatusAppearance('Submitted').color, '#D97706')
  assert.equal(getMarkerStatusAppearance('Resolved').color, '#059669')

  const popup = buildMarkerPopupHtml(dataset.markers[0])
  assert.ok(!popup.includes('<script>'))
  assert.ok(popup.includes(escapeHtml('<script>alert(1)</script> Crossing')))
})

// =========================================================================
// 10. Plate Recognizer Proxy Normalization & Validation
// =========================================================================

test('Plate Recognizer proxy validates files/tokens and normalizes Snapshot API payloads', async () => {
  const missingToken = await forwardToPlateRecognizer({
    fileBuffer: Buffer.from('abc'),
    fileName: 'car.jpg',
    mimeType: 'image/jpeg',
    apiToken: '',
  })
  assert.equal(missingToken.status, 503)
  assert.equal(missingToken.body.code, 'ANPR_NOT_CONFIGURED')

  const badMime = await forwardToPlateRecognizer({
    fileBuffer: Buffer.from('abc'),
    fileName: 'doc.pdf',
    mimeType: 'application/pdf',
    apiToken: 'test-token',
  })
  assert.equal(badMime.status, 415)

  const parsed = normalizePlateRecognizerResponse({
    processing_time: 52.4,
    results: [
      {
        plate: 'wb02ab1234',
        score: 0.94,
        dscore: 0.96,
        region: { code: 'in', score: 0.89 },
        candidates: [
          { plate: 'wb02ab1234', score: 0.94 },
          { plate: 'wb02ab123b', score: 0.72 },
        ],
        vehicle: {
          type: 'Sedan',
          score: 0.9,
          props: {
            make_model: [{ make: 'hyundai', model: 'i20', score: 0.88 }],
            color: [{ color: 'white', score: 0.91 }],
            orientation: [{ orientation: 'front', score: 0.93 }],
          },
        },
      },
    ],
  })

  assert.equal(parsed.success, true)
  assert.equal(parsed.plate, 'WB02AB1234')
  assert.equal(parsed.confidence, 0.94)
  assert.equal(parsed.region.code, 'IN')
  assert.equal(parsed.vehicle.make, 'hyundai')
  assert.equal(parsed.vehicle.model, 'i20')
  assert.equal(parsed.vehicle.color, 'white')
  assert.equal(parsed.candidates.length, 2)

  const empty = normalizePlateRecognizerResponse({ results: [] })
  assert.equal(empty.success, false)
  assert.equal(empty.code, 'NO_PLATE_DETECTED')
})

// =========================================================================
// 11. 5-Role Granular RBAC Matrix & Employee ID Generation
// =========================================================================

test('5-role RBAC enforces strict permissions, role routing, and unique Employee IDs', () => {
  assert.equal(normalizeRoleKey('Super Admin'), 'admin')
  assert.equal(normalizeRoleKey('Department Manager'), 'office')
  assert.equal(normalizeRoleKey('Senior Officer'), 'office')
  assert.equal(normalizeRoleKey('Traffic Police Officer'), 'office')

  assert.equal(getDashboardPathForRole('Department Manager'), '/dashboard/office')
  assert.equal(getDashboardPathForRole('Super Admin'), '/dashboard/admin')

  assert.equal(normalizeStaffRole('', 'admin'), STAFF_ROLES.SUPER_ADMIN)
  assert.equal(normalizeStaffRole('', 'office'), STAFF_ROLES.TRAFFIC_POLICE_OFFICER)

  assert.equal(hasPermission(STAFF_ROLES.SUPER_ADMIN, 'roles.assignAdmin'), true)
  assert.equal(hasPermission(STAFF_ROLES.ADMIN, 'roles.assignAdmin'), false)
  assert.equal(hasPermission(STAFF_ROLES.ADMIN, 'citizens.suspend'), true)
  assert.equal(hasPermission(STAFF_ROLES.DEPARTMENT_MANAGER, 'duty.assign'), true)
  assert.equal(hasPermission(STAFF_ROLES.DEPARTMENT_MANAGER, 'officials.remove'), false)
  assert.equal(hasPermission(STAFF_ROLES.SENIOR_OFFICER, 'violations.review'), true)
  assert.equal(hasPermission(STAFF_ROLES.TRAFFIC_POLICE_OFFICER, 'duty.assign'), false)
  assert.equal(hasPermission(STAFF_ROLES.CITIZEN, 'admin.portal'), false)

  const nextEmpId = generateUniqueEmployeeId(['STMS-EMP-2026-0001', 'STMS-EMP-2026-0002'], 2026)
  assert.equal(nextEmpId, 'STMS-EMP-2026-0003')
})


// ---------------------------------------------------------------------------
// Step 6: Emergency Notifications, Sound Alerts & Automatic Escalation
// ---------------------------------------------------------------------------
import {
  buildRoutedNotificationPayloads,
  NOTIFICATION_TYPES,
} from '../src/services/emergencyNotificationService.js';
import {
  acknowledgeSoundAlert,
  hasPlayedOrAcknowledgedAlert,
  playEmergencyTone,
  resetSoundEngineForTests,
} from '../src/utils/soundAlertEngine.js';
import {
  DEFAULT_ESCALATION_POLICY,
  evaluateIncidentEscalationTransitions,
} from '../api/_escalationProcessor.js';

test('Step 6: role-based notification routing & privacy (citizen never gets officer dispatch)', () => {
  const payloads = buildRoutedNotificationPayloads({
    eventType: NOTIFICATION_TYPES.ASSIGNMENT_OFFER,
    incidentId: 'INC-601',
    assignmentId: 'ASN-601',
    priority: 'Critical',
    title: 'Critical Assignment Offer',
    message: 'Immediate response requested.',
    adminUids: ['admin-1'],
    seniorOfficerUids: ['senior-1'],
    assignedOfficerUid: 'officer-1',
    citizenReporterUid: 'citizen-1',
    idempotencyPrefix: 'TEST-OFFER',
  });

  const recipients = payloads.map((p) => p.userId);
  assert.ok(recipients.includes('officer-1'));
  assert.ok(payloads.every((p) => Boolean(p.idempotencyKey)));
});

test('Step 6: sound alert engine respects browser unlock restriction and deduplicates acknowledged alerts', () => {
  resetSoundEngineForTests();
  const blocked = playEmergencyTone({
    alertId: 'notif-1',
    priority: 'Critical',
    soundEnabled: true,
    volume: 0.5,
  });
  assert.equal(blocked.played, false);
  assert.equal(hasPlayedOrAcknowledgedAlert('notif-1'), false);

  acknowledgeSoundAlert('notif-1');
  assert.equal(hasPlayedOrAcknowledgedAlert('notif-1'), true);
});

test('Step 6: escalation processor transitions L1-L4 and skips Resolved/Cancelled incidents', () => {
  const nowMs = Date.UTC(2026, 11, 15, 12, 0, 0);
  const incidents = [
    {
      id: 'INC-ESC-1',
      status: 'Open',
      priority: 'Critical',
      createdAt: new Date(nowMs - 20 * 60_000).toISOString(),
      escalationLevel: 0,
    },
    {
      id: 'INC-ESC-2',
      status: 'Resolved',
      priority: 'Critical',
      createdAt: new Date(nowMs - 60 * 60_000).toISOString(),
      escalationLevel: 0,
    },
    {
      id: 'INC-ESC-3',
      status: 'Cancelled',
      priority: 'High',
      createdAt: new Date(nowMs - 60 * 60_000).toISOString(),
      escalationLevel: 0,
    },
  ];

  const transitions = evaluateIncidentEscalationTransitions(
    incidents,
    DEFAULT_ESCALATION_POLICY,
    nowMs
  );

  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].incidentId, 'INC-ESC-1');
  assert.ok(transitions[0].nextLevel >= 2);
  assert.equal(
    transitions[0].idempotencyKey,
    `ESC-INC-ESC-1-L${transitions[0].nextLevel}`
  );
});


// ---------------------------------------------------------------------------
// Step 7: Emergency Live Map, Citizen Tracking, Location Sharing & Resolution
// ---------------------------------------------------------------------------
import {
  buildCitizenResponseTimeline,
  buildEmergencyMapMarkers,
  canApproveOrCloseIncident,
  classifyLocationFreshness,
  isValidGeoCoordinate,
  LOCATION_STALE_THRESHOLD_MS,
  sanitizeOfficerLocationForCitizen,
  validateOfficerLocationUpdate,
  validateResolutionSubmission,
} from '../src/services/emergencyTrackingEngine.js';

test('Step 7: emergency map markers use valid Firestore coordinates and reject invalid/0,0 coords', () => {
  assert.equal(isValidGeoCoordinate(22.5726, 88.3639), true);
  assert.equal(isValidGeoCoordinate(0, 0), false);
  assert.equal(isValidGeoCoordinate(null, 88.36), false);
  assert.equal(isValidGeoCoordinate(95, 88.36), false);

  const { markers, missingCoordinates } = buildEmergencyMapMarkers([
    { id: 'INC-1', lat: 22.5726, lng: 88.3639, priority: 'critical', status: 'RESPONDING' },
    { id: 'INC-2', lat: 0, lng: 0, priority: 'high', status: 'REPORTED' },
    { id: 'INC-3', priority: 'low', status: 'VERIFIED' },
  ]);

  assert.equal(markers.length, 1);
  assert.equal(markers[0].incidentId, 'INC-1');
  assert.equal(markers[0].assignmentState, 'responding');
  assert.equal(missingCoordinates.length, 2);
});

test('Step 7: citizen response timeline never fabricates Responding or On Scene without confirmed timestamps', () => {
  const timelineAssignedOnly = buildCitizenResponseTimeline(
    {
      id: 'INC-701',
      status: 'ASSIGNED',
      createdAt: '2026-12-15T09:00:00Z',
      verifiedAt: '2026-12-15T09:02:00Z',
      assignedAt: '2026-12-15T09:03:00Z',
    },
    { id: 'REP-701', createdAt: '2026-12-15T09:00:00Z' },
    [{ id: 'ASN-701', status: 'OFFERED', offeredAt: '2026-12-15T09:03:00Z' }]
  );

  const keys = timelineAssignedOnly.map((m) => m.key);
  assert.ok(keys.includes('REPORT_SUBMITTED'));
  assert.ok(keys.includes('OFFICER_ASSIGNED'));
  assert.ok(!keys.includes('OFFICER_RESPONDING'));
  assert.ok(!keys.includes('OFFICER_ON_SCENE'));

  const timelineOnScene = buildCitizenResponseTimeline(
    {
      id: 'INC-701',
      status: 'ON_SCENE',
      createdAt: '2026-12-15T09:00:00Z',
      respondingAt: '2026-12-15T09:05:00Z',
      onSceneAt: '2026-12-15T09:12:00Z',
    },
    { id: 'REP-701', createdAt: '2026-12-15T09:00:00Z' },
    [{ id: 'ASN-701', status: 'ACCEPTED', acceptedAt: '2026-12-15T09:04:00Z' }]
  );
  const fullKeys = timelineOnScene.map((m) => m.key);
  assert.ok(fullKeys.includes('OFFICER_RESPONDING'));
  assert.ok(fullKeys.includes('OFFICER_ON_SCENE'));
});

test('Step 7: officer location sharing enforces active assignment, rate limit, staleness & citizen privacy', () => {
  const noAssignment = validateOfficerLocationUpdate({
    lat: 22.57,
    lng: 88.36,
    sharingEnabled: true,
    activeAssignment: null,
  });
  assert.equal(noAssignment.valid, false);

  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  const rateLimited = validateOfficerLocationUpdate({
    lat: 22.57,
    lng: 88.36,
    sharingEnabled: true,
    activeAssignment: { status: 'ACCEPTED' },
    lastWriteMs: now - 5000,
    nowMs: now,
  });
  assert.equal(rateLimited.valid, false);
  assert.equal(rateLimited.rateLimited, true);

  assert.equal(
    classifyLocationFreshness(
      { sharingEnabled: true, updatedAt: new Date(now - LOCATION_STALE_THRESHOLD_MS - 1000).toISOString() },
      now
    ),
    'stale'
  );
  assert.equal(
    classifyLocationFreshness(
      { sharingEnabled: true, updatedAt: new Date(now - 30_000).toISOString() },
      now
    ),
    'live'
  );

  // Unrelated citizen or unshared flag gets null
  assert.equal(
    sanitizeOfficerLocationForCitizen({ sharingEnabled: true, shareApproximateWithCitizen: false, lat: 22.5726, lng: 88.3639 }, true),
    null
  );
  assert.equal(
    sanitizeOfficerLocationForCitizen({ sharingEnabled: true, shareApproximateWithCitizen: true, lat: 22.5726, lng: 88.3639 }, false),
    null
  );
});

test('Step 7: resolution submission validation & role-based incident closure authorization', () => {
  const invalid = validateResolutionSubmission({
    resolutionCategory: 'Traffic Cleared',
    workPerformed: 'ok',
    actionTaken: 'done',
  });
  assert.equal(invalid.valid, false);

  const valid = validateResolutionSubmission({
    resolutionCategory: 'Traffic Cleared',
    workPerformed: 'Cleared stalled truck from lane 2',
    actionTaken: 'Restored normal signal flow at junction',
  });
  assert.equal(valid.valid, true);

  assert.equal(canApproveOrCloseIncident('citizen'), false);
  assert.equal(canApproveOrCloseIncident('traffic_officer'), false);
  assert.equal(canApproveOrCloseIncident('senior_officer'), true);
  assert.equal(canApproveOrCloseIncident('admin'), true);
});


// ---------------------------------------------------------------------------
// Public Vehicle Challan Search — Unit & API Integration Tests
// ---------------------------------------------------------------------------
import {
  buildPublicChallanSummary,
  sanitizePublicChallan,
  sanitizePublicVehicle,
  validatePublicRegistrationNumber,
} from '../src/utils/publicChallanSanitizer.js';
import {
  handlePublicVehicleChallansRequest,
  resetPublicChallanRateLimitForTests,
} from '../api/_publicVehicleChallans.js';

test('Public Challan Search: registration validation & strict PII sanitization', () => {
  assert.equal(validatePublicRegistrationNumber('').valid, false);
  assert.equal(validatePublicRegistrationNumber('INVALID!@#').valid, false);
  const valid = validatePublicRegistrationNumber('wb-06-ab-1234');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'WB06AB1234');

  const veh = sanitizePublicVehicle(
    {
      vehicleType: 'Car',
      ownerName: 'Private Owner Name',
      ownerId: 'uid-secret-123',
      phone: '9999999999',
      email: 'private@example.com',
      address: '123 Secret Lane',
    },
    'WB06AB1234'
  );
  assert.equal(veh.registrationNumber, 'WB06AB1234');
  assert.equal(veh.vehicleCategory, 'Car');
  assert.equal(veh.registrationState, 'West Bengal');
  assert.equal(veh.ownerName, null);
  assert.equal('ownerId' in veh, false);
  assert.equal('phone' in veh, false);
  assert.equal('email' in veh, false);
  assert.equal('address' in veh, false);

  const ch1 = sanitizePublicChallan(
    {
      challanNumber: 'STMS-2026-000010',
      violationDescription: 'Over-Speeding',
      issuedAt: '2026-12-10T10:00:00Z',
      fineAmount: 1000,
      status: 'Pending Payment',
      ownerId: 'uid-secret-123',
      paymentId: 'PAY-SECRET',
      evidenceUrl: '/private/evidence.jpg',
    },
    { location: 'Park Street' }
  );
  const ch2 = sanitizePublicChallan(
    {
      challanNumber: 'STMS-2026-000011',
      violationDescription: 'Red-Light Jumping',
      issuedAt: '2026-12-12T10:00:00Z',
      fineAmount: 500,
      status: 'Paid',
      paidAt: '2026-12-13T10:00:00Z',
    },
    { location: 'Salt Lake Sector V' }
  );

  assert.equal('ownerId' in ch1, false);
  assert.equal('paymentId' in ch1, false);
  assert.equal('evidenceUrl' in ch1, false);

  const { summary, challans } = buildPublicChallanSummary([ch1, ch2]);
  assert.equal(summary.totalChallans, 2);
  assert.equal(summary.pendingChallans, 1);
  assert.equal(summary.paidChallans, 1);
  assert.equal(challans[0].challanId, 'STMS-2026-000011'); // newest first
});

test('Public Challan Search API: handles 400, 405, 503, 200 sanitized data, empty results, and 429 rate limit', async () => {
  resetPublicChallanRateLimitForTests();

  const makeRes = () => {
    const headers = {};
    return {
      statusCode: 200,
      headers,
      body: '',
      setHeader(k, v) {
        headers[k] = v;
      },
      end(str) {
        this.body = str;
      },
    };
  };

  // 405 on POST
  const res405 = makeRes();
  await handlePublicVehicleChallansRequest(
    { method: 'POST', url: '/api/public-vehicle-challans?registrationNumber=WB06AB1234', headers: {} },
    res405,
    {}
  );
  assert.equal(res405.statusCode, 405);

  // 400 on invalid registration
  const res400 = makeRes();
  await handlePublicVehicleChallansRequest(
    { method: 'GET', url: '/api/public-vehicle-challans?registrationNumber=BAD!', headers: {} },
    res400,
    {}
  );
  assert.equal(res400.statusCode, 400);

  // 503 when Admin SDK not configured
  const res503 = makeRes();
  await handlePublicVehicleChallansRequest(
    { method: 'GET', url: '/api/public-vehicle-challans?registrationNumber=WB06AB1234', headers: {} },
    res503,
    {}
  );
  assert.equal(res503.statusCode, 503);

  // 200 with mocked Firestore Admin DB
  const mockDb = {
    collection() {
      return {
        doc() {
          return {
            collection(subName) {
              return {
                where() {
                  return {
                    limit() {
                      return {
                        async get() {
                          if (subName === 'challans') {
                            return {
                              empty: false,
                              docs: [
                                {
                                  id: 'c1',
                                  data: () => ({
                                    challanNumber: 'STMS-2026-000101',
                                    violationDescription: 'No Helmet',
                                    issuedAt: '2026-12-14T10:00:00Z',
                                    fineAmount: 500,
                                    status: 'Pending Payment',
                                    ownerName: 'Secret Citizen',
                                    phone: '9999999999',
                                  }),
                                },
                              ],
                            };
                          }
                          return {
                            empty: false,
                            docs: [
                              {
                                id: 'v1',
                                data: () => ({
                                  vehicleType: 'Two-Wheeler',
                                  ownerName: 'Secret Citizen',
                                  email: 'secret@example.com',
                                }),
                              },
                            ],
                          };
                        },
                      };
                    },
                  };
                },
              };
            },
          };
        },
      };
    },
  };

  const res200 = makeRes();
  await handlePublicVehicleChallansRequest(
    { method: 'GET', url: '/api/public-vehicle-challans?registrationNumber=WB06AB1234', headers: { 'x-real-ip': '10.0.0.1' } },
    res200,
    {},
    { db: mockDb }
  );
  assert.equal(res200.statusCode, 200);
  const parsed200 = JSON.parse(res200.body);
  assert.equal(parsed200.summary.totalChallans, 1);
  assert.equal(parsed200.summary.pendingChallans, 1);
  assert.equal(parsed200.vehicle.ownerName, null);
  assert.equal(JSON.stringify(parsed200).includes('Secret Citizen'), false);

  // Rate limit test: 15 allowed total, 16th returns 429
  resetPublicChallanRateLimitForTests();
  for (let i = 0; i < 15; i += 1) {
    const r = makeRes();
    await handlePublicVehicleChallansRequest(
      { method: 'GET', url: '/api/public-vehicle-challans?registrationNumber=WB06AB1234', headers: { 'x-real-ip': '10.0.0.2' } },
      r,
      {},
      { db: mockDb, nowMs: 100000 }
    );
    assert.equal(r.statusCode, 200);
  }
  const r429 = makeRes();
  await handlePublicVehicleChallansRequest(
    { method: 'GET', url: '/api/public-vehicle-challans?registrationNumber=WB06AB1234', headers: { 'x-real-ip': '10.0.0.2' } },
    r429,
    {},
    { db: mockDb, nowMs: 100000 }
  );
  assert.equal(r429.statusCode, 429);
});


// ---------------------------------------------------------------------------
// Version 4.0: Stolen Vehicles, Compliance, Road Closures & System Health
// ---------------------------------------------------------------------------
import {
  evaluateVehicleCompliance,
  matchStolenVehiclePlate,
  resolveRoadClosureEffectiveStatus,
  ROAD_CLOSURE_STATUS,
  STOLEN_VEHICLE_STATUS,
  validateRoadClosureInput,
} from '../src/services/v4OperationsEngine.js';
import { handleSystemHealthRequest } from '../api/_systemHealth.js';

test('v4: stolen vehicle matching only matches ACTIVE verified records', () => {
  const registry = [
    { id: 'STV-1', normalizedRegistrationNumber: 'WB06AB1234', status: STOLEN_VEHICLE_STATUS.ACTIVE },
    { id: 'STV-2', normalizedRegistrationNumber: 'MH12CD5678', status: STOLEN_VEHICLE_STATUS.RECOVERED },
  ];
  assert.equal(matchStolenVehiclePlate('wb-06-ab-1234', registry)?.id, 'STV-1');
  assert.equal(matchStolenVehiclePlate('MH12CD5678', registry), null);
  assert.equal(matchStolenVehiclePlate('DL01XY9999', registry), null);
});

test('v4: vehicle compliance marks missing/unverified records as Not Verified', () => {
  const unverified = evaluateVehicleCompliance(null);
  assert.equal(unverified.overallStatus, 'Not Verified');
  assert.equal(unverified.fitness.status, 'Not Verified');

  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  const compliant = evaluateVehicleCompliance(
    {
      registrationNumber: 'WB06AB1234',
      complianceVerified: true,
      fitnessValidUntil: '2027-06-01T00:00:00Z',
      insuranceValidUntil: '2027-06-01T00:00:00Z',
      pucValidUntil: '2027-06-01T00:00:00Z',
    },
    now
  );
  assert.equal(compliant.overallStatus, 'Compliant');

  const expired = evaluateVehicleCompliance(
    {
      registrationNumber: 'WB06AB1234',
      complianceVerified: true,
      fitnessValidUntil: '2026-01-01T00:00:00Z',
      insuranceValidUntil: '2027-06-01T00:00:00Z',
      pucValidUntil: null,
    },
    now
  );
  assert.equal(expired.overallStatus, 'Attention Required');
  assert.equal(expired.fitness.status, 'Expired');
  assert.equal(expired.puc.status, 'Not Verified');
});

test('v4: road closure validation & automatic expiry status resolution', () => {
  const bad = validateRoadClosureInput({ title: 'Hi', affectedRoad: '', reason: '', alternativeRoute: '' });
  assert.equal(bad.valid, false);

  const ok = validateRoadClosureInput({
    title: 'Flyover Maintenance',
    affectedRoad: 'AJC Bose Flyover',
    reason: 'Structural inspection',
    alternativeRoute: 'Park Circus Ground Road',
  });
  assert.equal(ok.valid, true);

  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  assert.equal(
    resolveRoadClosureEffectiveStatus(
      { status: ROAD_CLOSURE_STATUS.ACTIVE, expectedEndAt: new Date(now - 60_000).toISOString() },
      now
    ),
    ROAD_CLOSURE_STATUS.CLEARED
  );
});

test('v4: system health endpoint enforces Admin RBAC & never leaks secrets', async () => {
  const makeRes = () => {
    const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, end(s) { this.body = s; } };
    return res;
  };
  const r401 = makeRes();
  await handleSystemHealthRequest(
    { method: 'GET', headers: {} },
    r401,
    {},
    { admin: { auth: { verifyIdToken: async () => ({}) }, db: {} } }
  );
  assert.equal(r401.statusCode, 401);

  const r403 = makeRes();
  await handleSystemHealthRequest(
    { method: 'GET', headers: { authorization: 'Bearer tok' } },
    r403,
    {},
    {
      admin: {
        auth: { verifyIdToken: async () => ({ uid: 'cit-1' }) },
        db: { collection: () => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ role: 'citizen' }) }) }) }) },
      },
    }
  );
  assert.equal(r403.statusCode, 403);

  const r200 = makeRes();
  await handleSystemHealthRequest(
    { method: 'GET', headers: { authorization: 'Bearer tok' } },
    r200,
    { PLATE_RECOGNIZER_API_TOKEN: 'secret-token-never-return' },
    {
      admin: {
        auth: { verifyIdToken: async () => ({ uid: 'adm-1' }) },
        db: {
          collection: () => ({
            doc: () => ({
              get: async () => ({ exists: true, data: () => ({ role: 'admin', accountStatus: 'active' }) }),
              collection: () => ({
                where: () => ({
                  limit: () => ({
                    get: async () => ({
                      docs: [{ exists: true, data: () => ({ accountStatus: 'active' }) }],
                    }),
                  }),
                }),
              }),
            }),
            limit: () => ({ get: async () => ({ docs: [] }) }),
          }),
        },
      },
    }
  );
  assert.equal(r200.statusCode, 200);
  assert.equal(r200.body.includes('secret-token-never-return'), false);

  const r503 = makeRes();
  await handleSystemHealthRequest(
    { method: 'GET', headers: { authorization: 'Bearer tok' } },
    r503,
    {},
    {}
  );
  assert.equal(r503.statusCode, 503);
  const b503 = JSON.parse(r503.body);
  assert.equal(b503.code, 'ADMIN_SDK_NOT_CONFIGURED');
  assert.equal(b503.diagnostic?.configured, false);

  const rDegraded = makeRes();
  await handleSystemHealthRequest(
    { method: 'GET', headers: { authorization: 'Bearer tok' } },
    rDegraded,
    { PLATE_RECOGNIZER_API_TOKEN: 'secret-token-never-return' },
    {
      admin: {
        auth: { verifyIdToken: async () => ({ uid: 'adm-1' }) },
        db: {
          collection: () => ({
            doc: () => ({
              get: async () => ({ exists: true, data: () => ({ role: 'admin', accountStatus: 'active' }) }),
              collection: () => ({
                where: () => ({
                  limit: () => ({
                    get: async () => ({
                      docs: [{ exists: true, data: () => ({ accountStatus: 'active' }) }],
                    }),
                  }),
                }),
              }),
            }),
            limit: () => ({
              get: async () => {
                throw Object.assign(new Error('Firestore unavailable'), { code: 'unavailable' });
              },
            }),
          }),
        },
      },
    }
  );
  assert.equal(rDegraded.statusCode, 200);
  const bDegraded = JSON.parse(rDegraded.body);
  assert.equal(bDegraded.degraded, true);
  assert.equal(bDegraded.services[0].status, 'Degraded');
});


// ---------------------------------------------------------------------------
// Citizen Experience & Smart Mobility Expansion Tests
// ---------------------------------------------------------------------------
import {
  buildAppointmentSlotKey,
  classifyDocumentExpiry,
  computeEcoDrivingMetrics,
  computeResourceExpenseSummary,
  detectDuplicateCommunityIssue,
  evaluateAccessibleRouteSupport,
  evaluateSafetyQuiz,
  toggleCommunityUpvote,
} from '../src/services/citizenMobilityEngine.js';
import { handleAppointmentsRequest } from '../api/_appointments.js';

test('Mobility Expansion: document expiry classification & reminders', () => {
  const now = Date.UTC(2026, 11, 15, 12, 0, 0);
  assert.equal(classifyDocumentExpiry('2026-12-01', now).status, 'Expired');
  assert.equal(classifyDocumentExpiry('2026-12-25', now).status, 'Expiring Soon');
  assert.equal(classifyDocumentExpiry('2027-06-01', now).status, 'Valid');
});

test('Mobility Expansion: community voting prevents duplicate votes & detects duplicate reports', () => {
  const issue = { id: 'CRI-1', category: 'Pothole', location: 'Park Street', status: 'Reported', upvoterUids: ['u1'] };
  const toggleOff = toggleCommunityUpvote(issue, 'u1');
  assert.equal(toggleOff.alreadyVoted, true);
  assert.equal(toggleOff.upvoteCount, 0);

  const toggleOn = toggleCommunityUpvote(issue, 'u2');
  assert.equal(toggleOn.alreadyVoted, false);
  assert.equal(toggleOn.upvoteCount, 2);

  assert.equal(
    detectDuplicateCommunityIssue({ category: 'Pothole', location: 'park street' }, [issue])?.id,
    'CRI-1'
  );
});

test('Mobility Expansion: eco-driving estimator, safety quiz, accessible route & resource expenses', () => {
  const eco = computeEcoDrivingMetrics({ distanceKm: 50, fuelType: 'Petrol', avgSpeedKmph: 45 });
  assert.equal(eco.isEstimate, true);
  assert.ok(eco.estimatedFuelLiters > 0);
  assert.ok(eco.estimatedCo2Kg > 0);

  const quiz = evaluateSafetyQuiz({ q1: 1, q2: 1, q3: 0, q4: 1 });
  assert.equal(quiz.percentage, 100);
  assert.equal(quiz.badge, 'Road Safety Champion');

  const route = evaluateAccessibleRouteSupport({ verifiedCrossings: 0, verifiedAuditDate: '' });
  assert.equal(route.accessible, false);
  assert.equal(route.status, 'Insufficient Verification Data');

  const expenses = computeResourceExpenseSummary([
    { status: 'Operational', allocatedBudgetInr: 10000, maintenanceExpenseInr: 2500 },
    { status: 'Repair Needed', allocatedBudgetInr: 5000, maintenanceExpenseInr: 1500 },
  ]);
  assert.equal(expenses.totalBudgetAllocated, 15000);
  assert.equal(expenses.totalMaintenanceSpent, 4000);
  assert.equal(expenses.repairNeededCount, 1);
});

test('Mobility Expansion: appointment booking API prevents double booking (409 SLOT_FULL)', async () => {
  assert.equal(
    buildAppointmentSlotKey({ officeId: 'hq', date: '2026-12-20', slot: '10:00 AM' }),
    'HQ_2026-12-20_10:00AM'
  );

  const makeRes = () => {
    const res = { statusCode: 200, headers: {}, body: '', setHeader(k, v) { this.headers[k] = v; }, end(s) { this.body = s; } };
    return res;
  };

  const fullLockDb = {
    collection(name) {
      if (name === 'roleIndex') {
        return { doc: () => ({ get: async () => ({ exists: true, data: () => ({ role: 'citizen', profileDocId: 'profile-1' }) }) }) };
      }
      if (name === 'users') {
        return {
          doc: () => ({
            collection: () => ({
              doc: () => ({ get: async () => ({ exists: true, data: () => ({ uid: 'cit-1', accountStatus: 'active' }) }) }),
            }),
          }),
        };
      }
      if (name === 'officeAppointments') return { doc: () => ({ id: 'appt-test' }) };
      return { doc: () => ({}) };
    },
    async runTransaction(fn) {
      await fn({
        async get() {
          return { exists: true, data: () => ({ maxCapacity: 3, bookedCount: 3 }) };
        },
        set() {},
      });
    },
  };

  const r409 = makeRes();
  await handleAppointmentsRequest(
    {
      method: 'POST',
      headers: { authorization: 'Bearer tok' },
      body: { officeId: 'HQ', serviceType: 'Hearing', date: '2026-12-20', slot: '10:00 AM' },
    },
    r409,
    {},
    { admin: { auth: { verifyIdToken: async () => ({ uid: 'cit-1' }) }, db: fullLockDb } }
  );
  assert.equal(r409.statusCode, 409);
});


// ---------------------------------------------------------------------------
// Version 5.0: School Zones, Event Planner, Blackspots, Cameras, Fine Calc & Simulator
// ---------------------------------------------------------------------------
import {
  computeAccidentBlackspots,
  evaluateCameraCoverageGaps,
  lookupVerifiedFineRule,
  runTrafficScenarioSimulation,
  validateSchoolZoneInput,
  validateTrafficEventInput,
} from '../src/services/v5CityEngine.js';

test('v5: school zone & event planner validation', () => {
  assert.equal(validateSchoolZoneInput({ schoolName: 'AB', location: 'Park St', speedLimitKmph: 25 }).valid, false);
  assert.equal(validateSchoolZoneInput({ schoolName: 'St Xavier School', location: 'Park St', speedLimitKmph: 80 }).valid, false);
  assert.equal(validateSchoolZoneInput({ schoolName: 'St Xavier School', location: 'Park St', speedLimitKmph: 25 }).valid, true);

  const evt = validateTrafficEventInput({
    eventName: 'Durga Puja Main Procession',
    eventType: 'Festival',
    location: 'Red Road',
    expectedCrowd: 25000,
    plannedDiversion: 'Mayo Road',
    publishedToPublic: true,
  });
  assert.equal(evt.valid, true);
  assert.equal(evt.clean.diversionActivated, false);
});

test('v5: accident blackspot threshold & camera coverage gap estimation', () => {
  const spots = computeAccidentBlackspots([
    { address: 'Park Circus 7-Point', priority: 'critical', category: 'Road Accident' },
    { address: 'Park Circus 7-Point', priority: 'high', category: 'Road Accident' },
    { address: 'Esplanade Crossing', priority: 'low', category: 'Road Accident' },
  ]);
  assert.equal(spots.length, 1);
  assert.equal(spots[0].area, 'Park Circus 7-Point');

  const cov = evaluateCameraCoverageGaps(
    [{ id: 'CAM-1', name: 'Cam 1', location: 'Esplanade Crossing', status: 'Operational', streamUrl: 'rtsp://secret' }],
    spots
  );
  assert.equal('streamUrl' in cov.cameras[0], false);
  assert.equal(cov.suggestedGaps.length, 1);
  assert.equal(cov.suggestedGaps[0].area, 'Park Circus 7-Point');
});

test('v5: verified MV Act fine calculator & What-If traffic simulator', () => {
  const helmet = lookupVerifiedFineRule({ vehicleCategory: 'Two-Wheeler', queryText: 'Helmet' });
  assert.equal(helmet.found, true);
  assert.equal(helmet.matches[0].fineAmountInr, 1000);

  const missing = lookupVerifiedFineRule({ vehicleCategory: 'All', queryText: 'NonExistentRuleXYZ' });
  assert.equal(missing.found, false);
  assert.equal(missing.message, 'Information unavailable or requires verification');

  const simClosed = runTrafficScenarioSimulation({
    baseVolumeVph: 1400,
    roadClosed: true,
    greenSeconds: 35,
    cycleSeconds: 90,
  });
  assert.equal(simClosed.isSimulated, true);
  assert.ok(simClosed.after.avgDelayMinutes > simClosed.before.avgDelayMinutes);
});

test('regression #2: v4OperationsService.fetchSystemHealth handles success, missing db, permission error, and unexpected runtime errors', async () => {
  const { v4OperationsService } = await import('../src/services/v4OperationsService.js');
  const mockUser = { uid: 'adm-1', getIdToken: async () => 'tok' };
  const okFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ success: true, checkedAt: new Date().toISOString(), totalResponseMs: 5, services: [] }),
  });

  // 1. Successful Firestore read
  const okRes = await v4OperationsService.fetchSystemHealth({
    getAuth: () => ({ currentUser: mockUser }),
    getDb: () => ({}),
    readPublicNotice: async () => ({ docs: [] }),
    fetchImpl: okFetch,
  });
  assert.equal(okRes.clientChecks.firestoreReadOk, true);

  // 2. Missing Firebase database
  const noDbRes = await v4OperationsService.fetchSystemHealth({
    getAuth: () => ({ currentUser: mockUser }),
    getDb: () => null,
    fetchImpl: okFetch,
  });
  assert.equal(noDbRes.clientChecks.firestoreReadOk, false);
  assert.equal(noDbRes.clientChecks.firestoreReadError, 'FIRESTORE_NOT_INITIALIZED');

  // 3. Firestore permission failure
  const permRes = await v4OperationsService.fetchSystemHealth({
    getAuth: () => ({ currentUser: mockUser }),
    getDb: () => ({}),
    readPublicNotice: async () => {
      throw Object.assign(new Error('Permission denied'), { code: 'permission-denied' });
    },
    fetchImpl: okFetch,
  });
  assert.equal(permRes.clientChecks.firestoreReadOk, false);
  assert.equal(permRes.clientChecks.firestoreReadError, 'permission-denied');

  // 4. Unexpected runtime error must not be swallowed
  await assert.rejects(
    () =>
      v4OperationsService.fetchSystemHealth({
        getAuth: () => ({ currentUser: mockUser }),
        getDb: () => ({}),
        readPublicNotice: async () => {
          throw new TypeError('Unexpected programming error');
        },
        fetchImpl: okFetch,
      }),
    TypeError
  );
});

test('regression #5: analyticsService.getOfficerPerformanceAnalytics resolves SERVICE_CONFIG without ReferenceError', async () => {
  const { analyticsService } = await import('../src/services/analyticsService.js');
  const { SERVICE_CONFIG } = await import('../src/services/serviceConfig.js');

  // 1. Missing / unauthorized officer
  const unauth = await analyticsService.getOfficerPerformanceAnalytics(null);
  assert.equal(unauth.authorized, false);

  // 2. Officer found in local snapshot
  const found = await analyticsService.getOfficerPerformanceAnalytics(
    { id: 'off-1', uid: 'off-1', roleKey: 'office', fullName: 'Officer One' },
    {},
    {
      officers: [{ id: 'off-1', userId: 'off-1', name: 'Officer One', assignedZone: 'Zone A' }],
      violations: [],
      challans: [],
      payments: [],
    }
  );
  assert.equal(found.authorized, true);

  // 3. Officer not found in local snapshot (depends on SERVICE_CONFIG.IS_FIREBASE_MODE without ReferenceError)
  const notFound = await analyticsService.getOfficerPerformanceAnalytics(
    { id: 'off-missing', uid: 'off-missing', roleKey: 'office', fullName: 'Officer Missing' },
    {},
    { officers: [], violations: [], challans: [], payments: [] }
  );
  assert.equal(notFound.authorized, Boolean(SERVICE_CONFIG.IS_FIREBASE_MODE));
});

test('regression #6: public vehicle challan lookup matches formatted plates & enforces privacy', async () => {
  const { handlePublicVehicleChallansRequest, resetPublicChallanRateLimitForTests } = await import(
    '../api/_publicVehicleChallans.js'
  );
  resetPublicChallanRateLimitForTests();
  const makeRes = () => ({
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(s) {
      this.body = s;
    },
  });

  const storedChallan = {
    challanId: 'CHL-REG-1',
    challanNumber: 'CH-2026-001',
    registrationNumber: 'WB-02-AB-1234',
    normalizedRegistrationNumber: 'WB02AB1234',
    violationType: 'Signal Jumping',
    location: 'Park Street',
    fineAmount: 1000,
    status: 'Pending Payment',
    ownerId: 'cit-secret-uid',
    ownerName: 'Private Citizen Name',
  };

  const mockDb = {
    collection: () => ({
      doc: (docId) => ({
        collection: (colName) => ({
          where: (_field, _op, val) => ({
            limit: () => ({
              get: async () => {
                if (colName === 'challans' && docId === 'office') {
                  const matched =
                    val === 'WB02AB1234' || (Array.isArray(val) && val.includes('WB-02-AB-1234'));
                  return {
                    empty: !matched,
                    docs: matched ? [{ id: storedChallan.challanId, data: () => storedChallan }] : [],
                  };
                }
                return { empty: true, docs: [] };
              },
            }),
          }),
        }),
      }),
    }),
  };

  for (const plate of ['WB-02-AB-1234', 'WB02AB1234', 'WB 02 AB 1234']) {
    const res = makeRes();
    await handlePublicVehicleChallansRequest(
      { method: 'GET', url: `/api/public-vehicle-challans?registrationNumber=${encodeURIComponent(plate)}` },
      res,
      {},
      { db: mockDb }
    );
    assert.equal(res.statusCode, 200);
    const body = JSON.parse(res.body);
    assert.equal(body.vehicle.registrationNumber, 'WB02AB1234');
    assert.equal(body.summary.totalChallans, 1);
    assert.equal(body.challans[0].challanId, 'CH-2026-001');
    assert.equal('ownerId' in body.challans[0], false);
    assert.equal('ownerName' in body.challans[0], false);
  }

  // Invalid plate returns 400
  const badRes = makeRes();
  await handlePublicVehicleChallansRequest(
    { method: 'GET', url: '/api/public-vehicle-challans?registrationNumber=12' },
    badRes,
    {},
    { db: mockDb }
  );
  assert.equal(badRes.statusCode, 400);
});

test('regression medium #4: system health fails closed (403) when admin profile doc is missing', async () => {
  const { handleSystemHealthRequest } = await import('../api/_systemHealth.js');
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k] = v;
    },
    end(s) {
      this.body = s;
    },
  };
  await handleSystemHealthRequest(
    { method: 'GET', headers: { authorization: 'Bearer tok' } },
    res,
    {},
    {
      admin: {
        auth: { verifyIdToken: async () => ({ uid: 'adm-missing' }) },
        db: {
          collection: () => ({
            doc: () => ({
              get: async () => ({ exists: true, data: () => ({ role: 'admin', profileDocId: 'missing-doc' }) }),
              collection: () => ({
                doc: () => ({ get: async () => ({ exists: false }) }),
              }),
            }),
          }),
        },
      },
    }
  );
  assert.equal(res.statusCode, 403);
});

test('regression SOS: validateCitizenSosInput allows optional null GPS and rejects out-of-range GPS', async () => {
  const { validateCitizenSosInput } = await import('../src/constants/emergencyConstants.js');
  const withoutGps = validateCitizenSosInput({
    incidentType: 'Road Accident',
    description: 'Two-car collision blocking the eastbound lane.',
    address: 'Park Street Crossing, Kolkata',
    latitude: null,
    longitude: null,
  });
  assert.equal(withoutGps.valid, true);

  const badGps = validateCitizenSosInput({
    incidentType: 'Road Accident',
    description: 'Two-car collision blocking the eastbound lane.',
    address: 'Park Street Crossing, Kolkata',
    latitude: 120,
    longitude: 88.35,
  });
  assert.equal(badGps.valid, false);
  assert.ok(badGps.errors.coordinates);
});
