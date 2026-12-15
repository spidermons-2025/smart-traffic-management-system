/**
 * Service layer configuration for Firebase Authentication & Cloud Firestore (Spark Plan).
 */

export const ACTIVE_DATA_PROVIDER = 'firebase'

export const SERVICE_CONFIG = {
  ACTIVE_DATA_PROVIDER: 'firebase',
  IS_FIREBASE_MODE: true,
  COLLECTION_NAMES: {
    USERS: 'users',
    VEHICLES: 'users/citizen/vehicles',
    VIOLATION_TYPES: 'users/admin/violationTypes',
    VIOLATIONS: 'users/office/violations',
    VIOLATION_PRIVATE_NOTES: 'users/office/violationPrivateNotes',
    CHALLANS: 'users/office/challans',
    PAYMENTS: 'users/citizen/payments',
    NOTIFICATIONS: 'users/citizen/notifications',
    ACTIVITIES: 'users/admin/activities',
    JUNCTIONS: 'users/office/junctions',
    INCIDENTS: 'users/citizen/incidents',
    EMERGENCIES: 'users/office/emergencies',
    EVIDENCE_VAULT: 'users/office/evidenceVault',
    APPEALS: 'users/citizen/appeals',
    GRIEVANCES: 'users/citizen/grievances',
    DEPARTMENTS: 'users/admin/departments',
    DESIGNATIONS: 'users/admin/designations',
    STAFF_DUTIES: 'users/office/staffDuties',
    ATTENDANCE: 'users/office/attendance',
    PUBLIC_NOTICES: 'publicNotices',
  },
  SPARK_QUERY_LIMITS: {
    DEFAULT_LIST_LIMIT: 100,
    ANALYTICS_FETCH_LIMIT: 250,
    NOTIFICATIONS_LIMIT: 30,
    ACTIVITIES_LIMIT: 25,
    CACHE_TTL_MS: 30000,
  },
}
