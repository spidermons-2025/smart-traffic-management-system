import { cn } from '../../utils/cn'

const ACCENT_MAP = {
  navy: 'bg-[#101B2D] text-white',
  amber: 'bg-[#FEF3D9] text-[#8F5A00] border border-[#F5A623]/40',
  emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  slate: 'bg-slate-100 text-[#101B2D] border border-slate-200',
}

/**
 * Standardized KPI metric card used across Admin, Officer, and Citizen dashboards.
 */
export function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'slate',
  className,
}) {
  return (
    <div
      className={cn(
        'rounded-lg border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300',
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="text-2xl font-bold tracking-tight text-[#101B2D]">{value}</p>
        </div>
        {Icon && (
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-md',
              ACCENT_MAP[accent] || ACCENT_MAP.slate
            )}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
      {subtext && <p className="mt-2.5 text-xs text-slate-500">{subtext}</p>}
    </div>
  )
}
