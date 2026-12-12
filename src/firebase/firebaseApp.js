import { getApp, getApps, initializeApp } from 'firebase/app'
import {
  firebaseConfig,
  getMissingFirebaseConfigKeys,
  hasValidFirebaseConfig,
} from './firebaseConfig'

/**
 * Initializes the singleton Firebase App instance using modular SDK guards.
 * Returns null when required environment variables are missing so mock mode
 * or configuration diagnostics can run safely without crashing.
 */
export function getFirebaseApp() {
  if (!hasValidFirebaseConfig()) {
    return null
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)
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
