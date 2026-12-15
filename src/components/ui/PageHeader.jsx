import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'

/**
 * Standardized workspace page header with eyebrow badge, clear title hierarchy,
 * concise description, and right-aligned primary actions.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  badges,
  actions,
  className,
}) {
  const { tLabel } = useLanguage()
  return (
    <div
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-[#E2E8F0] bg-white px-6 py-5 sm:flex-row sm:items-center sm:justify-between',
        className
      )}
    >
      <div className="space-y-1 min-w-0">
        {(eyebrow || badges) && (
          <div className="flex flex-wrap items-center gap-2">
            {eyebrow && (
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                {typeof eyebrow === 'string' ? tLabel(eyebrow) : eyebrow}
              </span>
            )}
            {badges}
          </div>
        )}
        <h1 className="text-xl font-semibold tracking-tight text-[#101B2D] sm:text-2xl">
          {typeof title === 'string' ? tLabel(title) : title}
        </h1>
        {description && (
          <p className="max-w-3xl text-xs sm:text-sm leading-relaxed text-[#64748B]">
            {typeof description === 'string' ? tLabel(description) : description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  )
}
