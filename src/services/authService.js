import { firebaseAuthProvider } from './providers/firebase/firebaseAuthProvider'
import {
  formatRoleLabel,
  getAllDemoUsers,
  getDashboardPathForRole,
  mockAuthProvider,
  normalizeRoleKey,
} from './providers/mock/mockAuthProvider'
import { SERVICE_CONFIG } from './serviceConfig'

/**
 * Unified Authentication Service facade.
 * Switches between 'mock' and 'firebase' providers via VITE_DATA_PROVIDER.
 * Firebase mode never silently falls back to mock authentication.
 */

const activeProvider = SERVICE_CONFIG.IS_FIREBASE_MODE
  ? firebaseAuthProvider
  : mockAuthProvider

export { formatRoleLabel, getAllDemoUsers, getDashboardPathForRole, normalizeRoleKey }

export const authService = {
  isFirebaseMode: SERVICE_CONFIG.IS_FIREBASE_MODE,

  login(credentials) {
    return activeProvider.login(credentials)
  },

  loginAsDemoRole(roleKey) {
    return activeProvider.loginAsDemoRole(roleKey)
  },

  registerCitizen(payload) {
    return activeProvider.registerCitizen(payload)
  },

  requestPasswordReset(email) {
    return activeProvider.requestPasswordReset(email)
  },

  getCurrentSession() {
    return activeProvider.getCurrentSession()
  },

  subscribeToAuthState(callback) {
    return activeProvider.subscribeToAuthState(callback)
  },

  logout() {
    return activeProvider.logout()
  },
}
