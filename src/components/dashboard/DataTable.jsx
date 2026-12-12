import { AlertCircle, Inbox, RefreshCw } from 'lucide-react'
import { cn } from '../../utils/cn'
import { Button } from '../ui/Button'

/**
 * Reusable enterprise data table supporting loading skeletons, error retry,
 * empty states, and clean horizontal scrolling on narrow viewports.
 */
export function DataTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  loading = false,
  error = '',
  onRetry,
  emptyTitle = 'No matching records found',
  emptyDescription = 'Adjust your search or filter criteria to view records.',
  className,
}) {
  if (loading) {
    return (
      <div
        className={cn(
          'rounded-lg border border-slate-200 bg-white p-5 space-y-3',
          className
        )}
      >
        {[1, 2, 3, 4].map((skeleton) => (
          <div
            key={skeleton}
            className="h-10 w-full animate-pulse rounded bg-slate-100"
          />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div
        role="alert"
        className={cn(
          'rounded-lg border border-red-200 bg-red-50 p-6 text-center space-y-3',
          className
        )}
      >
        <AlertCircle className="mx-auto h-6 w-6 text-red-700" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-red-900">Unable to load records</p>
          <p className="text-xs text-red-800">{error}</p>
        </div>
        {onRetry && (
          <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        )}
      </div>
    )
  }

  if (!rows.length) {
    return (
      <div
        className={cn(
          'rounded-lg border border-slate-200 bg-white px-6 py-12 text-center space-y-2',
          className
        )}
      >
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-slate-100 text-slate-500">
          <Inbox className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-semibold text-[#101B2D]">{emptyTitle}</p>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-500">
          {emptyDescription}
        </p>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-slate-200 bg-white',
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-[#F5F7FA]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-600 whitespace-nowrap',
                    col.headerClassName
                  )}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {rows.map((row) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
                className="transition-colors hover:bg-slate-50/80"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3.5 text-sm text-slate-700 align-middle',
                      col.cellClassName
                    )}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
