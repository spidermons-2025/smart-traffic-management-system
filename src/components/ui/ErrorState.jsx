import { AlertCircle, RefreshCw } from 'lucide-react'
import { cn } from '../../utils/cn'
import { Button } from './Button'

/**
 * Standardized inline/section error panel with Retry affordance.
 */
export function ErrorState({
  title = 'Unable to load records',
  message = 'An error prevented loading this view.',
  onRetry,
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border border-red-200 bg-red-50/80 px-6 py-7 text-center space-y-3',
        className
      )}
    >
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-red-100 text-red-700">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-red-900">{title}</p>
        <p className="mx-auto max-w-lg text-xs leading-relaxed text-red-800">
          {message}
        </p>
      </div>
      {onRetry && (
        <div>
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}
    </div>
  )
}
