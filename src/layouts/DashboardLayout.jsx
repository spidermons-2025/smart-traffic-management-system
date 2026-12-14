import { useEffect, useMemo, useRef, useState } from 'react'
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
  Search,
  Shield,
  X,
} from 'lucide-react'
import civicEmblem from '../assets/civic-emblem.svg'
import { Badge } from '../components/ui/Badge'
import { useAuth } from '../context/useAuth'
import { dashboardDataService } from '../services/dashboardDataService'
import { cn } from '../utils/cn'

function getInitials(name) {
  return String(name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

/**
 * Shared SmartTraffic enterprise dashboard shell used across Admin, Traffic Officer,
 * and Citizen portals. Provides collapsible sidebar, quick-jump topbar search,
 * breadcrumbs, notifications drawer, and account profile menu.
 */
export function DashboardLayout({
  portalLabel,
  currentSectionLabel,
  navItems = [],
  profilePath,
  notificationRefreshToken = 0,
  children,
}) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const searchInputRef = useRef(null)

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [topbarSearch, setTopbarSearch] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifications, setNotifications] = useState([])

  const quickJumpMatches = useMemo(() => {
    const q = topbarSearch.trim().toLowerCase()
    if (!q) return navItems.slice(0, 5)
    return navItems.filter((item) => item.label.toLowerCase().includes(q))
  }, [navItems, topbarSearch])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
        setSearchFocused(true)
      } else if (event.key === 'Escape') {
        setNotificationsOpen(false)
        setProfileMenuOpen(false)
        setSearchFocused(false)
        setMobileDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    let active = true
    if (!user) return undefined
    dashboardDataService
      .getNotifications(user.roleKey, user.id)
      .then((list) => {
        if (active) setNotifications(list)
      })
      .catch(() => {
        if (active) setNotifications([])
      })
    return () => {
      active = false
    }
  }, [user, notificationRefreshToken])

  const unreadCount = notifications.filter((n) => !n.read).length

  const closePopovers = () => {
    setNotificationsOpen(false)
    setProfileMenuOpen(false)
    setSearchFocused(false)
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

  const handleLogout = async () => {
    closePopovers()
    await logout()
    navigate('/login', { replace: true })
  }

  const renderNavLinks = (isMobile = false) => (
    <nav
      aria-label={`${portalLabel} navigation`}
      className="flex-1 space-y-1 px-2.5 py-4 overflow-y-auto"
    >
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
                'flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-white/12 text-white border-l-2 border-[#F5A623]'
                  : 'text-slate-300 hover:bg-white/6 hover:text-white',
                sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''
              )
            }
            title={sidebarCollapsed && !isMobile ? item.label : undefined}
          >
            <Icon className="h-4 w-4 shrink-0 text-[#F5A623]" aria-hidden="true" />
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
    <div className="flex min-h-screen bg-[#F5F7FA] text-[#17243A]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col bg-[#101B2D] text-white border-r border-[#0B1423] transition-all duration-200 shrink-0',
          sidebarCollapsed ? 'w-[76px]' : 'w-[248px]'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 bg-[#0B1423]/40 px-4">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <img
              src={civicEmblem}
              alt="SmartTraffic"
              className="h-8 w-8 shrink-0 rounded-lg"
            />
            {!sidebarCollapsed && (
              <div className="leading-tight truncate">
                <p className="text-sm font-semibold text-white">SmartTraffic</p>
                <p className="text-[11px] text-slate-400 truncate">{portalLabel}</p>
              </div>
            )}
          </Link>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-white/10 bg-[#0B1423]/30 p-3">
          {!sidebarCollapsed ? (
            <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-[11px] text-slate-300 space-y-1">
              <p className="font-semibold text-[#F5A623]">Firebase Spark Connected</p>
              <p className="leading-relaxed text-slate-400">
                Firebase Auth &amp; Cloud Firestore active (Storage disabled for Spark).
              </p>
            </div>
          ) : (
            <div className="flex justify-center" title="Firebase Spark Mode">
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
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open sidebar navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] text-[#17243A] hover:bg-[#F5F7FA] lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#101B2D] cursor-pointer"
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
                className="hidden sm:inline text-[#64748B] hover:text-[#101B2D] transition-colors"
              >
                Portal
              </Link>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="text-[#64748B] truncate">{portalLabel}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-[#101B2D] truncate">
                {currentSectionLabel}
              </span>
            </nav>
          </div>

          {/* Right Controls: Quick Jump Search, Notifications, Profile Menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Topbar Quick Navigation Search */}
            <div className="relative hidden md:block">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  aria-label="Quick jump to dashboard section"
                  placeholder="Jump to section… (⌘K)"
                  value={topbarSearch}
                  onFocus={() => {
                    setSearchFocused(true)
                    setNotificationsOpen(false)
                    setProfileMenuOpen(false)
                  }}
                  onChange={(e) => {
                    setTopbarSearch(e.target.value)
                    setSearchFocused(true)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && quickJumpMatches.length > 0) {
                      e.preventDefault()
                      navigate(quickJumpMatches[0].to)
                      setTopbarSearch('')
                      setSearchFocused(false)
                      searchInputRef.current?.blur()
                    }
                  }}
                  className="h-9 w-48 xl:w-64 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] pl-8 pr-3 text-xs text-[#17243A] placeholder:text-[#64748B] transition-all focus:bg-white focus:border-[#101B2D] focus:outline-none focus:ring-2 focus:ring-[#101B2D]/15"
                />
              </div>

              {searchFocused && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-xl z-40 st-animate-modal">
                  <div className="px-2.5 py-1.5 border-b border-[#E2E8F0] flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Quick Navigation
                    </span>
                    <button
                      type="button"
                      onClick={() => setSearchFocused(false)}
                      className="text-[11px] text-[#64748B] hover:text-[#101B2D] cursor-pointer"
                    >
                      Esc
                    </button>
                  </div>
                  <div className="py-1 max-h-60 overflow-y-auto space-y-0.5">
                    {quickJumpMatches.length === 0 ? (
                      <p className="px-3 py-2.5 text-xs text-[#64748B]">
                        No matching sections in {portalLabel}.
                      </p>
                    ) : (
                      quickJumpMatches.map((item) => {
                        const ItemIcon = item.icon
                        return (
                          <button
                            key={item.to}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              navigate(item.to)
                              setTopbarSearch('')
                              setSearchFocused(false)
                            }}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#17243A] hover:bg-[#F5F7FA] cursor-pointer"
                          >
                            {ItemIcon && (
                              <ItemIcon className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                            )}
                            <span className="truncate">{item.label}</span>
                          </button>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((prev) => !prev)
                  setProfileMenuOpen(false)
                }}
                aria-label="Open notifications"
                aria-expanded={notificationsOpen}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#101B2D] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F5A623] px-1 text-[10px] font-bold text-[#101B2D]">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-[#E2E8F0] bg-white shadow-xl z-40 st-animate-modal">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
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
                  <div className="max-h-72 divide-y divide-[#E2E8F0] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B] text-center">
                        No notifications for this account.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleMarkNotificationRead(item.id)}
                          className={cn(
                            'w-full px-4 py-3 text-left transition-colors hover:bg-[#F5F7FA] cursor-pointer',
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
                          <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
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
                }}
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 hover:bg-[#F5F7FA] cursor-pointer"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded bg-[#101B2D] text-[11px] font-semibold text-white">
                  {getInitials(user?.fullName)}
                </span>
                <span className="hidden md:block text-left leading-tight">
                  <span className="block text-xs font-semibold text-[#101B2D] max-w-[120px] truncate">
                    {user?.fullName}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" aria-hidden="true" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xl z-40 st-animate-modal">
                  <div className="border-b border-[#E2E8F0] px-3 py-2.5 space-y-1">
                    <p className="text-sm font-semibold text-[#101B2D] truncate">
                      {user?.fullName}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">{user?.email}</p>
                    <Badge variant="navy">{user?.role}</Badge>
                  </div>
                  <div className="py-1.5 space-y-0.5 text-xs">
                    {profilePath && (
                      <Link
                        to={profilePath}
                        onClick={closePopovers}
                        className="flex items-center justify-between rounded px-3 py-2 font-medium text-[#17243A] hover:bg-[#F5F7FA]"
                      >
                        <span>Profile &amp; Settings</span>
                      </Link>
                    )}
                    <Link
                      to="/"
                      onClick={closePopovers}
                      className="flex items-center justify-between rounded px-3 py-2 font-medium text-[#17243A] hover:bg-[#F5F7FA]"
                    >
                      <span>Public Portal</span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                    </Link>
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-1.5">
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
          <div
            key={currentSectionLabel}
            className="mx-auto max-w-[1440px] space-y-6 st-animate-page"
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
