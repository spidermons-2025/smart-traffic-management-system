import { Link } from 'react-router-dom'
import appIcon from '../../assets/app-icon.jpg'
import { cn } from '../../utils/cn'

/**
 * SmartTraffic brand identity emblem and typography lockup.
 */
export function BrandLogo({ variant = 'dark', showSubtitle = true, className }) {
  const isLightText = variant === 'light'

  return (
    <Link
      to="/"
      className={cn(
        'inline-flex items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623]',
        className
      )}
    >
      <img
        src={appIcon}
        alt="SmartTraffic emblem"
        className="h-9 w-9 shrink-0 rounded-lg border border-slate-200/20 object-cover"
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
              'block md:hidden lg:block text-[11px] font-medium tracking-wide whitespace-nowrap',
              isLightText ? 'text-slate-300' : 'text-[#64748B]'
            )}
          >
            Violation &amp; Road Safety
          </span>
        )}
      </div>
    </Link>
  )
}
