import { cn } from '../../utils/cn'

const BADGE_VARIANTS = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
  navy: 'bg-[#061A3A] text-[#F4F8FF] border-[#087BFF]/40',
  amber: 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  darkAmber: 'bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/35',
  darkCyan: 'bg-[#00E5FF]/12 text-[#00E5FF] border-[#00E5FF]/35',
  darkTeal: 'bg-[#087BFF]/16 text-[#60B0FF] border-[#087BFF]/40',
  darkViolet: 'bg-[#7047FF]/18 text-[#C4B5FD] border-[#7047FF]/45',
  darkEmerald: 'bg-emerald-500/14 text-emerald-300 border-emerald-400/35',
  darkSlate: 'bg-[#0A193C]/85 text-[#F4F8FF]/80 border-[#087BFF]/25',
}

/**
 * Compact status or classification badge.
 */
export function Badge({ children, variant = 'neutral', className }) {
  return (
    <span
      className={cn(
        'clay-pill inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-0.5 text-xs font-medium border tracking-tight',
        BADGE_VARIANTS[variant],
        className
      )}
    >
      {children}
    </span>
  )
}
