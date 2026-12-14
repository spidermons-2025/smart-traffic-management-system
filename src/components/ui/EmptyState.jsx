import { Inbox } from 'lucide-react'
import { cn } from '../../utils/cn'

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
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center space-y-2.5',
        className
      )}
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] text-[#64748B]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold text-[#17243A]">{title}</p>
      <p className="mx-auto max-w-md text-xs leading-relaxed text-[#64748B]">
        {description}
      </p>
      {action && <div className="pt-2 flex justify-center">{action}</div>}
    </div>
  )
}
