import { firebaseDashboardProvider } from './providers/firebase/firebaseDashboardProvider.js'
import { mobilityFirebaseService } from './providers/firebase/mobilityFirebaseService.js'

/**
 * Unified Dashboard Data Service backed strictly by Cloud Firestore.
 */
export const dashboardDataService = {
  invalidateCache(prefix = '') {
    return firebaseDashboardProvider.invalidateCache?.(prefix)
  },

  getAdminDashboardData() {
    return firebaseDashboardProvider.getAdminDashboardData()
  },

  getUsers(filters) {
    return firebaseDashboardProvider.getUsers(filters)
  },

  getOfficers(filters) {
    return firebaseDashboardProvider.getOfficers(filters)
  },

  createOfficialAccount(payload, adminUser) {
    return firebaseDashboardProvider.createOfficialAccount(payload, adminUser)
  },

  updateOfficerMetadata(officerUid, updates, adminUser) {
    return firebaseDashboardProvider.updateOfficerMetadata(
      officerUid,
      updates,
      adminUser
    )
  },

  getVehicles(filters) {
    return firebaseDashboardProvider.getVehicles(filters)
  },

  getAllVehicles(filters) {
    return firebaseDashboardProvider.getAllVehicles(filters)
  },

  getVehicleById(vehicleId) {
    return firebaseDashboardProvider.getVehicleById(vehicleId)
  },

  getVehiclesByOwner(ownerId) {
    return firebaseDashboardProvider.getVehiclesByOwner(ownerId)
  },

  searchVehicles(filters) {
    return firebaseDashboardProvider.searchVehicles(filters)
  },

  registerVehicle(payload, currentUser) {
    return firebaseDashboardProvider.registerVehicle(payload, currentUser)
  },

  updateVehicle(vehicleId, updates, currentUser) {
    return firebaseDashboardProvider.updateVehicle(vehicleId, updates, currentUser)
  },

  withdrawVehicle(vehicleId, currentUser) {
    return firebaseDashboardProvider.withdrawVehicle(vehicleId, currentUser)
  },

  approveVehicle(vehicleId, adminUser) {
    return firebaseDashboardProvider.approveVehicle(vehicleId, adminUser)
  },

  rejectVehicle(vehicleId, reason, adminUser) {
    return firebaseDashboardProvider.rejectVehicle(vehicleId, reason, adminUser)
  },

  suspendVehicle(vehicleId, options, adminUser) {
    return firebaseDashboardProvider.suspendVehicle(vehicleId, options, adminUser)
  },

  getViolationTypes(filters) {
    return firebaseDashboardProvider.getViolationTypes(filters)
  },

  createViolationType(payload, adminUser) {
    return firebaseDashboardProvider.createViolationType(payload, adminUser)
  },

  updateViolationType(typeId, updates, adminUser) {
    return firebaseDashboardProvider.updateViolationType(typeId, updates, adminUser)
  },

  deactivateViolationType(typeId, activeBool, adminUser) {
    return firebaseDashboardProvider.deactivateViolationType(
      typeId,
      activeBool,
      adminUser
    )
  },

  deleteViolationType(typeId, adminUser) {
    return firebaseDashboardProvider.deleteViolationType(typeId, adminUser)
  },

  getAllViolations(filters) {
    return firebaseDashboardProvider.getAllViolations(filters)
  },

  getViolations(filters) {
    return firebaseDashboardProvider.getViolations(filters)
  },

  getViolationById(violationId, viewerUser) {
    return firebaseDashboardProvider.getViolationById(violationId, viewerUser)
  },

  getViolationsByVehicle(vehicleId, viewerUser) {
    return firebaseDashboardProvider.getViolationsByVehicle(vehicleId, viewerUser)
  },

  getViolationsByOwner(ownerId) {
    return firebaseDashboardProvider.getViolationsByOwner(ownerId)
  },

  getViolationsByOfficer(officerId) {
    return firebaseDashboardProvider.getViolationsByOfficer(officerId)
  },

  createManualViolation(payload, officerUser) {
    return firebaseDashboardProvider.createManualViolation(payload, officerUser)
  },

  getViolationInvestigationHistory(violationId, actingUser) {
    return firebaseDashboardProvider.getViolationInvestigationHistory(
      violationId,
      actingUser
    )
  },

  assignViolation(violationId, officerId, adminUser) {
    return firebaseDashboardProvider.assignViolation(violationId, officerId, adminUser)
  },

  reassignViolation(violationId, officerId, adminUser) {
    return firebaseDashboardProvider.reassignViolation(violationId, officerId, adminUser)
  },

  getAllChallans(filters) {
    return firebaseDashboardProvider.getAllChallans(filters)
  },

  getChallans(filters) {
    return firebaseDashboardProvider.getChallans(filters)
  },

  searchChallans(filters) {
    return firebaseDashboardProvider.searchChallans(filters)
  },

  getChallanById(challanIdOrNumber, viewerUser) {
    return firebaseDashboardProvider.getChallanById(challanIdOrNumber, viewerUser)
  },

  getChallansByOwner(ownerId, filters) {
    return firebaseDashboardProvider.getChallansByOwner(ownerId, filters)
  },

  getChallansByVehicle(vehicleId) {
    return firebaseDashboardProvider.getChallansByVehicle(vehicleId)
  },

  getChallansByViolation(violationId) {
    return firebaseDashboardProvider.getChallansByViolation(violationId)
  },

  getChallanStatistics(options) {
    return firebaseDashboardProvider.getChallanStatistics(options)
  },

  cancelChallan(challanId, reason, actingAdminUser) {
    return firebaseDashboardProvider.cancelChallan(
      challanId,
      reason,
      actingAdminUser
    )
  },

  getAllPayments(filters) {
    return firebaseDashboardProvider.getAllPayments(filters)
  },

  getPayments(filters) {
    return firebaseDashboardProvider.getPayments(filters)
  },

  getPaymentById(paymentIdOrTxn, viewerUser) {
    return firebaseDashboardProvider.getPaymentById(paymentIdOrTxn, viewerUser)
  },

  getPaymentsByOwner(ownerId, filters) {
    return firebaseDashboardProvider.getPaymentsByOwner(ownerId, filters)
  },

  getPaymentsByChallan(challanId) {
    return firebaseDashboardProvider.getPaymentsByChallan(challanId)
  },

  getPaymentStatistics(options) {
    return firebaseDashboardProvider.getPaymentStatistics(options)
  },

  initiateDemoPayment(payload, actingUser) {
    return firebaseDashboardProvider.initiateDemoPayment(payload, actingUser)
  },

  completeDemoPayment(paymentId, actingUser) {
    return firebaseDashboardProvider.completeDemoPayment(paymentId, actingUser)
  },

  failDemoPayment(paymentId, failureReason, actingUser) {
    return firebaseDashboardProvider.failDemoPayment(
      paymentId,
      failureReason,
      actingUser
    )
  },

  generateDemoReceipt(paymentIdOrChallanId, viewerUser) {
    return firebaseDashboardProvider.generateDemoReceipt(
      paymentIdOrChallanId,
      viewerUser
    )
  },

  getOfficerDashboardData(userId) {
    return firebaseDashboardProvider.getOfficerDashboardData(userId)
  },

  markViolationUnderReview(violationId, payload, actingUser) {
    return firebaseDashboardProvider.markViolationUnderReview(
      violationId,
      payload,
      actingUser
    )
  },

  approveViolation(violationId, payload, actingUser) {
    return firebaseDashboardProvider.approveViolation(violationId, payload, actingUser)
  },

  rejectViolation(violationId, payload, actingUser) {
    return firebaseDashboardProvider.rejectViolation(violationId, payload, actingUser)
  },

  getCitizenDashboardData(userId) {
    return firebaseDashboardProvider.getCitizenDashboardData(userId)
  },

  getNotifications(roleKey, userId) {
    return firebaseDashboardProvider.getNotifications(roleKey, userId)
  },

  markNotificationRead(notificationId) {
    return firebaseDashboardProvider.markNotificationRead(notificationId)
  },

  markAllNotificationsRead(roleKey, userId) {
    return firebaseDashboardProvider.markAllNotificationsRead(roleKey, userId)
  },

  getVehiclesPage(options) {
    return firebaseDashboardProvider.getVehiclesPage(options)
  },

  getViolationsPage(options) {
    return firebaseDashboardProvider.getViolationsPage(options)
  },

  getChallansPage(options) {
    return firebaseDashboardProvider.getChallansPage(options)
  },

  getPaymentsPage(options) {
    return firebaseDashboardProvider.getPaymentsPage(options)
  },

  // Urban Mobility, Junctions, Incidents, Emergencies, Evidence Vault, Appeals & Public Notices
  getJunctions() {
    return mobilityFirebaseService.getJunctions()
  },

  createJunction(payload, adminUser) {
    return mobilityFirebaseService.createJunction(payload, adminUser)
  },

  updateJunction(junctionId, updates, adminUser) {
    return mobilityFirebaseService.updateJunction(junctionId, updates, adminUser)
  },

  getIncidents(viewerUser, filters) {
    return mobilityFirebaseService.getIncidents(viewerUser, filters)
  },

  reportIncident(payload, actingUser) {
    return mobilityFirebaseService.reportIncident(payload, actingUser)
  },

  assignIncident(incidentId, officerObj, adminUser, options) {
    return mobilityFirebaseService.assignIncident(incidentId, officerObj, adminUser, options)
  },

  updateIncidentStatus(incidentId, updates, actingUser) {
    return mobilityFirebaseService.updateIncidentStatus(incidentId, updates, actingUser)
  },

  getEmergencyOperations() {
    return mobilityFirebaseService.getEmergencyOperations()
  },

  createEmergencyOperation(payload, actingUser) {
    return mobilityFirebaseService.createEmergencyOperation(payload, actingUser)
  },

  updateEmergencyStatus(emergencyId, status, actingUser) {
    return mobilityFirebaseService.updateEmergencyStatus(emergencyId, status, actingUser)
  },

  getEvidenceVaultRecords(actingUser) {
    return mobilityFirebaseService.getEvidenceVaultRecords(actingUser)
  },

  recordEvidenceMetadata(payload, actingUser) {
    return mobilityFirebaseService.recordEvidenceMetadata(payload, actingUser)
  },

  logEvidenceAccess(evidenceId, actingUser) {
    return mobilityFirebaseService.logEvidenceAccess(evidenceId, actingUser)
  },

  getAppeals(viewerUser) {
    return mobilityFirebaseService.getAppeals(viewerUser)
  },

  submitChallanAppeal(payload, citizenUser) {
    return mobilityFirebaseService.submitChallanAppeal(payload, citizenUser)
  },

  resolveChallanAppeal(appealId, payload, adminUser) {
    return mobilityFirebaseService.resolveChallanAppeal(appealId, payload, adminUser)
  },

  getPublicTransparencyData() {
    return mobilityFirebaseService.getPublicTransparencyData()
  },

  getAllAuditLogs(limitCount) {
    return mobilityFirebaseService.getAllAuditLogs(limitCount)
  },

  verifyQrReference(kind, recordId, viewerUser) {
    return mobilityFirebaseService.verifyQrReference(kind, recordId, viewerUser)
  },
}
