import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'

const VARIANT_CLASSES = {
  primary:
    'clay-btn-primary text-white border border-[#1E314F] focus-visible:ring-[#101B2D]',
  accent:
    'clay-btn-accent text-[#101B2D] border border-[#F5A623] font-semibold focus-visible:ring-[#F5A623]',
  secondary:
    'clay-btn-secondary text-[#101B2D] border border-white/90 hover:border-slate-200 focus-visible:ring-slate-400',
  ghost:
    'bg-transparent text-slate-700 hover:bg-white/80 hover:text-[#101B2D] hover:shadow-xs border border-transparent focus-visible:ring-slate-400',
  outlineLight:
    'bg-white/5 text-white hover:bg-white/12 border border-white/25 shadow-[inset_0_1px_2px_rgba(255,255,255,0.16)] focus-visible:ring-white',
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
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-55 disabled:pointer-events-none cursor-pointer',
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
