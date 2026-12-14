import {
  formatRoleLabel,
  getDashboardPathForRole,
  normalizeRoleKey,
} from '../utils/roleUtils.js'
import { firebaseAuthProvider } from './providers/firebase/firebaseAuthProvider.js'

export { formatRoleLabel, getDashboardPathForRole, normalizeRoleKey }

/**
 * Unified Firebase Authentication Service facade.
 */
export const authService = {
  isFirebaseMode: true,

  login(credentials) {
    return firebaseAuthProvider.login(credentials)
  },

  loginWithGoogle(options) {
    return firebaseAuthProvider.loginWithGoogle(options)
  },

  registerCitizen(payload) {
    return firebaseAuthProvider.registerCitizen(payload)
  },

  requestPasswordReset(email) {
    return firebaseAuthProvider.requestPasswordReset(email)
  },

  getCurrentSession() {
    return firebaseAuthProvider.getCurrentSession()
  },

  subscribeToAuthState(callback) {
    return firebaseAuthProvider.subscribeToAuthState(callback)
  },

  logout() {
    return firebaseAuthProvider.logout()
  },
}
