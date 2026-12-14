import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { initFirebaseAnalytics } from './firebase/firebaseApp'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { AppErrorBoundary } from './components/common/AppErrorBoundary'
import { ScrollToHash } from './components/common/ScrollToHash'
import { AuthProvider } from './context/AuthContext'
import { ToastProvider } from './context/ToastContext'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlatformInfoPage } from './pages/PlatformInfoPage'
import { RegisterPage } from './pages/RegisterPage'
import { UnauthorizedPage } from './pages/UnauthorizedPage'
import { AdminDashboardPage } from './pages/dashboards/AdminDashboardPage'
import { CitizenDashboardPage } from './pages/dashboards/CitizenDashboardPage'
import { OfficerDashboardPage } from './pages/dashboards/OfficerDashboardPage'

/**
 * Root application router supporting Phase 1 public pages and Phase 2
 * role-guarded dashboards for Admin, Traffic Officer, and Citizen accounts.
 */
function App() {
  useEffect(() => {
    initFirebaseAnalytics()
  }, [])

  return (
    <AppErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
        <ScrollToHash />
        <Routes>
          {/* Phase 1 Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/platform" element={<PlatformInfoPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Phase 2 Role-Guarded Dashboard Routes */}
          <Route
            path="/dashboard/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/admin/:section"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/office"
            element={
              <ProtectedRoute allowedRoles={['office']}>
                <OfficerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/office/:section"
            element={
              <ProtectedRoute allowedRoles={['office']}>
                <OfficerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/official/*"
            element={<Navigate to="/dashboard/office" replace />}
          />
          <Route
            path="/dashboard/officer/*"
            element={<Navigate to="/dashboard/office" replace />}
          />

          <Route
            path="/dashboard/citizen"
            element={
              <ProtectedRoute allowedRoles={['citizen']}>
                <CitizenDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/citizen/:section"
            element={
              <ProtectedRoute allowedRoles={['citizen']}>
                <CitizenDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
      </ToastProvider>
    </AppErrorBoundary>
  )
}

export default App
