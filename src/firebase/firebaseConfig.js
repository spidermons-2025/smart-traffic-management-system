/**
 * Firebase Web Configuration read from Vite environment variables.
 * Note: Web configuration keys identify the Firebase project on the client and are
 * NOT secrets; actual data protection is enforced by Firestore Security Rules.
 *
 * Firebase Storage is intentionally not required because this phase remains
 * compatible with the Firebase Spark (Free) plan.
 */

function readEnv(key) {
  if (typeof import.meta !== 'undefined' && import.meta.env && key in import.meta.env) {
    return String(import.meta.env[key] || '').trim()
  }
  if (typeof process !== 'undefined' && process.env && key in process.env) {
    return String(process.env[key] || '').trim()
  }
  return ''
}

export const firebaseConfig = {
  apiKey: readEnv('VITE_FIREBASE_API_KEY'),
  authDomain: readEnv('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: readEnv('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: readEnv('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: readEnv('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: readEnv('VITE_FIREBASE_APP_ID'),
  measurementId: readEnv('VITE_FIREBASE_MEASUREMENT_ID'),
}

const REQUIRED_KEYS = ['apiKey', 'authDomain', 'projectId', 'appId']

export function getMissingFirebaseConfigKeys() {
  return REQUIRED_KEYS.filter((key) => !firebaseConfig[key])
}

export function hasValidFirebaseConfig() {
  return getMissingFirebaseConfigKeys().length === 0
}
