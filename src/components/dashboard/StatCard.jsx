import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'

const ACCENT_MAP = {
  navy: 'bg-[#101B2D] text-white',
  amber: 'bg-[#FEF3D9] text-[#8F5A00] border border-[#F5A623]/40',
  emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  slate: 'bg-[#F5F7FA] text-[#17243A] border border-[#E2E8F0]',
  red: 'bg-red-50 text-red-700 border border-red-200',
}

/**
 * Standardized KPI metric card built on the 8-point SmartTraffic grid.
 */
export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'slate',
  onClick,
  className,
}) {
  const { tLabel } = useLanguage()
  const interactive = typeof onClick === 'function'
  const Component = interactive ? 'button' : 'div'

  return (
    <Component
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'clay-card p-5 text-left',
        interactive
          ? 'clay-card-interactive cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#101B2D]'
          : '',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B] leading-snug">
            {typeof label === 'string' ? tLabel(label) : label}
          </p>
          <p className="text-2xl font-bold tracking-tight text-[#101B2D]">
            {value}
          </p>
        </div>
        {Icon && (
          <div
            className={cn(
              'clay-tile flex h-11 w-11 shrink-0 items-center justify-center',
              ACCENT_MAP[accent] || ACCENT_MAP.slate
            )}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
      {subtext && (
        <p className="mt-2.5 text-xs leading-relaxed text-[#64748B]">
          {typeof subtext === 'string' ? tLabel(subtext) : subtext}
        </p>
      )}
    </Component>
  )
}
