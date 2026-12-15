import { AlertOctagon, AlertTriangle, Info, ShieldAlert } from 'lucide-react'
import { EMERGENCY_PRIORITY_MAP } from '../../constants/emergencyConstants'
import { cn } from '../../utils/cn'

const PRIORITY_ICONS = {
  critical: AlertOctagon,
  high: ShieldAlert,
  medium: AlertTriangle,
  low: Info,
}

/**
 * Accessible light-theme priority indicator badge for Emergency Management.
 * Supports Critical, High, Medium, and Low severity levels.
 */
export function EmergencyPriorityBadge({
  priority = 'low',
  showLevel = false,
  className,
}) {
  const normalized = String(priority || 'low').trim().toLowerCase()
  const config = EMERGENCY_PRIORITY_MAP[normalized] || EMERGENCY_PRIORITY_MAP.low
  const Icon = PRIORITY_ICONS[config.key] || Info

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap',
        config.badgeClass,
        className
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full shrink-0', config.dotClass)}
        aria-hidden="true"
      />
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {showLevel ? `${config.level} • ${config.label}` : config.label}
      </span>
    </span>
  )
}
