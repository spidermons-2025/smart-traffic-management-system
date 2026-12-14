import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../utils/cn'
import { Button } from './Button'

/**
 * Reusable pagination control bar supporting both offset pages and
 * cursor-based Load More / Next-page server streams.
 */
export function PaginationControls({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 10,
  onPageChange,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  className,
}) {
  if (onLoadMore) {
    if (!hasMore && totalItems === 0) return null
    return (
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F5F7FA]/60 px-4 py-3 text-xs text-[#64748B]',
          className
        )}
      >
        <span>
          Showing <strong className="text-[#17243A]">{totalItems}</strong> loaded records
        </span>
        {hasMore && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loadingMore}
            onClick={onLoadMore}
          >
            {loadingMore ? 'Loading more…' : 'Load More Records'}
          </Button>
        )}
      </div>
    )
  }

  if (totalItems <= pageSize && currentPage === 1) return null

  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const endIdx = Math.min(currentPage * pageSize, totalItems)

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F5F7FA]/60 px-4 py-3 text-xs text-[#64748B]',
        className
      )}
    >
      <span>
        Showing <strong className="text-[#17243A]">{startIdx}–{endIdx}</strong> of{' '}
        <strong className="text-[#17243A]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange?.(currentPage - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Prev
        </Button>
        <span className="px-2 font-mono text-[11px] font-medium text-[#17243A]">
          {currentPage} / {Math.max(1, totalPages)}
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange?.(currentPage + 1)}
          aria-label="Next page"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
