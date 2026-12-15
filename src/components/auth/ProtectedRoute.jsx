import { lazy, Suspense } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'

const UnauthorizedPage = lazy(() =>
  import('../../pages/UnauthorizedPage').then((m) => ({
    default: m.UnauthorizedPage,
  }))
)

/**
 * Role-based route guard supporting Firebase Auth session restoration
 * and strict role enforcement across Admin, Officer, and Citizen dashboards.
 */
export function ProtectedRoute({ allowedRoles = [], children }) {
  const { isAuthenticated, user, authLoading } = useAuth()
  const location = useLocation()

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-6">
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-5 text-center shadow-xs space-y-2">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#101B2D] border-t-[#F5A623]" />
          <p className="text-sm font-semibold text-[#101B2D]">
            Verifying portal session...
          </p>
          <p className="text-xs text-slate-500">
            Checking authentication and Firestore role profile
          </p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.roleKey)) {
    return (
      <Suspense fallback={null}>
        <UnauthorizedPage requiredRoles={allowedRoles} />
      </Suspense>
    )
  }

  return children
}
