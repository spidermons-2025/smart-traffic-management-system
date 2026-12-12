/**
 * Service layer configuration supporting seamless switching between
 * 'mock' (Phases 1-6 localStorage demonstration) and 'firebase' (Phase 7 Spark Auth + Firestore).
 */

function readEnvFlag(key, fallback = '') {
  if (typeof import.meta !== 'undefined' && import.meta.env && key in import.meta.env) {
    return String(import.meta.env[key] || '').trim()
  }
  if (typeof process !== 'undefined' && process.env && key in process.env) {
    return String(process.env[key] || '').trim()
  }
  return fallback
}

const rawProvider = readEnvFlag('VITE_DATA_PROVIDER', 'mock').toLowerCase()
export const ACTIVE_DATA_PROVIDER =
  rawProvider === 'firebase' ? 'firebase' : 'mock'

export const SERVICE_CONFIG = {
  ACTIVE_DATA_PROVIDER,
  IS_FIREBASE_MODE: ACTIVE_DATA_PROVIDER === 'firebase',
  ENABLE_DEV_DEMO_SEED: readEnvFlag('VITE_ENABLE_DEMO_IMPORT', 'false') === 'true',
  SIMULATED_NETWORK_DELAY_MS: 220,
  TODAY_DATE_PREFIX: '2026-12-09',
  STORAGE_KEYS: {
    REGISTERED_CITIZENS: 'smart_traffic_demo_registered_citizens_v1',
    ACTIVE_SESSION: 'smart_traffic_demo_session_v1',
    DASHBOARD_STATE: 'smart_traffic_phase5_mock_db_v1',
  },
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
  PLANNED_FIREBASE_MODULES: {
    auth: 'firebase/auth',
    database: 'firebase/firestore',
  },
}
