import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

// Minimal browser-like storage shim for Node unit tests
const memoryStore = new Map()
const mockLocalStorage = {
  getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
  setItem: (key, val) => memoryStore.set(key, String(val)),
  removeItem: (key) => memoryStore.delete(key),
  clear: () => memoryStore.clear(),
}
globalThis.localStorage = mockLocalStorage
if (typeof globalThis.window === 'undefined') {
  globalThis.window = { localStorage: mockLocalStorage }
}

const viteServer = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'silent',
})

after(async () => {
  await viteServer.close()
})

const { VehicleDetailsModal } = await viteServer.ssrLoadModule(
  '/src/components/vehicles/VehicleDetailsModal.jsx'
)
const { SectionErrorBoundary } = await viteServer.ssrLoadModule(
  '/src/components/common/SectionErrorBoundary.jsx'
)
const { EmptyState } = await viteServer.ssrLoadModule('/src/components/ui/EmptyState.jsx')
const { ErrorState } = await viteServer.ssrLoadModule('/src/components/ui/ErrorState.jsx')
const { SkeletonTable } = await viteServer.ssrLoadModule('/src/components/ui/Skeleton.jsx')
const { AdaptiveSignalSimulator } = await viteServer.ssrLoadModule(
  '/src/components/mobility/AdaptiveSignalSimulator.jsx'
)
const { ForecastingPanel } = await viteServer.ssrLoadModule(
  '/src/components/analytics/ForecastingPanel.jsx'
)
const { anprService } = await viteServer.ssrLoadModule('/src/services/anprService.js')
import { offlineSyncService } from '../src/services/offlineSyncService.js'
import {
  computeAdaptiveGreenSeconds,
  computeStatisticalForecast,
  SIGNAL_MAX_GREEN_SEC,
  SIGNAL_MIN_GREEN_SEC,
} from '../src/utils/mobilityMath.js'
import { authService } from '../src/services/authService.js'
import { dashboardDataService } from '../src/services/dashboardDataService.js'
import { analyticsService } from '../src/services/analyticsService.js'
import { evidenceStorageService } from '../src/services/evidenceStorageService.js'
import { buildReadableUserDocId } from '../src/firebase/firebasePaths.js'
import { formatVehicleTimestamp, safeVehicleText } from '../src/utils/formatters.js'
import {
  formatRegistrationNumber,
  normalizeRegistrationNumber,
  validateDemoPaymentRequest,
  validateLoginForm,
  validateManualViolationForm,
  validateRegistrationForm,
  validateVehicleForm,
} from '../src/utils/validation.js'
import { formatRoleLabel, getDashboardPathForRole, normalizeRoleKey } from '../src/utils/roleUtils.js'

test('1-2. Registration & Login form validation + readable user slug generation', () => {
  const badReg = validateRegistrationForm({
    fullName: 'A',
    email: 'not-an-email',
    phone: '123',
    password: 'weak',
    confirmPassword: 'different',
  })
  assert.equal(badReg.isValid, false)
  assert.ok(badReg.errors.fullName)
  assert.ok(badReg.errors.email)
  assert.ok(badReg.errors.phone)
  assert.ok(badReg.errors.password)
  assert.ok(badReg.errors.confirmPassword)

  const goodReg = validateRegistrationForm({
    fullName: 'Saad Khan',
    email: 'saad@stms.demo',
    phone: '9876543210',
    password: 'Password123',
    confirmPassword: 'Password123',
  })
  assert.equal(goodReg.isValid, true)
  assert.equal(buildReadableUserDocId('Saad', 'saad@stms.demo', 'abc123'), 'saad')
  assert.equal(buildReadableUserDocId('Admin User!', '', 'xyz'), 'admin-user')

  const badLogin = validateLoginForm({ email: 'bad', password: '' })
  assert.equal(badLogin.isValid, false)
  assert.equal(validateLoginForm({ email: 'sir@stms.demo', password: 'sir12345' }).isValid, true)
})

test('3-4. Vehicle normalization, formatting, and validation rules', () => {
  assert.equal(normalizeRegistrationNumber('wb-99 qa 2026'), 'WB99QA2026')
  assert.equal(formatRegistrationNumber('wb-99-qa-2026'), 'WB-99-QA-2026')

  const badVehicle = validateVehicleForm({
    registrationNumber: '12',
    vehicleType: '',
    manufacturer: '',
    model: '',
    color: '',
    fuelType: '',
    registrationDate: '',
  })
  assert.equal(badVehicle.isValid, false)

  const okVehicle = validateVehicleForm({
    registrationNumber: 'WB-99-QA-2026',
    vehicleType: 'Car',
    manufacturer: 'Toyota',
    model: 'Etios',
    color: 'Silver',
    fuelType: 'Petrol',
    registrationDate: '2025-05-15',
  })
  assert.equal(okVehicle.isValid, true)
})

