import { useCallback, useEffect, useState } from 'react'
import { authService, getDashboardPathForRole } from '../services/authService'
import { AuthContext } from './useAuth'

/**
 * Provides reactive Firebase Authentication state and Cloud Firestore role profile
 * across public pages, route guards, and role-based portals.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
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

  const loginWithGoogle = useCallback(async (options) => {
    setAuthError('')
    const result = await authService.loginWithGoogle(options)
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
    isFirebaseMode: true,
    dashboardPath: session?.user
      ? getDashboardPathForRole(session.user.roleKey)
      : '/login',
    login,
    loginWithGoogle,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
