import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAnalytics, isSupported as isAnalyticsSupported } from 'firebase/analytics'
import {
  firebaseConfig,
  getMissingFirebaseConfigKeys,
  hasValidFirebaseConfig,
} from './firebaseConfig.js'

let cachedAnalytics = null

const PROVISIONER_APP_NAME = 'admin-provisioner'

/**
 * Initializes the singleton default Firebase App instance using modular SDK guards.
 * Returns null when required environment variables are missing.
 */
export function getFirebaseApp() {
  if (!hasValidFirebaseConfig()) {
    return null
  }
  const hasDefault = getApps().some((a) => a.name === '[DEFAULT]')
  return hasDefault ? getApp() : initializeApp(firebaseConfig)
}

/**
 * Isolated secondary Firebase App used by Admins to provision new Official Auth
 * accounts without signing out the active Admin session.
 */
export function getSecondaryProvisionerApp() {
  if (!hasValidFirebaseConfig()) {
    return null
  }
  const existing = getApps().find((a) => a.name === PROVISIONER_APP_NAME)
  return existing || initializeApp(firebaseConfig, PROVISIONER_APP_NAME)
}

export function initFirebaseAnalytics() {
  if (typeof window === 'undefined' || !firebaseConfig.measurementId) {
    return null
  }
  const app = getFirebaseApp()
  if (!app || cachedAnalytics) return cachedAnalytics

  isAnalyticsSupported()
    .then((supported) => {
      if (supported && !cachedAnalytics) {
        cachedAnalytics = getAnalytics(app)
      }
    })
    .catch(() => {
      // Analytics is optional and gracefully skipped if blocked or unsupported
    })
  return cachedAnalytics
}

export function assertFirebaseConfigured() {
  const missing = getMissingFirebaseConfigKeys()
  if (missing.length > 0) {
    throw new Error(
      `Firebase configuration is incomplete. Missing environment variable(s): ${missing.join(
        ', '
      )}. Check .env.local against .env.example.`
    )
  }
  return getFirebaseApp()
}