test('5. REGRESSION: VehicleDetailsModal renders safely with missing fields, Firestore Timestamps, loading & error states', () => {
  // Verify Firestore Timestamp & {seconds, nanoseconds} coercion never returns an object
  const fakeTs = { toDate: () => new Date('2026-12-15T09:00:00Z') }
  const plainTs = { seconds: 1797241889, nanoseconds: 0 }
  assert.equal(typeof formatVehicleTimestamp(fakeTs), 'string')
  assert.equal(typeof formatVehicleTimestamp(plainTs), 'string')
  assert.equal(formatVehicleTimestamp(null, 'Not verified'), 'Not verified')
  assert.equal(safeVehicleText({ nested: true }, 'Fallback'), 'Fallback')

  // Sparse verified vehicle + raw Timestamp objects (original React object-child crash vector)
  const sparseVehicleHtml = renderToStaticMarkup(
    React.createElement(VehicleDetailsModal, {
      vehicle: {
        vehicleId: 'VEH-TEST-1',
        registrationNumber: 'WB-99-QA-2026',
        status: 'Verified',
        createdAt: fakeTs,
        updatedAt: plainTs,
        verifiedAt: { invalid: 'object' },
      },
      showOwnerDetails: true,
      onClose: () => {},
    })
  )
  assert.match(sparseVehicleHtml, /WB-99-QA-2026/)
  assert.match(sparseVehicleHtml, /Verified/)
  assert.match(sparseVehicleHtml, /Registered Citizen/)
  assert.doesNotMatch(sparseVehicleHtml, /\[object Object\]/)
  assert.doesNotMatch(sparseVehicleHtml, /undefined/)

  // Loading & Error states render gracefully
  const loadingHtml = renderToStaticMarkup(
    React.createElement(VehicleDetailsModal, {
      vehicle: null,
      loading: true,
      onClose: () => {},
    })
  )
  assert.match(loadingHtml, /Loading Vehicle Details/)

  const errHtml = renderToStaticMarkup(
    React.createElement(VehicleDetailsModal, {
      vehicle: null,
      error: 'Permission denied by Firestore Security Rules.',
      onRetry: () => {},
      onClose: () => {},
    })
  )
  assert.match(errHtml, /Vehicle details unavailable/)
  assert.match(errHtml, /Permission denied/)
})

test('6. REGRESSION: SectionErrorBoundary isolates module faults and supports clean fallback UI', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      SectionErrorBoundary,
      { sectionTitle: 'Vehicle Lookup', onRetry: () => {}, onReturnOverview: () => {} },
      React.createElement('div', null, 'Healthy View')
    )
  )
  assert.match(html, /Healthy View/)

  const emptyHtml = renderToStaticMarkup(
    React.createElement(EmptyState, { title: 'Zero Records', description: 'Nothing here' })
  )
  assert.match(emptyHtml, /Zero Records/)

  const errorHtml = renderToStaticMarkup(
    React.createElement(ErrorState, { message: 'Network failed', onRetry: () => {} })
  )
  assert.match(errorHtml, /Retry/)
})

test('7. Violation reporting & demo payment input validation', () => {
  const badVio = validateManualViolationForm({
    vehicleId: '',
    violationTypeId: '',
    violationDate: '',
    violationTime: '',
    location: 'X',
    description: 'short',
    evidenceType: '',
    latitude: '200',
  })
  assert.equal(badVio.isValid, false)
  assert.ok(badVio.errors.vehicleId)
  assert.ok(badVio.errors.latitude)

  const okVio = validateManualViolationForm({
    vehicleId: 'VEH-1',
    violationTypeId: 'VTP-1',
    violationDate: '2026-12-15',
    violationTime: '09:30',
    location: 'Barasat Crossing',
    latitude: '22.7204',
    longitude: '88.4807',
    description: 'Crossed red stop line during red signal phase.',
    evidenceType: 'Officer Photo',
  })
  assert.equal(okVio.isValid, true)

  const badPay = validateDemoPaymentRequest({
    challanId: 'CHL-1',
    paymentMethod: 'Crypto',
    amount: -10,
    allowedMethods: ['UPI Demo', 'Card Demo', 'Net Banking Demo'],
  })
  assert.equal(badPay.isValid, false)

  const okPay = validateDemoPaymentRequest({
    challanId: 'CHL-1',
    paymentMethod: 'UPI Demo',
    amount: 1000,
    allowedMethods: ['UPI Demo', 'Card Demo', 'Net Banking Demo'],
  })
  assert.equal(okPay.isValid, true)
})

test('8. Evidence storage Spark policy & error handling', () => {
  assert.equal(evidenceStorageService.isPermanentUploadSupported(), false)
  assert.match(evidenceStorageService.getStoragePolicyNotice(), /Spark/i)

  const missingFile = evidenceStorageService.registerLocalImageUpload(null)
  assert.equal(missingFile.success, false)

  const badMime = evidenceStorageService.registerLocalImageUpload({
    name: 'malware.exe',
    type: 'application/x-msdownload',
    size: 100,
  })
  assert.equal(badMime.success, false)
  assert.match(badMime.error, /Unsupported file type/i)

  const tooBig = evidenceStorageService.registerLocalImageUpload({
    name: 'huge.jpg',
    type: 'image/jpeg',
    size: 8 * 1024 * 1024,
  })
  assert.equal(tooBig.success, false)
  assert.match(tooBig.error, /5 MB/i)

  const validImg = evidenceStorageService.registerLocalImageUpload({
    name: 'evidence.png',
    type: 'image/png',
    size: 2048,
  })
  assert.equal(validImg.success, true)
  assert.equal(validImg.data.uploadedToCloudStorage, false)
})

