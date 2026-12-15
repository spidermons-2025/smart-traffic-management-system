import { AlertCircle, RefreshCw } from 'lucide-react'
import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'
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
  const { tLabel } = useLanguage()
  return (
    <div
      role="alert"
      className={cn(
        'clay-card !border-red-200/90 !bg-gradient-to-br !from-red-50/95 !to-white px-6 py-7 text-center space-y-3',
        className
      )}
    >
      <div className="clay-tile mx-auto flex h-11 w-11 items-center justify-center bg-red-100 text-red-700">
        <AlertCircle className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-red-900">
          {typeof title === 'string' ? tLabel(title) : title}
        </p>
        <p className="mx-auto max-w-lg text-xs leading-relaxed text-red-800">
          {typeof message === 'string' ? tLabel(message) : message}
        </p>
      </div>
      {onRetry && (
        <div>
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {tLabel('Retry')}
          </Button>
        </div>
      )}
    </div>
  )
}
