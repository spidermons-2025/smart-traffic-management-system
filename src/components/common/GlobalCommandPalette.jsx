import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Car,
  Clock,
  Command,
  FileText,
  History,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrafficCone,
  Users,
  X,
} from 'lucide-react'
import { globalSearchService } from '../../services/globalSearchService'
import { useLanguage } from '../../context/useLanguage'
import { Badge } from '../ui/Badge'

const RECENT_LIMIT = 5

function getRecentStorageKey(user) {
  return `st_cmd_recent_${user?.roleKey || 'anon'}_${user?.uid || user?.id || 'guest'}`
}

function loadRecentActions(user) {
  try {
    const raw = window.localStorage.getItem(getRecentStorageKey(user))
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed.slice(0, RECENT_LIMIT) : []
  } catch {
    return []
  }
}

function saveRecentAction(user, item) {
  try {
    const existing = loadRecentActions(user).filter((r) => r.id !== item.id)
    const next = [
      { id: item.id, label: item.label, path: item.path, category: item.category },
      ...existing,
    ].slice(0, RECENT_LIMIT)
    window.localStorage.setItem(getRecentStorageKey(user), JSON.stringify(next))
    return next
  } catch {
    return []
  }
}

function getCategoryIcon(category) {
  switch (category) {
    case 'Vehicles':
      return Car
    case 'Violations':
      return ShieldAlert
    case 'Challans':
      return FileText
    case 'Incidents':
      return AlertTriangle
    case 'Junctions':
      return TrafficCone
    case 'Officers':
      return ShieldCheck
    case 'Citizens':
      return Users
    case 'Recent':
      return History
    default:
      return ArrowRight
  }
}

