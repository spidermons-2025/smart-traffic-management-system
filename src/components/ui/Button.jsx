import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'

const VARIANT_CLASSES = {
  primary:
    'bg-[#101B2D] text-white hover:bg-[#17263D] border border-[#101B2D] shadow-xs focus-visible:ring-[#101B2D]',
  accent:
    'bg-[#F5A623] text-[#101B2D] hover:bg-[#e09416] border border-[#F5A623] font-semibold shadow-xs focus-visible:ring-[#F5A623]',
  secondary:
    'bg-white text-[#101B2D] hover:bg-slate-50 border border-slate-300 shadow-xs focus-visible:ring-slate-400',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-[#101B2D] border border-transparent focus-visible:ring-slate-400',
  outlineLight:
    'bg-transparent text-white hover:bg-white/10 border border-white/25 focus-visible:ring-white',
}

const SIZE_CLASSES = {
  sm: 'h-9 px-3.5 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-11 px-6 text-sm',
}

/**
 * Reusable action button supporting native <button>, React Router <Link>, or <a>.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  to,
  href,
  className,
  disabled = false,
  type = 'button',
  ...props
}) {
  const baseClasses = cn(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-all duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-55 disabled:pointer-events-none cursor-pointer',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className
  )

  if (to && !disabled) {
    return (
      <Link to={to} className={baseClasses} {...props}>
        {children}
      </Link>
    )
  }

  if (href && !disabled) {
    return (
      <a href={href} className={baseClasses} {...props}>
        {children}
      </a>
    )
  }

  return (
    <button type={type} disabled={disabled} className={baseClasses} {...props}>
      {children}
    </button>
  )
}
