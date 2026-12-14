import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  setPersistence,
} from 'firebase/auth'
import { getFirebaseApp } from './firebaseApp.js'

let cachedAuth = null

export const googleAuthProvider = new GoogleAuthProvider()
googleAuthProvider.setCustomParameters({ prompt: 'select_account' })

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
      return 'This sign-in method is not enabled in Firebase Authentication Console.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing sign-in.'
    case 'auth/cancelled-popup-request':
      return 'Google sign-in request was cancelled. Please try again.'
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Allow popups for this site and retry.'
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Firebase OAuth. Ensure "localhost" is listed in Firebase Console > Authentication > Settings > Authorized domains.'
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.'
    default:
      return error?.message || 'Authentication request failed.'
  }
}
