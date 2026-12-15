import { collection, doc } from 'firebase/firestore'

/**
 * Canonical 3-role nested Cloud Firestore paths:
 * - users/admin/{users, violationTypes, activities}
 * - users/office/{users, violations, violationPrivateNotes, challans}
 * - users/citizen/{users, vehicles, payments, notifications}
 */
export const ROLE_DIRECTORIES = ['admin', 'office', 'citizen']

export function getRoleIndexDocRef(db, uid) {
  return doc(db, 'roleIndex', uid)
}

export function buildReadableUserDocId(name, email = '', uid = '') {
  const emailPrefix = String(email || '').split('@')[0] || ''
  const raw = String(name || emailPrefix || uid || 'user')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
  return raw || `user-${String(uid || '').slice(0, 6).toLowerCase()}`
}

export function getRoleAnchorRef(db, roleKey) {
  return doc(db, 'users', roleKey)
}

export function getUsersCollection(db, roleKey) {
  return collection(db, 'users', roleKey, 'users')
}

export function getUserDocRef(db, roleKey, uid) {
  return doc(db, 'users', roleKey, 'users', uid)
}

// Admin-scoped subcollections
export function getViolationTypesCollection(db) {
  return collection(db, 'users', 'admin', 'violationTypes')
}

export function getViolationTypeDocRef(db, typeId) {
  return doc(db, 'users', 'admin', 'violationTypes', typeId)
}

export function getActivitiesCollection(db) {
  return collection(db, 'users', 'admin', 'activities')
}

export function getActivityDocRef(db, activityId) {
  return doc(db, 'users', 'admin', 'activities', activityId)
}

// Office-scoped subcollections
export function getViolationsCollection(db) {
  return collection(db, 'users', 'office', 'violations')
}

export function getViolationDocRef(db, violationId) {
  return doc(db, 'users', 'office', 'violations', violationId)
}

export function getViolationPrivateNoteDocRef(db, violationId) {
  return doc(db, 'users', 'office', 'violationPrivateNotes', violationId)
}

export function getViolationPrivateNoteEntriesCollection(db, violationId) {
  return collection(
    db,
    'users',
    'office',
    'violationPrivateNotes',
    violationId,
    'entries'
  )
}

export function getViolationPrivateNoteEntryDocRef(db, violationId, entryId) {
  return doc(
    db,
    'users',
    'office',
    'violationPrivateNotes',
    violationId,
    'entries',
    entryId
  )
}

export function getChallansCollection(db) {
  return collection(db, 'users', 'office', 'challans')
}

export function getChallanDocRef(db, challanId) {
  return doc(db, 'users', 'office', 'challans', challanId)
}

// Citizen-scoped subcollections
export function getVehiclesCollection(db) {
  return collection(db, 'users', 'citizen', 'vehicles')
}

export function getVehicleDocRef(db, vehicleId) {
  return doc(db, 'users', 'citizen', 'vehicles', vehicleId)
}

export function getPaymentsCollection(db) {
  return collection(db, 'users', 'citizen', 'payments')
}

export function getPaymentDocRef(db, paymentId) {
  return doc(db, 'users', 'citizen', 'payments', paymentId)
}

export function getNotificationsCollection(db) {
  return collection(db, 'users', 'citizen', 'notifications')
}

export function getNotificationDocRef(db, notificationId) {
  return doc(db, 'users', 'citizen', 'notifications', notificationId)
}

// Urban Mobility, Incidents, Emergencies, Evidence Vault, Appeals & Public Notices
export function getJunctionsCollection(db) {
  return collection(db, 'users', 'office', 'junctions')
}

export function getJunctionDocRef(db, junctionId) {
  return doc(db, 'users', 'office', 'junctions', junctionId)
}

export function getIncidentsCollection(db) {
  return collection(db, 'users', 'citizen', 'incidents')
}

export function getIncidentDocRef(db, incidentId) {
  return doc(db, 'users', 'citizen', 'incidents', incidentId)
}

export function getEmergenciesCollection(db) {
  return collection(db, 'users', 'office', 'emergencies')
}

export function getEmergencyDocRef(db, emergencyId) {
  return doc(db, 'users', 'office', 'emergencies', emergencyId)
}

export function getEvidenceVaultCollection(db) {
  return collection(db, 'users', 'office', 'evidenceVault')
}

export function getEvidenceVaultDocRef(db, evidenceId) {
  return doc(db, 'users', 'office', 'evidenceVault', evidenceId)
}

export function getAppealsCollection(db) {
  return collection(db, 'users', 'citizen', 'appeals')
}

export function getAppealDocRef(db, appealId) {
  return doc(db, 'users', 'citizen', 'appeals', appealId)
}

export function getPublicNoticesCollection(db) {
  return collection(db, 'publicNotices')
}

export function getPublicNoticeDocRef(db, noticeId) {
  return doc(db, 'publicNotices', noticeId)
}

// Citizen Complaints & Grievances + Admin Departments/Designations + Official Duties/Attendance
export function getGrievancesCollection(db) {
  return collection(db, 'users', 'citizen', 'grievances')
}

export function getGrievanceDocRef(db, grievanceId) {
  return doc(db, 'users', 'citizen', 'grievances', grievanceId)
}

export function getDepartmentsCollection(db) {
  return collection(db, 'users', 'admin', 'departments')
}

export function getDepartmentDocRef(db, deptId) {
  return doc(db, 'users', 'admin', 'departments', deptId)
}

export function getDesignationsCollection(db) {
  return collection(db, 'users', 'admin', 'designations')
}

export function getDesignationDocRef(db, designationId) {
  return doc(db, 'users', 'admin', 'designations', designationId)
}

export function getStaffDutiesCollection(db) {
  return collection(db, 'users', 'office', 'staffDuties')
}

export function getStaffDutyDocRef(db, dutyId) {
  return doc(db, 'users', 'office', 'staffDuties', dutyId)
}

export function getAttendanceCollection(db) {
  return collection(db, 'users', 'office', 'attendance')
}

export function getAttendanceDocRef(db, attendanceId) {
  return doc(db, 'users', 'office', 'attendance', attendanceId)
}

// ============================================================================
// Emergency Management System (Root Collections — Step 2 Architecture)
// ============================================================================
export function getEmergencyIncidentsCollection(db) {
  return collection(db, 'emergencyIncidents')
}

export function getEmergencyIncidentDocRef(db, incidentId) {
  return doc(db, 'emergencyIncidents', incidentId)
}

export function getEmergencyReportsCollection(db) {
  return collection(db, 'emergencyReports')
}

export function getEmergencyReportDocRef(db, reportId) {
  return doc(db, 'emergencyReports', reportId)
}

export function getEmergencyAuditLogsCollection(db) {
  return collection(db, 'emergencyAuditLogs')
}

export function getEmergencyAuditLogDocRef(db, logId) {
  return doc(db, 'emergencyAuditLogs', logId)
}

export function getEmergencyAssignmentsCollection(db) {
  return collection(db, 'emergencyAssignments')
}

export function getEmergencyAssignmentDocRef(db, assignmentId) {
  return doc(db, 'emergencyAssignments', assignmentId)
}
