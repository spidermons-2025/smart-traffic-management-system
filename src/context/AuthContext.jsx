import { useCallback, useEffect, useState } from 'react'
import { authService, getDashboardPathForRole } from '../services/authService'
import { SERVICE_CONFIG } from '../services/serviceConfig'
import { AuthContext } from './useAuth'

/**
 * Provides reactive authentication state across public pages, route guards,
 * and role-based dashboards for both Mock Mode and Firebase Auth + Firestore Mode.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() =>
    SERVICE_CONFIG.IS_FIREBASE_MODE ? null : authService.getCurrentSession()
  )
  const [authLoading, setAuthLoading] = useState(SERVICE_CONFIG.IS_FIREBASE_MODE)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    const unsubscribe = authService.subscribeToAuthState((nextSession, errorMsg) => {
      setSession(nextSession)
      setAuthError(errorMsg || '')
      setAuthLoading(false)
    })
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe()
    }
  }, [])

  const login = useCallback(async (credentials) => {
    setAuthError('')
    const result = await authService.login(credentials)
    if (result.success) {
      setSession(result.data)
    }
    return result
  }, [])

  const loginAsDemoRole = useCallback(async (roleKey) => {
    setAuthError('')
    const result = await authService.loginAsDemoRole(roleKey)
    if (result.success) {
      setSession(result.data)
    }
    return result
  }, [])

  const logout = useCallback(async () => {
    setAuthError('')
    await authService.logout()
    setSession(null)
    return { success: true }
  }, [])

  const value = {
    session,
    user: session?.user || null,
    isAuthenticated: Boolean(session?.user),
    authLoading,
    authError,
    clearAuthError: () => setAuthError(''),
    isFirebaseMode: SERVICE_CONFIG.IS_FIREBASE_MODE,
    dashboardPath: session?.user
      ? getDashboardPathForRole(session.user.roleKey)
      : '/login',
    login,
    loginAsDemoRole,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
