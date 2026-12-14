import { useCallback, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { cn } from '../utils/cn'
import { ToastContext } from './useToast'

const TOAST_STYLES = {
  success: {
    container: 'border-emerald-200 bg-white text-[#17243A]',
    accent: 'bg-emerald-600',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600',
  },
  error: {
    container: 'border-red-200 bg-white text-[#17243A]',
    accent: 'bg-red-600',
    icon: AlertCircle,
    iconColor: 'text-red-600',
  },
  warning: {
    container: 'border-[#F5A623]/50 bg-white text-[#17243A]',
    accent: 'bg-[#F5A623]',
    icon: AlertCircle,
    iconColor: 'text-[#D98D12]',
  },
  info: {
    container: 'border-[#E2E8F0] bg-white text-[#17243A]',
    accent: 'bg-[#101B2D]',
    icon: Info,
    iconColor: 'text-[#101B2D]',
  },
}

/**
 * Lightweight, restrained Toast Notification Provider supporting automatic dismissal,
 * manual close, and accessible status announcements.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const pushToast = useCallback(
    ({ title, message, type = 'info', durationMs = 4200 }) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }])
      if (durationMs > 0) {
        setTimeout(() => {
          dismissToast(id)
        }, durationMs)
      }
      return id
    },
    [dismissToast]
  )

  return (
    <ToastContext.Provider value={{ pushToast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        aria-label="System notifications"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const style = TOAST_STYLES[t.type] || TOAST_STYLES.info
          const Icon = style.icon
          return (
            <div
              key={t.id}
              role={t.type === 'error' ? 'alert' : 'status'}
              className={cn(
                'pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl border p-3.5 shadow-lg st-animate-modal',
                style.container
              )}
            >
              <span className={cn('absolute inset-y-0 left-0 w-1', style.accent)} />
              <Icon
                className={cn('mt-0.5 ml-1 h-4 w-4 shrink-0', style.iconColor)}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                {t.title && <p className="font-semibold text-[#101B2D]">{t.title}</p>}
                {t.message && <p className="leading-relaxed text-[#64748B]">{t.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
