import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth'
import { getFirebaseApp } from './firebaseApp'

let cachedAuth = null

export function getFirebaseAuth() {
  const app = getFirebaseApp()
  if (!app) return null
  if (!cachedAuth) {
    cachedAuth = getAuth(app)
  }
  return cachedAuth
}

export async function applyAuthPersistence(rememberMe = false) {
  const auth = getFirebaseAuth()
  if (!auth) return
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence
  )
}

export function mapFirebaseAuthError(error) {
  const code = error?.code || ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your credentials and try again.'
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.'
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists.'
    case 'auth/weak-password':
      return 'Password does not meet minimum strength requirements (at least 8 characters with letters and numbers).'
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a few minutes before retrying.'
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your internet connection.'
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Authentication Console.'
    default:
      return error?.message || 'Authentication request failed.'
  }
}
