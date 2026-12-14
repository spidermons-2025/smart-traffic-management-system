import { useNavigate } from 'react-router-dom'
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useAuth } from '../context/useAuth'
import { MainLayout } from '../layouts/MainLayout'

const ROLE_LABELS = {
  admin: 'Administrator',
  officer: 'Traffic Officer',
  citizen: 'Citizen',
}

/**
 * Shown when an authenticated user attempts to open a dashboard route
 * outside their authorized Firestore role.
 */
export function UnauthorizedPage({ requiredRoles = [] }) {
  const { user, dashboardPath, logout } = useAuth()
  const navigate = useNavigate()

  const requiredLabel =
    requiredRoles.map((r) => ROLE_LABELS[r] || r).join(' or ') || 'Authorized Role'

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <MainLayout>
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 shadow-xs space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-red-50 border border-red-200 text-red-700">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="amber">403 — Role Access Restricted</Badge>
                {user && <Badge variant="neutral">Current Role: {user.role}</Badge>}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#101B2D]">
                Unauthorized Dashboard Access
              </h1>
              <p className="text-sm leading-relaxed text-[#64748B]">
                This route requires <strong>{requiredLabel}</strong> permissions. Your
                signed-in profile is <strong>{user?.fullName || 'Guest'}</strong> (
                {user?.role || 'None'}).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
            <Button to={dashboardPath} variant="primary" size="md">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Return to My Dashboard
            </Button>
            <Button type="button" variant="ghost" size="md" onClick={handleLogout}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </Button>
          </div>
        </div>
      </section>
    </MainLayout>
  )
}
