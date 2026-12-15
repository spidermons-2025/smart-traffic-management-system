import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { initFirebaseAnalytics } from './firebase/firebaseApp'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { AppErrorBoundary } from './components/common/AppErrorBoundary'
import { ScrollToHash } from './components/common/ScrollToHash'
import { AuthProvider } from './context/AuthContext'
import { LanguageProvider } from './context/LanguageContext'
import { ToastProvider } from './context/ToastContext'
import { LandingPage } from './pages/LandingPage'

const LoginPage = lazy(() =>
  import('./pages/LoginPage').then((m) => ({ default: m.LoginPage }))
)
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
)
const UnauthorizedPage = lazy(() =>
  import('./pages/UnauthorizedPage').then((m) => ({
    default: m.UnauthorizedPage,
  }))
)

const PlatformInfoPage = lazy(() =>
  import('./pages/PlatformInfoPage').then((m) => ({ default: m.PlatformInfoPage }))
)
const PublicTransparencyPage = lazy(() =>
  import('./pages/PublicTransparencyPage').then((m) => ({
    default: m.PublicTransparencyPage,
  }))
)
const QrVerificationPage = lazy(() =>
  import('./pages/QrVerificationPage').then((m) => ({
    default: m.QrVerificationPage,
  }))
)
const AdminDashboardPage = lazy(() =>
  import('./pages/dashboards/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  }))
)
const CitizenDashboardPage = lazy(() =>
  import('./pages/dashboards/CitizenDashboardPage').then((m) => ({
    default: m.CitizenDashboardPage,
  }))
)
const OfficerDashboardPage = lazy(() =>
  import('./pages/dashboards/OfficerDashboardPage').then((m) => ({
    default: m.OfficerDashboardPage,
  }))
)

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F5F7FB] px-4">
      <div className="clay-card flex items-center gap-3 px-6 py-4 text-sm font-medium text-[#17243A]">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-[#101B32] border-t-[#20C6D7]"
          aria-hidden="true"
        />
        <span>Loading SmartTraffic Workspace...</span>
      </div>
    </div>
  )
}

/**
 * Root application router with route-level code splitting for role-guarded portals
 * (Admin, Traffic Officer, Citizen) and lightweight public routes.
 */
function App() {
  useEffect(() => {
    initFirebaseAnalytics()
  }, [])

  return (
    <AppErrorBoundary>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
          <BrowserRouter>
            <ScrollToHash />
            <Suspense fallback={<RouteLoadingFallback />}>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route
                  path="/register"
                  element={<Navigate to="/login?mode=register" replace />}
                />
                <Route path="/platform" element={<PlatformInfoPage />} />
                <Route path="/transparency" element={<PublicTransparencyPage />} />
                <Route path="/verify" element={<QrVerificationPage />} />
                <Route path="/verify/:kind/:recordId" element={<QrVerificationPage />} />
                <Route path="/unauthorized" element={<UnauthorizedPage />} />

                {/* Role-Guarded Dashboard Routes */}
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
                  path="/dashboard/admin/:section/:subSection"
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
            </Suspense>
          </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </AppErrorBoundary>
  )
}

export default App