test('9. Role normalization, dashboard routing & unconfigured Firebase fail-closed behavior', async () => {
  assert.equal(normalizeRoleKey('admin'), 'admin')
  assert.equal(normalizeRoleKey('official'), 'office')
  assert.equal(normalizeRoleKey('office'), 'office')
  assert.equal(normalizeRoleKey('citizen'), 'citizen')
  assert.equal(getDashboardPathForRole('office'), '/dashboard/office')
  assert.equal(formatRoleLabel('office'), 'Official')

  const res = await authService.login({ email: 'saad@stms.demo', password: 'saad12345' })
  assert.equal(res.success, false)
  assert.match(res.error, /Firebase configuration is incomplete/i)

  await assert.rejects(() => dashboardDataService.getAdminDashboardData(), /Firebase/)
  await assert.rejects(() => analyticsService.getAdminAnalytics({}), /Firebase/)
})

test('10. Adaptive signal timing math bounds & non-conflicting phase UI render', () => {
  assert.equal(computeAdaptiveGreenSeconds(10, 5, 'Fixed'), 14)
  assert.equal(computeAdaptiveGreenSeconds(10, 5, 'Emergency Priority'), 20)

  const heavy = computeAdaptiveGreenSeconds(30, 0, 'Adaptive')
  const light = computeAdaptiveGreenSeconds(0, 30, 'Adaptive')
  assert.equal(heavy, SIGNAL_MAX_GREEN_SEC)
  assert.equal(light, SIGNAL_MIN_GREEN_SEC)
  assert.ok(heavy > light)

  const simHtml = renderToStaticMarkup(
    React.createElement(AdaptiveSignalSimulator, { junctions: [] })
  )
  assert.match(simHtml, /SIMULATION MODE/)
  assert.match(simHtml, /Conflict Interlock Verified/)
})

test('11. Statistical forecasting derives strictly from genuine sample timestamps', () => {
  const empty = computeStatisticalForecast([], [])
  assert.equal(empty.sufficient, false)
  assert.equal(empty.sampleSize, 0)

  const multi = computeStatisticalForecast(
    [
      { violationDate: '2026-12-10', violationTime: '09:15' },
      { violationDate: '2026-12-11', violationTime: '09:45' },
      { violationDate: '2026-12-11', violationTime: '17:10' },
      { violationDate: '2026-12-12', violationTime: '09:50' },
    ],
    [{ createdIsoDate: '2026-12-12' }]
  )
  assert.equal(multi.sufficient, true)
  assert.equal(multi.sampleSize, 5)
  assert.equal(multi.distinctDays, 3)
  assert.equal(multi.dateRangeLabel, '2026-12-10 to 2026-12-12')
  assert.match(multi.peakHourLabel, /^09:00/)

  const forecastHtml = renderToStaticMarkup(
    React.createElement(ForecastingPanel, { violations: [], incidents: [] })
  )
  assert.match(forecastHtml, /Statistical Disclosure/i)
})

test('12. Modular ANPR adapter never invents plates when unconfigured', async () => {
  assert.equal(anprService.isConfigured(), false)
  const res = await anprService.recognizePlate({ name: 'plate.jpg', size: 1024 })
  assert.equal(res.success, false)
  assert.equal(res.available, false)
  assert.match(res.error, /not connected/i)
})

test('13. Offline field companion draft queue prevents duplicate sync & renders Skeleton', () => {
  globalThis.localStorage.clear()
  const saved = offlineSyncService.saveDraft({
    officerId: 'OFF-1',
    kind: 'incident',
    payload: { category: 'Road Damage', location: 'MG Road', description: 'Large pothole near crossing.' },
  })
  assert.ok(saved.clientDraftId.startsWith('DRF-'))
  offlineSyncService.markSynchronized(saved.clientDraftId, 'INC-999')

  // Attempting to re-save an already-synchronized draft ID must NOT revert it to pending
  const afterDupe = offlineSyncService.saveDraft({
    officerId: 'OFF-1',
    kind: 'incident',
    payload: { category: 'Road Damage', location: 'MG Road', description: 'Duplicate click' },
    clientDraftId: saved.clientDraftId,
  })
  assert.equal(afterDupe.syncStatus, 'Synchronized')
  assert.equal(afterDupe.syncedRecordId, 'INC-999')

  const skelHtml = renderToStaticMarkup(React.createElement(SkeletonTable, { rows: 2 }))
  assert.match(skelHtml, /Loading records/)
})
