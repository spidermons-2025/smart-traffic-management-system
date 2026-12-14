/**
 * Service layer configuration for Firebase Authentication & Cloud Firestore (Spark Plan).
 */

export const ACTIVE_DATA_PROVIDER = 'firebase'

export const SERVICE_CONFIG = {
  ACTIVE_DATA_PROVIDER: 'firebase',
  IS_FIREBASE_MODE: true,
  COLLECTION_NAMES: {
    USERS: 'users',
    VEHICLES: 'vehicles',
    VIOLATION_TYPES: 'violationTypes',
    VIOLATIONS: 'violations',
    VIOLATION_PRIVATE_NOTES: 'violationPrivateNotes',
    CHALLANS: 'challans',
    PAYMENTS: 'payments',
    NOTIFICATIONS: 'notifications',
    ACTIVITIES: 'activities',
  },
  SPARK_QUERY_LIMITS: {
    DEFAULT_LIST_LIMIT: 100,
    ANALYTICS_FETCH_LIMIT: 250,
    NOTIFICATIONS_LIMIT: 30,
    ACTIVITIES_LIMIT: 25,
    CACHE_TTL_MS: 30000,
  },
}
