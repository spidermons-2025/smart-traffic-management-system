import { AlertCircle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'

const ALERT_STYLES = {
  info: {
    container: 'bg-slate-50 border-slate-300 text-slate-800',
    icon: Info,
    iconColor: 'text-[#101B2D]',
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    icon: CheckCircle2,
    iconColor: 'text-emerald-700',
  },
  error: {
    container: 'bg-red-50 border-red-200 text-red-900',
    icon: AlertCircle,
    iconColor: 'text-red-700',
  },
  warning: {
    container: 'bg-[#FEF3D9]/70 border-[#F5A623]/50 text-[#7A4D00]',
    icon: AlertCircle,
    iconColor: 'text-[#B87400]',
  },
}

/**
 * Structured inline alert banner for validation, simulation notices, and feedback.
 */
export function Alert({ variant = 'info', title, children, className }) {
  const { tLabel } = useLanguage()
  const config = ALERT_STYLES[variant] || ALERT_STYLES.info
  const Icon = config.icon

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'clay-tile flex items-start gap-3 border px-4 py-3 text-sm',
        config.container,
        className
      )}
    >
      <Icon className={cn('h-4 w-4 shrink-0 mt-0.5', config.iconColor)} aria-hidden="true" />
      <div className="space-y-0.5 leading-relaxed">
        {title && (
          <p className="font-semibold">
            {typeof title === 'string' ? tLabel(title) : title}
          </p>
        )}
        <div className="text-xs sm:text-sm opacity-95">{children}</div>
      </div>
    </div>
  )
}
