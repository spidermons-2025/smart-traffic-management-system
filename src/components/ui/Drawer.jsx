import { useEffect } from 'react'
import { X } from 'lucide-react'
import { cn } from '../../utils/cn'

/**
 * Right-hand detail inspection drawer supporting Escape-key close,
 * backdrop click dismissal, and smooth slide transition.
 */
export function Drawer({
  open = false,
  title,
  subtitle,
  icon: Icon,
  headerActions,
  onClose,
  children,
  footer,
  widthClass = 'max-w-2xl',
  titleId = 'smarttraffic-drawer-title',
  bodyClassName = 'p-6',
}) {
  useEffect(() => {
    if (!open || !onClose) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[#0B1423]/60 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          'relative z-10 flex h-full w-full flex-col bg-white shadow-2xl border-l border-[#E2E8F0] st-animate-drawer',
          widthClass
        )}
      >
        <div className="no-print flex items-center justify-between gap-4 border-b border-white/10 bg-[#101B2D] px-6 py-4 text-white">
          <div className="flex items-center gap-3 min-w-0">
            {Icon && (
              <Icon className="h-5 w-5 shrink-0 text-[#F5A623]" aria-hidden="true" />
            )}
            <div className="min-w-0">
              {subtitle && (
                <p className="font-mono text-[11px] font-medium text-[#F5A623] truncate">
                  {subtitle}
                </p>
              )}
              <h2 id={titleId} className="text-base font-semibold truncate">
                {title}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div className={cn('flex-1 overflow-y-auto', bodyClassName)}>{children}</div>
        {footer && (
          <div className="no-print flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F5F7FA] px-6 py-4">
            {footer}
          </div>
        )}
      </aside>
    </div>
  )
}
