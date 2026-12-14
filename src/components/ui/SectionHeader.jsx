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
      ? 'text-[#00E5FF]'
      : 'text-[#F5A623]'
    : 'text-[#061A3A]/70'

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
          dark ? 'text-[#F4F8FF]' : 'text-[#101B2D]'
        )}
      >
        {title}
      </h2>
      {description && (
        <p
          className={cn(
            'text-sm sm:text-base leading-relaxed',
            dark ? 'text-[#B8C7E6]' : 'text-slate-600'
          )}
        >
          {description}
        </p>
      )}
    </div>
  )
}
