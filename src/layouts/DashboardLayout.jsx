import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Shield,
  X,
} from 'lucide-react'
import civicEmblem from '../assets/civic-emblem.svg'
import { Badge } from '../components/ui/Badge'
import { useAuth } from '../context/useAuth'
import { dashboardDataService } from '../services/dashboardDataService'
import { cn } from '../utils/cn'

const DEMO_SWITCH_OPTIONS = [
  { roleKey: 'admin', label: 'Admin Demo' },
  { roleKey: 'officer', label: 'Officer Demo' },
  { roleKey: 'citizen', label: 'Citizen Demo' },
]

function getInitials(name) {
  return String(name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

/**
 * Shared enterprise dashboard shell used across Admin, Traffic Officer, and Citizen roles.
 * Provides collapsible sidebar navigation, breadcrumbs, notification indicator,
 * user profile menu, and development-only demo role switcher.
 */
export function DashboardLayout({
  portalLabel,
  currentSectionLabel,
  navItems = [],
  profilePath,
  onDataReset,
  notificationRefreshToken = 0,
  children,
}) {
  const { user, isFirebaseMode, loginAsDemoRole, logout } = useAuth()
  const navigate = useNavigate()

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const [notifications, setNotifications] = useState([])

  useEffect(() => {
    let active = true
    if (!user) return
    dashboardDataService
      .getNotifications(user.roleKey, user.id)
      .then((list) => {
        if (active) setNotifications(list)
      })
    return () => {
      active = false
    }
  }, [user, notificationRefreshToken])

  const unreadCount = notifications.filter((n) => !n.read).length

  const closePopovers = () => {
    setNotificationsOpen(false)
    setProfileMenuOpen(false)
    setRoleMenuOpen(false)
  }

  const handleMarkNotificationRead = async (id) => {
    await dashboardDataService.markNotificationRead(id)
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    )
  }

  const handleMarkAllRead = async () => {
    if (!user) return
    await dashboardDataService.markAllNotificationsRead(user.roleKey, user.id)
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  const handleRoleSwitch = async (roleKey) => {
    closePopovers()
    const res = await loginAsDemoRole(roleKey)
    if (res.success && res.redirectTo) {
      navigate(res.redirectTo)
    }
  }

  const handleLogout = async () => {
    closePopovers()
    await logout()
    navigate('/login', { replace: true })
  }

  const handleResetDemo = async () => {
    closePopovers()
    await dashboardDataService.resetDemoDatabase()
    onDataReset?.()
  }

  const renderNavLinks = (isMobile = false) => (
    <nav aria-label={`${portalLabel} navigation`} className="flex-1 space-y-1 px-2.5 py-4 overflow-y-auto">
      {navItems.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => {
              if (isMobile) setMobileDrawerOpen(false)
            }}
            className={({ isActive }) =>
              cn(
                'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-all duration-200',
                 isActive
                   ? 'bg-[#2475D0]/20 text-white shadow-sm border-l-[3px] border-[#2475D0]'
                   : 'border-l-[3px] border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-white',
                sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''
              )
            }
            title={sidebarCollapsed && !isMobile ? item.label : undefined}
          >
            <Icon
              className={cn(
                'h-[18px] w-[18px] shrink-0 transition-colors',
                'group-hover:text-white',
                'text-slate-400'
             )}
             aria-hidden="true"
            />
            {(!sidebarCollapsed || isMobile) && (
              <span className="flex-1 truncate">{item.label}</span>
            )}
            {(!sidebarCollapsed || isMobile) && item.badge !== undefined && item.badge > 0 && (
              <span className="rounded bg-[#F5A623]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#F5A623]">
                {item.badge}
              </span>
            )}
          </NavLink>
        )
      })}
    </nav>
  )

  return (
    <div className="flex min-h-screen bg-[#F5F7FA] text-slate-800">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col bg-[#101B2D] text-white border-r border-slate-800 transition-all duration-200 shrink-0',
          sidebarCollapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <img
              src={civicEmblem}
              alt="SmartTraffic"
              className="h-8 w-8 shrink-0 rounded-md"
            />
            {!sidebarCollapsed && (
              <div className="leading-tight truncate">
               <p className="text-sm font-bold tracking-tight text-white">
                 Smart Traffic
              </p>
              <p className="text-[10px] font-medium tracking-wide text-slate-400 truncate">
                ROAD SAFETY PLATFORM
              </p> 
              </div>
            )}
          </Link>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-white/10 p-3">
          {!sidebarCollapsed ? (
            <div className="rounded-md border border-white/10 bg-white/5 px-3 py-2.5 text-[11px] text-slate-300 space-y-1">
              <p className="font-semibold text-[#F5A623]">
                {isFirebaseMode ? 'Firebase Spark Mode' : 'Mock Demo Mode'}
              </p>
              <p className="leading-relaxed text-slate-400">
                {isFirebaseMode
                  ? 'Firebase Auth & Cloud Firestore active (Storage disabled for Spark).'
                  : 'Local mock state only. Not real authentication or live enforcement.'}
              </p>
            </div>
          ) : (
            <div
              className="flex justify-center"
              title={isFirebaseMode ? 'Firebase Spark Mode' : 'Mock Demo Mode'}
            >
              <Shield className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#101B2D] text-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2.5">
                <img src={civicEmblem} alt="SmartTraffic" className="h-8 w-8 rounded-md" />
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-white">SmartTraffic</p>
                  <p className="text-[11px] text-slate-400">{portalLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close sidebar"
                className="rounded p-1.5 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavLinks(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open sidebar navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#101B2D] cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            {/* Breadcrumbs */}
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs sm:text-sm min-w-0">
              <Link
                to="/"
                className="hidden sm:inline text-slate-500 hover:text-[#101B2D] transition-colors"
              >
                Portal
              </Link>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="text-slate-500 truncate">{portalLabel}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-[#101B2D] truncate">
                {currentSectionLabel}
              </span>
            </nav>
          </div>

          {/* Right Controls: Demo Switcher (Mock Only), Notifications, Profile Menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Development-only Demo Role Switcher (hidden in Firebase mode) */}
            {!isFirebaseMode && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setRoleMenuOpen((prev) => !prev)
                    setNotificationsOpen(false)
                    setProfileMenuOpen(false)
                  }}
                  aria-expanded={roleMenuOpen}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#F5A623]/50 bg-[#FEF3D9]/60 px-2.5 py-1.5 text-xs font-semibold text-[#7A4D00] hover:bg-[#FEF3D9] cursor-pointer"
                >
                  <span className="hidden sm:inline">Demo Role:</span>
                  <span>
                    {user?.roleKey === 'admin'
                      ? 'Admin'
                      : user?.roleKey === 'officer'
                        ? 'Officer'
                        : 'Citizen'}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {roleMenuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg z-40">
                    <div className="px-2.5 py-1.5 border-b border-slate-100">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Dev Demo Switcher
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Simulated preview only
                      </p>
                    </div>
                    <div className="py-1 space-y-0.5">
                      {DEMO_SWITCH_OPTIONS.map((opt) => {
                        const active = user?.roleKey === opt.roleKey
                        return (
                          <button
                            key={opt.roleKey}
                            type="button"
                            onClick={() => handleRoleSwitch(opt.roleKey)}
                            className={cn(
                              'flex w-full items-center justify-between rounded px-2.5 py-2 text-xs font-medium cursor-pointer',
                              active
                                ? 'bg-[#101B2D] text-white'
                                : 'text-slate-700 hover:bg-slate-100'
                            )}
                          >
                            <span>{opt.label}</span>
                            {active && <span className="text-[#F5A623]">Active</span>}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev)
                  setProfileMenuOpen(false)
                  setRoleMenuOpen(false)
                }}
                aria-label="Open notifications"
                aria-expanded={notificationsOpen}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-[#101B2D] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F5A623] px-1 text-[10px] font-bold text-[#101B2D]">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-lg border border-slate-200 bg-white shadow-lg z-40">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <p className="text-xs font-semibold text-[#101B2D]">
                      Notifications ({unreadCount} unread)
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-[#101B2D] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        No notifications for this account.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleMarkNotificationRead(item.id)}
                          className={cn(
                            'w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer',
                            !item.read ? 'bg-[#FEF3D9]/30' : ''
                          )}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-[#101B2D]">
                              {item.title}
                            </p>
                            {!item.read && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#F5A623]" />
                            )}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600">
                            {item.message}
                          </p>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {item.timestamp}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev)
                  setNotificationsOpen(false)
                  setRoleMenuOpen(false)
                }}
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded bg-[#101B2D] text-[11px] font-semibold text-white">
                  {getInitials(user?.fullName)}
                </span>
                <span className="hidden md:block text-left leading-tight">
                  <span className="block text-xs font-semibold text-[#101B2D] max-w-[120px] truncate">
                    {user?.fullName}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-lg z-40">
                  <div className="border-b border-slate-100 px-3 py-2.5 space-y-1">
                    <p className="text-sm font-semibold text-[#101B2D] truncate">
                      {user?.fullName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                    <Badge variant="navy">{user?.role}</Badge>
                  </div>
                  <div className="py-1.5 space-y-0.5 text-xs">
                    {profilePath && (
                      <Link
                        to={profilePath}
                        onClick={closePopovers}
                        className="flex items-center justify-between rounded px-3 py-2 font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <span>Profile &amp; Settings</span>
                      </Link>
                    )}
                    <Link
                      to="/"
                      onClick={closePopovers}
                      className="flex items-center justify-between rounded px-3 py-2 font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <span>Public Landing Site</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                    {!isFirebaseMode && (
                      <button
                        type="button"
                        onClick={handleResetDemo}
                        className="flex w-full items-center justify-between rounded px-3 py-2 font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <span>Reset Mock Demo Data</span>
                        <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
                      </button>
                    )}
                  </div>
                  <div className="border-t border-slate-100 pt-1.5">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
