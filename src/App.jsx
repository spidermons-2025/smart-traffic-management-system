import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { ScrollToHash } from './components/common/ScrollToHash'
import { AuthProvider } from './context/AuthContext'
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
  return (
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
            path="/dashboard/officer"
            element={
              <ProtectedRoute allowedRoles={['officer']}>
                <OfficerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/officer/:section"
            element={
              <ProtectedRoute allowedRoles={['officer']}>
                <OfficerDashboardPage />
              </ProtectedRoute>
            }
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
  )
}

export default App