function CommandPaletteDialog({ onClose, user }) {
  const navigate = useNavigate()
  const { tLabel } = useLanguage()
  const inputRef = useRef(null)

  const [query, setQuery] = useState('')
  const [searchState, setSearchState] = useState({
    query: '',
    loading: false,
    groups: [],
  })
  const [recentItems, setRecentItems] = useState(() => loadRecentActions(user))
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus()
    }, 25)
    return () => window.clearTimeout(focusTimer)
  }, [])

  // Debounced role-scoped search only when query is non-empty
  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed || !user) return undefined
    let active = true

    const timer = window.setTimeout(() => {
      setSearchState((prev) => ({ ...prev, query: trimmed, loading: true }))
      globalSearchService
        .search(trimmed, user)
        .then((res) => {
          if (!active) return
          setSearchState({
            query: trimmed,
            loading: false,
            groups: res.groups || [],
          })
          setActiveIndex(0)
        })
        .catch(() => {
          if (!active) return
          setSearchState({ query: trimmed, loading: false, groups: [] })
        })
    }, 220)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query, user])

  const trimmedQuery = query.trim()
  const isSearching =
    Boolean(trimmedQuery) &&
    (searchState.loading || searchState.query !== trimmedQuery)

  const indexedGroups = useMemo(() => {
    const rawGroups = trimmedQuery
      ? searchState.query === trimmedQuery
        ? searchState.groups
        : []
      : [
          ...(recentItems.length > 0
            ? [
                {
                  key: 'recent',
                  label: 'Recent Actions',
                  items: recentItems.map((r) => ({ ...r, category: 'Recent' })),
                },
              ]
            : []),
          {
            key: 'quickActions',
            label: 'Suggested Commands',
            items: globalSearchService
              .getAuthorizedQuickActions(user?.roleKey)
              .slice(0, 8),
          },
        ]

    let offset = 0
    return rawGroups.map((group) => {
      const itemsWithIndex = group.items.map((item) => {
        const flatIndex = offset
        offset += 1
        return { ...item, flatIndex }
      })
      return { ...group, items: itemsWithIndex }
    })
  }, [trimmedQuery, searchState, recentItems, user?.roleKey])

  const flatItems = useMemo(
    () => indexedGroups.flatMap((g) => g.items),
    [indexedGroups]
  )

  const safeActiveIndex =
    flatItems.length === 0 ? 0 : Math.min(activeIndex, flatItems.length - 1)

  const handleSelectItem = (item) => {
    if (!item?.path) return
    const updated = saveRecentAction(user, item)
    setRecentItems(updated)
    setQuery('')
    onClose?.()
    navigate(item.path)
  }

  const handleClearRecent = () => {
    try {
      window.localStorage.removeItem(getRecentStorageKey(user))
    } catch {
      // ignore
    }
    setRecentItems([])
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose?.()
      return
    }
    if (flatItems.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % flatItems.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const selected = flatItems[safeActiveIndex] || flatItems[0]
      if (selected) handleSelectItem(selected)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-xs px-4 pt-[10vh]"
      role="dialog"
      aria-modal="true"
      aria-label="SmartTraffic Global Command Palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#20C6D7]/30 bg-white shadow-2xl st-animate-modal"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input Header */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3.5">
          {isSearching ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#20C6D7]" aria-hidden="true" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          )}
          <input
            ref={inputRef}
            id="global-command-palette-input"
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder={tLabel('Search vehicles, challans, incidents, junctions, or jump to a command...')}
            aria-label="Search SmartTraffic records and commands"
            className="flex-1 bg-transparent text-sm text-[#101B32] placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setActiveIndex(0)
                inputRef.current?.focus()
              }}
              aria-label="Clear search query"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
            ESC
          </kbd>
        </div>

        {/* Results Body */}
        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {indexedGroups.length === 0 && !isSearching ? (
            <div className="py-10 px-4 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#17243A]">
                {tLabel('No authorized records or commands match')} &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-slate-500">
                {tLabel('Search results are strictly scoped to your account role permissions.')}
              </p>
            </div>
          ) : (
            indexedGroups.map((group) => (
              <div key={group.key} className="space-y-1">
                <div className="flex items-center justify-between px-3 py-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {tLabel(group.label)}
                  </span>
                  {group.key === 'recent' && (
                    <button
                      type="button"
                      onClick={handleClearRecent}
                      className="text-[11px] font-medium text-slate-400 hover:text-[#101B2D] cursor-pointer"
                    >
                      {tLabel('Clear recent')}
                    </button>
                  )}
                </div>

                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isSelected = item.flatIndex === safeActiveIndex
                    const Icon = getCategoryIcon(item.category)
                    return (
                      <button
                        key={`${group.key}-${item.id}`}
                        type="button"
                        onMouseEnter={() => setActiveIndex(item.flatIndex)}
                        onClick={() => handleSelectItem(item)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#101B32] text-white'
                            : 'text-[#17243A] hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              isSelected
                                ? 'bg-white/15 text-[#FFB547]'
                                : 'bg-slate-100 text-[#101B32]'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">
                              {tLabel(item.label)}
                            </p>
                            {item.subtitle && (
                              <p
                                className={`truncate text-[11px] ${
                                  isSelected ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        {item.badge && (
                          <Badge
                            variant={isSelected ? 'darkCyan' : 'neutral'}
                            className="shrink-0 text-[10px]"
                          >
                            {item.badge}
                          </Badge>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Shortcut Hints */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px]">↑↓</kbd>
              {tLabel('Navigate')}
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-300 bg-white px-1 font-mono text-[10px]">↵</kbd>
              {tLabel('Open')}
            </span>
            <span className="inline-flex items-center gap-1">
              <Command className="h-3 w-3" aria-hidden="true" />K / Ctrl+K
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {tLabel('Permission-Scoped')} ({user?.role || 'User'})
          </span>
        </div>
      </div>
    </div>
  )
}

/**
 * Global Command Palette (Ctrl+K / Cmd+K) supporting role-scoped record search,
 * authorized quick actions, recent history, and full keyboard navigation.
 */
export function GlobalCommandPalette({ open, onClose, user }) {
  if (!open) return null
  return <CommandPaletteDialog onClose={onClose} user={user} />
}
