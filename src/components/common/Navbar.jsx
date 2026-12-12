import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import { platformService } from '../../services/platformService'
import { cn } from '../../utils/cn'
import { Button } from '../ui/Button'
import { BrandLogo } from './BrandLogo'

/**
 * Consistent top navigation bar with responsive mobile drawer.
 * Shows Login / Get Started for guests and Dashboard / Sign Out for authenticated demo users.
 */
export function Navbar() {
  const [openForLocation, setOpenForLocation] = useState(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { isAuthenticated, user, dashboardPath, logout } = useAuth()
  const navItems = platformService.getNavigationItems()
  const locationKey = `${location.pathname}${location.hash}`
  const mobileMenuOpen = openForLocation === locationKey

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
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo variant="dark" />

        {/* Desktop navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1">
          {navItems.map((item) => {
            const active = isNavItemActive(item.to)
            return (
              <Link
                key={item.label}
                to={item.to}
                className={cn(
                  'rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150',
                  active
                    ? 'bg-slate-100 text-[#101B2D]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#101B2D]'
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Desktop action buttons */}
        <div className="hidden md:flex items-center gap-2.5">
          {isAuthenticated && user ? (
            <>
              <Button to={dashboardPath} variant="primary" size="sm">
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                {user.roleKey === 'admin'
                  ? 'Admin Dashboard'
                  : user.roleKey === 'officer'
                    ? 'Officer Dashboard'
                    : 'Citizen Dashboard'}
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
              <Button to="/register" variant="primary" size="sm">
                Get Started
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={toggleMobileMenu}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-menu"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 md:hidden cursor-pointer"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-navigation-menu"
          className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 md:hidden"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col space-y-1">
            {navItems.map((item) => {
              const active = isNavItemActive(item.to)
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className={cn(
                    'rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-slate-100 text-[#101B2D]'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-[#101B2D]'
                  )}
                >
                  {item.label}
                </Link>
              )
            })}
            <Link
              to="/platform"
              className={cn(
                'rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                location.pathname === '/platform'
                  ? 'bg-slate-100 text-[#101B2D]'
                  : 'text-slate-700 hover:bg-slate-50 hover:text-[#101B2D]'
              )}
            >
              Platform Information
            </Link>
          </nav>

          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-4">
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
                <Button to="/register" variant="primary" size="md" className="w-full">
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
