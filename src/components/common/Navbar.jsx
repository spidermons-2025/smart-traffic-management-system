import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import { hasValidFirebaseConfig } from '../../firebase/firebaseConfig'
import { platformService } from '../../services/platformService'
import { cn } from '../../utils/cn'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { BrandLogo } from './BrandLogo'

/**
 * Primary SmartTraffic navigation bar displaying Firebase connection readiness
 * and role-aware actions.
 */
export function Navbar() {
  const [openForLocation, setOpenForLocation] = useState(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { isAuthenticated, user, dashboardPath, logout } = useAuth()
  const navItems = platformService.getNavigationItems()
  const locationKey = `${location.pathname}${location.hash}`
  const mobileMenuOpen = openForLocation === locationKey
  const configured = hasValidFirebaseConfig()

  const toggleMobileMenu = () => {
    setOpenForLocation((prev) => (prev === locationKey ? null : locationKey))
  }

  const handleLogout = async () => {
    await logout()
    setOpenForLocation(null)
    navigate('/login')
  }

  const isNavItemActive = (to) => {
    if (to === '/') {
      return location.pathname === '/' && !location.hash
    }
    if (to.startsWith('/#')) {
      const targetHash = to.slice(1)
      return location.pathname === '/' && location.hash === targetHash
    }
    return location.pathname === to
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/80 bg-white/90 backdrop-blur-md shadow-[0_6px_22px_-8px_rgba(16,27,45,0.12)]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 lg:gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <BrandLogo variant="dark" />
          <Badge
            variant={configured ? 'emerald' : 'amber'}
            className="hidden lg:inline-flex"
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                configured ? 'bg-emerald-600' : 'bg-[#D98D12]'
              )}
              aria-hidden="true"
            />
            {configured ? 'Firebase Ready' : 'Setup Pending'}
          </Badge>
        </div>

        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-0 lg:gap-1">
          {navItems.map((item) => {
            const active = isNavItemActive(item.to)
            return (
              <Link
                key={item.label}
                to={item.to}
                className={cn(
                  'whitespace-nowrap rounded-xl px-1.5 lg:px-3 py-2 text-xs lg:text-sm font-medium transition-all duration-150',
                  active
                    ? 'clay-btn-secondary text-[#101B2D] font-semibold'
                    : 'text-[#64748B] hover:bg-white/75 hover:text-[#101B2D]'
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="hidden md:flex items-center gap-1.5 lg:gap-2.5">
          {isAuthenticated && user ? (
            <>
              <Button to={dashboardPath} variant="primary" size="sm">
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                {user.roleKey === 'admin'
                  ? 'Admin Console'
                  : user.roleKey === 'office'
                    ? 'Official Workspace'
                    : 'Citizen Portal'}
              </Button>
              <Button type="button" onClick={handleLogout} variant="ghost" size="sm">
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out
              </Button>
            </>
          ) : (
            <>
              <Button
                to="/login"
                variant={location.pathname === '/login' ? 'secondary' : 'ghost'}
                size="sm"
              >
                Login
              </Button>
              <Button to="/login?mode=register" variant="primary" size="sm" className="whitespace-nowrap">
                Get Started
              </Button>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={toggleMobileMenu}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-menu"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#17243A] hover:bg-[#F5F7FA] md:hidden cursor-pointer"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileMenuOpen && (
        <div
          id="mobile-navigation-menu"
          className="border-t border-[#E2E8F0] bg-white px-4 pb-5 pt-3 md:hidden"
        >
          <div className="mb-3 flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
            <span className="text-xs font-medium text-[#64748B]">Firebase Status</span>
            <Badge variant={configured ? 'emerald' : 'amber'}>
              {configured ? 'Firebase Configured' : 'Env Setup Required'}
            </Badge>
          </div>
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {navItems.map((item) => {
              const active = isNavItemActive(item.to)
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={cn(
                    'rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-[#F5F7FA] text-[#101B2D] font-semibold'
                      : 'text-[#17243A] hover:bg-[#F5F7FA]'
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
            <Link
              to="/platform"
              className={cn(
                'rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                location.pathname === '/platform'
                  ? 'bg-[#F5F7FA] text-[#101B2D] font-semibold'
                  : 'text-[#17243A] hover:bg-[#F5F7FA]'
              )}
            >
              Platform Architecture
            </Link>
          </nav>

          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#E2E8F0] pt-4">
            {isAuthenticated && user ? (
              <>
                <Button to={dashboardPath} variant="primary" size="md" className="w-full">
                  Dashboard
                </Button>
                <Button
                  type="button"
                  onClick={handleLogout}
                  variant="secondary"
                  size="md"
                  className="w-full"
                >
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Button to="/login" variant="secondary" size="md" className="w-full">
                  Login
                </Button>
                <Button to="/login?mode=register" variant="primary" size="md" className="w-full">
                  Get Started
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
