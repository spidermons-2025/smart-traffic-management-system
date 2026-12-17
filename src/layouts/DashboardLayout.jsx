import { useEffect, useRef, useState } from 'react'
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
import appIcon from '../assets/app-icon.jpg'
import { GlobalCommandPalette } from '../components/common/GlobalCommandPalette'
import { LanguageSelector } from '../components/common/LanguageSelector'
import { Badge } from '../components/ui/Badge'
import { useAuth } from '../context/useAuth'
import { useLanguage } from '../context/useLanguage'
import { dashboardDataService } from '../services/dashboardDataService'
import {
  emergencyNotificationService,
  mergeNotificationsWithBroadcasts,
  resolveNotificationTargetPath,
} from '../services/emergencyNotificationService'
import { scrollAfterNotificationOpen } from '../utils/mapLinks'
import { acknowledgeSoundAlert } from '../utils/soundAlertEngine'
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
 * and Citizen portals. Provides collapsible sidebar, Global Command Palette (Ctrl/Cmd+K),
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
  const { t, tLabel } = useLanguage()
  const navigate = useNavigate()

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const headerMenusRef = useRef(null)

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        (notificationsOpen || profileMenuOpen) &&
        headerMenusRef.current &&
        !headerMenusRef.current.contains(event.target)
      ) {
        setNotificationsOpen(false)
        setProfileMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', handleOutsideClick)
    return () => document.removeEventListener('pointerdown', handleOutsideClick)
  }, [notificationsOpen, profileMenuOpen])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setNotificationsOpen(false)
        setProfileMenuOpen(false)
        setCommandPaletteOpen((prev) => !prev)
      } else if (event.key === 'Escape') {
        setNotificationsOpen(false)
        setProfileMenuOpen(false)
        setCommandPaletteOpen(false)
        setMobileDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    let active = true
    const uid = user?.uid || user?.id
    if (!uid) return undefined
    const isStaff = user?.roleKey === 'admin' || user?.roleKey === 'office'
    let userItems = []
    let broadcastItems = []

    const publishMerged = () => {
      if (active) {
        setNotifications(mergeNotificationsWithBroadcasts(broadcastItems, userItems))
      }
    }

    const unsubscribe = emergencyNotificationService.subscribeToUserNotifications(
      uid,
      (list) => {
        userItems = list
        publishMerged()
      },
      () => {
        dashboardDataService
          .getNotifications(user.roleKey, uid)
          .then((list) => {
            userItems = list
            publishMerged()
          })
          .catch(() => {
            userItems = []
            publishMerged()
          })
      }
    )

    const unsubscribeBroadcasts = isStaff
      ? emergencyNotificationService.subscribeToOfficerEmergencyBroadcasts(
          user.roleKey,
          (items) => {
            broadcastItems = items
            publishMerged()
          },
          () => {}
        )
      : () => {}

    return () => {
      active = false
      if (typeof unsubscribe === 'function') unsubscribe()
      if (typeof unsubscribeBroadcasts === 'function') unsubscribeBroadcasts()
    }
  }, [user, notificationRefreshToken])

  const unreadCount = notifications.filter((n) => !n.read).length

  const closePopovers = () => {
    setNotificationsOpen(false)
    setProfileMenuOpen(false)
    setCommandPaletteOpen(false)
  }

  const handleMarkNotificationRead = async (item) => {
    const id = typeof item === 'string' ? item : item?.id
    const destination = resolveNotificationTargetPath(item)
    if (item?.isBroadcast && id) {
      acknowledgeSoundAlert(id)
    } else if (id) {
      try {
        await dashboardDataService.markNotificationRead(id)
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        )
      } catch {
        // Still allow navigation even if marking read fails transiently
      }
    }
    if (destination) {
      setNotificationsOpen(false)
      navigate(destination)
      scrollAfterNotificationOpen(destination, Boolean(item?.isBroadcast))
    }
  }

  const handleMarkAllRead = async () => {
    if (!user) return
    const uid = user.uid || user.id
    const activeBroadcasts = notifications.filter(
      (n) => n.isBroadcast && n.broadcastAlertId
    )
    await dashboardDataService.markAllNotificationsRead(user.roleKey, uid)
    if (activeBroadcasts.length > 0) {
      await Promise.all(
        activeBroadcasts.map((b) => {
          acknowledgeSoundAlert(b.id)
          return emergencyNotificationService
            .acknowledgeOfficerBroadcast(b.broadcastAlertId, uid)
            .catch(() => {})
        })
      )
    }
    setNotifications((prev) =>
      prev
        .filter((n) => !n.isBroadcast)
        .map((n) => ({ ...n, read: true }))
    )
    setNotificationsOpen(false)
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
      {navItems.map((item, idx) => {
        const Icon = item.icon
        const prevGroup = idx > 0 ? navItems[idx - 1]?.sectionGroup : ''
        const showGroupHeader =
          item.sectionGroup &&
          item.sectionGroup !== prevGroup &&
          (!sidebarCollapsed || isMobile)
        return (
          <div key={item.to}>
            {showGroupHeader && (
              <p className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#60A5FA]/85">
                {item.sectionGroup}
              </p>
            )}
            <NavLink
              to={item.to}
              end={item.end}
              onClick={() => {
                if (isMobile) setMobileDrawerOpen(false)
              }}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-gradient-to-r from-[#087BFF]/35 to-[#7047FF]/25 text-[#F4F8FF] border border-[#00E5FF]/40 shadow-[4px_6px_14px_rgba(2,8,24,0.5),inset_0_1.5px_2px_rgba(244,248,255,0.2),inset_0_-3px_6px_rgba(3,10,28,0.45)]'
                    : 'text-[#B8CCF0] hover:bg-white/8 hover:text-[#F4F8FF]',
                  sidebarCollapsed && !isMobile ? 'justify-center px-2' : ''
                )
              }
              title={tLabel(item.label)}
              aria-label={tLabel(item.label)}
            >
              <Icon className="h-4 w-4 shrink-0 text-[#F5A623]" aria-hidden="true" />
              {(!sidebarCollapsed || isMobile) && (
                <span className="flex-1 truncate">{tLabel(item.label)}</span>
              )}
              {(!sidebarCollapsed || isMobile) && item.badge !== undefined && item.badge > 0 && (
                <span className="rounded bg-[#F5A623]/20 px-1.5 py-0.5 text-[11px] font-semibold text-[#F5A623]">
                  {item.badge}
                </span>
              )}
            </NavLink>
          </div>
        )
      })}
    </nav>
  )

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#EEF2F7] text-[#17243A]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col bg-gradient-to-b from-[#0A193C] to-[#061A3A] text-[#F4F8FF] border-r border-[#087BFF]/25 shadow-[8px_0_26px_-8px_rgba(2,8,24,0.42)] transition-all duration-200 shrink-0',
          sidebarCollapsed ? 'w-[76px]' : 'w-[248px]'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 bg-[#0B1423]/40 px-4">
          <Link to="/" className="flex items-center gap-2.5 overflow-hidden">
            <img
              src={appIcon}
              alt="SmartTraffic"
              className="h-8 w-8 shrink-0 rounded-lg"
            />
            {!sidebarCollapsed && (
              <div className="leading-tight truncate">
                <p className="text-sm font-semibold text-white">{tLabel('SmartTraffic')}</p>
                <p className="text-[11px] text-slate-400 truncate">{tLabel(portalLabel)}</p>
              </div>
            )}
          </Link>
        </div>

        {renderNavLinks(false)}

        <div className="border-t border-[#087BFF]/20 bg-[#061A3A]/55 p-3">
          {!sidebarCollapsed ? (
            <div className="clay-dark-tile border border-[#087BFF]/30 bg-[rgba(10,25,60,0.88)] px-3.5 py-2.5 text-[11px] text-[#B8CCF0] space-y-1">
              <p className="font-semibold text-[#00E5FF]">{tLabel('Firebase Spark Connected')}</p>
              <p className="leading-relaxed text-slate-400">
                {tLabel('Firebase Auth & Cloud Firestore active (Storage disabled for Spark).')}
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
                <img src={appIcon} alt="SmartTraffic" className="h-8 w-8 rounded-md" />
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-white">{tLabel('SmartTraffic')}</p>
                  <p className="text-[11px] text-slate-400">{tLabel(portalLabel)}</p>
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
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/80 bg-white/90 backdrop-blur-md px-4 sm:px-6 shadow-[0_6px_20px_-8px_rgba(16,27,45,0.1)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open sidebar navigation"
              className="clay-btn-secondary inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/90 text-[#17243A] lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="clay-btn-secondary hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/90 text-[#64748B] hover:text-[#101B2D] cursor-pointer"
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
                {tLabel('Portal')}
              </Link>
              <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="text-[#64748B] truncate">{tLabel(portalLabel)}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold text-[#101B2D] truncate">
                {tLabel(currentSectionLabel)}
              </span>
            </nav>
          </div>

          {/* Right Controls: Quick Jump Search, Notifications, Profile Menu */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Global Command Palette Trigger (Ctrl+K / Cmd+K) */}
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen(false)
                setProfileMenuOpen(false)
                setCommandPaletteOpen(true)
              }}
              aria-label="Open global command palette"
              className="clay-inset inline-flex h-9 items-center gap-2 px-3 text-xs text-[#64748B] hover:text-[#101B2D] transition-all cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span className="hidden md:inline">{t('cmd.searchPlaceholder', 'Search records & commands…')}</span>
              <kbd className="hidden sm:inline-flex items-center rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                ⌘K
              </kbd>
            </button>

            {/* Multilingual Language Selector (EN / BN / HI) */}
            <LanguageSelector />

            <div ref={headerMenusRef} className="flex items-center gap-2 sm:gap-3">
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
                className="clay-btn-secondary relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/90 text-[#64748B] hover:text-[#101B2D] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F5A623] px-1 text-[10px] font-bold text-[#101B2D]">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="clay-card absolute right-0 mt-2 w-80 max-w-[90vw] z-40 overflow-hidden st-animate-modal">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
                    <p className="text-xs font-semibold text-[#101B2D]">
                      {tLabel('Notifications')} ({unreadCount})
                    </p>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-[#101B2D] hover:underline cursor-pointer"
                      >
                        {tLabel('Mark all read')}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 divide-y divide-[#E2E8F0] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#64748B] text-center">
                        {tLabel('No notifications for this account.')}
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleMarkNotificationRead(item)}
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
                          <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-400">
                            <span>{item.timestamp}</span>
                            {item.targetPath && (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8]">
                                Open
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </span>
                            )}
                          </div>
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
                className="clay-btn-secondary flex items-center gap-2 rounded-xl border border-white/90 px-2.5 py-1.5 cursor-pointer"
              >
                <span className="clay-btn-primary flex h-6 w-6 items-center justify-center rounded-lg text-[11px] font-semibold text-white">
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
                <div className="clay-card absolute right-0 mt-2 w-64 p-2 z-40 st-animate-modal">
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
                        <span>{tLabel('Profile & Settings')}</span>
                      </Link>
                    )}
                    <Link
                      to="/"
                      onClick={closePopovers}
                      className="flex items-center justify-between rounded px-3 py-2 font-medium text-[#17243A] hover:bg-[#F5F7FA]"
                    >
                      <span>{tLabel('Public Portal')}</span>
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
                      {tLabel('Sign Out')}
                    </button>
                  </div>
                </div>
              )}
            </div>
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

      <GlobalCommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        user={user}
      />
    </div>
  )
}
