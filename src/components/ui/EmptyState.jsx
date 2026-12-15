import { Inbox } from 'lucide-react'
import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'

/**
 * Standardized empty state display for tables, feeds, and dashboard modules.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title = 'No matching records found',
  description = 'Adjust your filters or search criteria, or add a new record to begin.',
  action,
  className,
}) {
  const { tLabel } = useLanguage()
  return (
    <div
      className={cn(
        'clay-card px-6 py-12 text-center space-y-2.5',
        className
      )}
    >
      <div className="clay-inset mx-auto flex h-12 w-12 items-center justify-center text-[#64748B]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-[#17243A]">
        {typeof title === 'string' ? tLabel(title) : title}
      </p>
      <p className="mx-auto max-w-md text-xs leading-relaxed text-[#64748B]">
        {typeof description === 'string' ? tLabel(description) : description}
      </p>
      {action && <div className="pt-2 flex justify-center">{action}</div>}
    </div>
  )
}
