import { Link } from 'react-router-dom'
import civicEmblem from '../../assets/civic-emblem.svg'
import { cn } from '../../utils/cn'

/**
 * Official brand mark and project title for the Smart Traffic & Road Safety portal.
 */
export function BrandLogo({ variant = 'dark', showSubtitle = true, className }) {
  const isLightText = variant === 'light'

  return (
    <Link
      to="/"
      className={cn(
        'inline-flex items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] rounded-md',
        className
      )}
    >
      <img
        src={civicEmblem}
        alt="Smart Traffic & Road Safety emblem"
        className="h-9 w-9 shrink-0 rounded-md border border-slate-200/20"
      />
      <div className="leading-tight">
        <span
          className={cn(
            'block text-sm sm:text-[15px] font-semibold tracking-tight',
            isLightText ? 'text-white' : 'text-[#101B2D]'
          )}
        >
          SmartTraffic
        </span>
        {showSubtitle && (
          <span
            className={cn(
              'block text-[11px] font-medium tracking-wide',
              isLightText ? 'text-slate-300' : 'text-slate-500'
            )}
          >
            Road Safety Portal
          </span>
        )}
      </div>
    </Link>
  )
}
