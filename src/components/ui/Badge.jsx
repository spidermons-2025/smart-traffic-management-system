import { cn } from '../../utils/cn'

const BADGE_VARIANTS = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-[#101B2D] text-white border-[#101B2D]',
  amber: 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  darkAmber: 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/30',
}

/**
 * Compact status or classification badge.
 */
export function Badge({ children, variant = 'neutral', className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded px-2.5 py-0.5 text-xs font-medium border tracking-tight',
        BADGE_VARIANTS[variant],
        className
      )}
    >
      {children}
    </span>
  )
}
