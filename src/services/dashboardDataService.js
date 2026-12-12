import { firebaseDashboardProvider } from './providers/firebase/firebaseDashboardProvider'
import {
  getMockDbSnapshot,
  mockDashboardProvider,
} from './providers/mock/mockDashboardProvider'
import { SERVICE_CONFIG } from './serviceConfig'

/**
 * Unified Dashboard Data Service facade.
 * Delegates cleanly to mockDashboardProvider (localStorage) or
 * firebaseDashboardProvider (Cloud Firestore) based on VITE_DATA_PROVIDER.
 * Firebase mode never silently falls back to mock data.
 */

const activeProvider = SERVICE_CONFIG.IS_FIREBASE_MODE
  ? firebaseDashboardProvider
  : mockDashboardProvider

export { getMockDbSnapshot }

export const dashboardDataService = {
  isFirebaseMode: SERVICE_CONFIG.IS_FIREBASE_MODE,

  resetDemoDatabase() {
    return activeProvider.resetDemoDatabase()
  },

  getAdminDashboardData() {
    return activeProvider.getAdminDashboardData()
  },

  getUsers(filters) {
    return activeProvider.getUsers(filters)
  },

  getOfficers(filters) {
    return activeProvider.getOfficers(filters)
  },

  updateOfficerMetadata(officerUid, updates, adminUser) {
    if (typeof activeProvider.updateOfficerMetadata === 'function') {
      return activeProvider.updateOfficerMetadata(officerUid, updates, adminUser)
    }
    return Promise.resolve({
      success: false,
      error: 'Officer metadata updates are available in Firebase mode.',
    })
  },

  getVehicles(filters) {
    return activeProvider.getVehicles(filters)
  },

  getAllVehicles(filters) {
    return activeProvider.getAllVehicles(filters)
  },

  getVehicleById(vehicleId) {
    return activeProvider.getVehicleById(vehicleId)
  },

  getVehiclesByOwner(ownerId) {
    return activeProvider.getVehiclesByOwner(ownerId)
  },

  searchVehicles(filters) {
    return activeProvider.searchVehicles(filters)
  },

  registerVehicle(payload, currentUser) {
    return activeProvider.registerVehicle(payload, currentUser)
  },

  updateVehicle(vehicleId, updates, currentUser) {
    return activeProvider.updateVehicle(vehicleId, updates, currentUser)
  },

  withdrawVehicle(vehicleId, currentUser) {
    return activeProvider.withdrawVehicle(vehicleId, currentUser)
  },

  approveVehicle(vehicleId, adminUser) {
    return activeProvider.approveVehicle(vehicleId, adminUser)
  },

  rejectVehicle(vehicleId, reason, adminUser) {
    return activeProvider.rejectVehicle(vehicleId, reason, adminUser)
  },

  suspendVehicle(vehicleId, options, adminUser) {
    return activeProvider.suspendVehicle(vehicleId, options, adminUser)
  },

  getViolationTypes(filters) {
    return activeProvider.getViolationTypes(filters)
  },

  createViolationType(payload, adminUser) {
    return activeProvider.createViolationType(payload, adminUser)
  },

  updateViolationType(typeId, updates, adminUser) {
    return activeProvider.updateViolationType(typeId, updates, adminUser)
  },

  deactivateViolationType(typeId, activeBool, adminUser) {
    return activeProvider.deactivateViolationType(typeId, activeBool, adminUser)
  },

  deleteViolationType(typeId, adminUser) {
    return activeProvider.deleteViolationType(typeId, adminUser)
  },

  getAllViolations(filters) {
    return activeProvider.getAllViolations(filters)
  },

  getViolations(filters) {
    return activeProvider.getViolations(filters)
  },

  getViolationById(violationId, viewerUser) {
    return activeProvider.getViolationById(violationId, viewerUser)
  },

  getViolationsByVehicle(vehicleId, viewerUser) {
    return activeProvider.getViolationsByVehicle(vehicleId, viewerUser)
  },

  getViolationsByOwner(ownerId) {
    return activeProvider.getViolationsByOwner(ownerId)
  },

  getViolationsByOfficer(officerId) {
    return activeProvider.getViolationsByOfficer(officerId)
  },

  createManualViolation(payload, officerUser) {
    return activeProvider.createManualViolation(payload, officerUser)
  },

  assignViolation(violationId, officerId, adminUser) {
    return activeProvider.assignViolation(violationId, officerId, adminUser)
  },

  reassignViolation(violationId, officerId, adminUser) {
    return activeProvider.reassignViolation(violationId, officerId, adminUser)
  },

  getAllChallans(filters) {
    return activeProvider.getAllChallans(filters)
  },

  getChallans(filters) {
    return activeProvider.getChallans(filters)
  },

  searchChallans(filters) {
    return activeProvider.searchChallans(filters)
  },

  getChallanById(challanIdOrNumber, viewerUser) {
    return activeProvider.getChallanById(challanIdOrNumber, viewerUser)
  },

  getChallansByOwner(ownerId, filters) {
    return activeProvider.getChallansByOwner(ownerId, filters)
  },

  getChallansByVehicle(vehicleId) {
    return activeProvider.getChallansByVehicle(vehicleId)
  },

  getChallansByViolation(violationId) {
    return activeProvider.getChallansByViolation(violationId)
  },

  getChallanStatistics(options) {
    return activeProvider.getChallanStatistics(options)
  },

  cancelChallan(challanId, reason, actingAdminUser) {
    return activeProvider.cancelChallan(challanId, reason, actingAdminUser)
  },

  getAllPayments(filters) {
    return activeProvider.getAllPayments(filters)
  },

  getPayments(filters) {
    return activeProvider.getPayments(filters)
  },

  getPaymentById(paymentIdOrTxn, viewerUser) {
    return activeProvider.getPaymentById(paymentIdOrTxn, viewerUser)
  },

  getPaymentsByOwner(ownerId, filters) {
    return activeProvider.getPaymentsByOwner(ownerId, filters)
  },

  getPaymentsByChallan(challanId) {
    return activeProvider.getPaymentsByChallan(challanId)
  },

  getPaymentStatistics(options) {
    return activeProvider.getPaymentStatistics(options)
  },

  initiateDemoPayment(payload, actingUser) {
    return activeProvider.initiateDemoPayment(payload, actingUser)
  },

  completeDemoPayment(paymentId, actingUser) {
    return activeProvider.completeDemoPayment(paymentId, actingUser)
  },

  failDemoPayment(paymentId, failureReason, actingUser) {
    return activeProvider.failDemoPayment(paymentId, failureReason, actingUser)
  },

  generateDemoReceipt(paymentIdOrChallanId, viewerUser) {
    return activeProvider.generateDemoReceipt(paymentIdOrChallanId, viewerUser)
  },

  getOfficerDashboardData(userId) {
    return activeProvider.getOfficerDashboardData(userId)
  },

  markViolationUnderReview(violationId, payload, actingUser) {
    return activeProvider.markViolationUnderReview(
      violationId,
      payload,
      actingUser
    )
  },

  approveViolation(violationId, payload, actingUser) {
    return activeProvider.approveViolation(violationId, payload, actingUser)
  },

  rejectViolation(violationId, payload, actingUser) {
    return activeProvider.rejectViolation(violationId, payload, actingUser)
  },

  getCitizenDashboardData(userId) {
    return activeProvider.getCitizenDashboardData(userId)
  },

  getNotifications(roleKey, userId) {
    return activeProvider.getNotifications(roleKey, userId)
  },

  markNotificationRead(notificationId) {
    return activeProvider.markNotificationRead(notificationId)
  },

  markAllNotificationsRead(roleKey, userId) {
    return activeProvider.markAllNotificationsRead(roleKey, userId)
  },

  estimateDemoImportWriteCount() {
    if (typeof activeProvider.estimateDemoImportWriteCount === 'function') {
      return activeProvider.estimateDemoImportWriteCount()
    }
    return 0
  },

  importDemoSeedToFirestore(actingAdminUser, options) {
    if (typeof activeProvider.importDemoSeedToFirestore === 'function') {
      return activeProvider.importDemoSeedToFirestore(actingAdminUser, options)
    }
    return Promise.resolve({
      success: false,
      error: 'Firestore demo importer is only applicable in Firebase mode.',
    })
  },
}
