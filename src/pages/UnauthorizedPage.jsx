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
 * Shown when an authenticated demo user attempts to open a dashboard route
 * belonging to a different role. Includes demo role switching for testing.
 */
export function UnauthorizedPage({ requiredRoles = [] }) {
  const { user, dashboardPath, loginAsDemoRole, logout } = useAuth()
  const navigate = useNavigate()

  const requiredLabel =
    requiredRoles.map((r) => ROLE_LABELS[r] || r).join(' or ') || 'Authorized Role'

  const handleSwitchRole = async (roleKey) => {
    const res = await loginAsDemoRole(roleKey)
    if (res.success && res.redirectTo) {
      navigate(res.redirectTo, { replace: true })
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <MainLayout>
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="rounded-lg border border-slate-200 bg-white p-8 shadow-xs space-y-6">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-red-50 border border-red-200 text-red-700">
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
              <p className="text-sm leading-relaxed text-slate-600">
                This route requires <strong>{requiredLabel}</strong> permissions. Your
                current simulated session is signed in as{' '}
                <strong>{user?.fullName || 'Guest'}</strong> ({user?.role || 'None'}).
              </p>
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Development-Only Demo Role Switcher
            </p>
            <p className="text-xs text-slate-600">
              To preview another department in this Phase 2 demonstration, switch demo
              roles below (simulated locally; not secure authentication):
            </p>
            <div className="flex flex-wrap gap-2">
              {['admin', 'officer', 'citizen'].map((roleKey) => (
                <Button
                  key={roleKey}
                  type="button"
                  variant={requiredRoles.includes(roleKey) ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => handleSwitchRole(roleKey)}
                >
                  Switch to {ROLE_LABELS[roleKey]} Demo
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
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
