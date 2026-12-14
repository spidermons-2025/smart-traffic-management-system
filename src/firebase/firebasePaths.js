import { collection, doc } from 'firebase/firestore'

/**
 * Canonical 3-role nested Cloud Firestore paths:
 * - users/admin/{users, violationTypes, activities}
 * - users/official/{users, violations, violationPrivateNotes, challans}
 * - users/citizen/{users, vehicles, payments, notifications}
 */
export const ROLE_DIRECTORIES = ['admin', 'official', 'citizen']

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

// Official-scoped subcollections
export function getViolationsCollection(db) {
  return collection(db, 'users', 'official', 'violations')
}

export function getViolationDocRef(db, violationId) {
  return doc(db, 'users', 'official', 'violations', violationId)
}

export function getViolationPrivateNoteDocRef(db, violationId) {
  return doc(db, 'users', 'official', 'violationPrivateNotes', violationId)
}

export function getViolationPrivateNoteEntriesCollection(db, violationId) {
  return collection(
    db,
    'users',
    'official',
    'violationPrivateNotes',
    violationId,
    'entries'
  )
}

export function getViolationPrivateNoteEntryDocRef(db, violationId, entryId) {
  return doc(
    db,
    'users',
    'official',
    'violationPrivateNotes',
    violationId,
    'entries',
    entryId
  )
}

export function getChallansCollection(db) {
  return collection(db, 'users', 'official', 'challans')
}

export function getChallanDocRef(db, challanId) {
  return doc(db, 'users', 'official', 'challans', challanId)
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
