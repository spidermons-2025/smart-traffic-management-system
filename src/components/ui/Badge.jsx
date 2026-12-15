import { cn } from '../../utils/cn'

const BADGE_VARIANTS = {
  neutral: 'bg-slate-100 text-[#17243A] border-slate-200',
  navy: 'bg-[#101B32] text-[#F4F8FF] border-[#20C6D7]/40',
  amber: 'bg-[#FEF3D9] text-[#8F5A00] border-[#FFB547]/50',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  green: 'bg-[#37D6A0]/15 text-[#0F5E42] border-[#37D6A0]/45',
  cyan: 'bg-[#20C6D7]/15 text-[#0E5B66] border-[#20C6D7]/45',
  red: 'bg-[#F46B78]/15 text-[#8F1D2C] border-[#F46B78]/45',
  darkAmber: 'bg-[#FFB547]/15 text-[#FFB547] border-[#FFB547]/35',
  darkCyan: 'bg-[#20C6D7]/15 text-[#20C6D7] border-[#20C6D7]/40',
  darkTeal: 'bg-[#087BFF]/16 text-[#60B0FF] border-[#087BFF]/40',
  darkViolet: 'bg-[#7047FF]/18 text-[#C4B5FD] border-[#7047FF]/45',
  darkEmerald: 'bg-[#37D6A0]/15 text-[#37D6A0] border-[#37D6A0]/40',
  darkRed: 'bg-[#F46B78]/18 text-[#FCA5AF] border-[#F46B78]/45',
  darkSlate: 'bg-[#182A46]/90 text-[#F4F8FF]/85 border-[#20C6D7]/25',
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
