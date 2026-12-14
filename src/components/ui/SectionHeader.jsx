import { cn } from '../../utils/cn'

/**
 * Standardized section header with eyebrow label, title, and concise description.
 */
export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'left',
  dark = false,
  accent = 'amber',
  className,
}) {
  const eyebrowClass = dark
    ? accent === 'cyan'
      ? 'text-[#22D3EE]'
      : 'text-[#F5A623]'
    : 'text-[#101B2D]/70'

  return (
    <div
      className={cn(
        'space-y-3',
        align === 'center' ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl',
        className
      )}
    >
      {eyebrow && (
        <p className={cn('text-xs font-semibold uppercase tracking-widest', eyebrowClass)}>
          {eyebrow}
        </p>
      )}
      <h2
        className={cn(
          'text-2xl sm:text-3xl font-semibold tracking-tight',
          dark ? 'text-[#F8FAFC]' : 'text-[#101B2D]'
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'text-sm sm:text-base leading-relaxed',
            dark ? 'text-[#94A3B8]' : 'text-slate-600'
          )}
        >
          {description}
        </p>
      )}
    </div>
  )
}
