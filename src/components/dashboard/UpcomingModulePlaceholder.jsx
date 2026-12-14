import { Clock, Layers } from 'lucide-react'
import { Badge } from '../ui/Badge'

/**
 * Honest, structured boundary notice for future integrations (e.g., AI/ANPR, Blaze Storage).
 */
export function UpcomingModulePlaceholder({
  title,
  targetPhase = 'Planned Integration',
  description,
  plannedItems = [],
  className = '',
}) {
  return (
    <div className={`rounded-xl border border-dashed border-slate-300 bg-white p-6 space-y-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F5F7FA] border border-[#E2E8F0] text-[#101B2D]">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#101B2D]">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#64748B]">{description}</p>
          </div>
        </div>
        <Badge variant="amber">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {targetPhase}
        </Badge>
      </div>

      {plannedItems.length > 0 && (
        <div className="border-t border-[#E2E8F0] pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] mb-2.5">
            Reserved Architecture Scope (Not Connected)
          </p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {plannedItems.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 rounded bg-[#F5F7FA] px-3 py-2 text-xs text-slate-700"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5A623] shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
