import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { cn } from '../../utils/cn'
import { useLanguage } from '../../context/useLanguage'
import { EmptyState } from '../ui/EmptyState'
import { ErrorState } from '../ui/ErrorState'
import { PaginationControls } from '../ui/PaginationControls'

function compareValues(aVal, bVal, direction) {
  const dir = direction === 'desc' ? -1 : 1
  if (aVal == null && bVal == null) return 0
  if (aVal == null) return 1 * dir
  if (bVal == null) return -1 * dir

  const numA = Number(aVal)
  const numB = Number(bVal)
  if (Number.isFinite(numA) && Number.isFinite(numB) && typeof aVal !== 'boolean') {
    return (numA - numB) * dir
  }
  return String(aVal).localeCompare(String(bVal), undefined, { numeric: true }) * dir
}

/**
 * Standardized enterprise data table with consistent 8-point spacing,
 * loading skeletons, categorized error retry, empty states, column sort indicators,
 * horizontal overflow, and automatic client or cursor-based pagination.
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
  emptyAction,
  pageSize = 10,
  paginate = true,
  sortable = true,
  hasMore = false,
  onLoadMore,
  loadingMore = false,
  onRowClick,
  className,
}) {
  const { tLabel } = useLanguage()
  const [page, setPage] = useState(1)
  const [sortState, setSortState] = useState({ key: null, direction: 'asc' })

  const sortedRows = useMemo(() => {
    if (!sortState.key) return rows
    const activeCol = columns.find((c) => c.key === sortState.key)
    const getSortVal = activeCol?.sortValue || ((r) => r[sortState.key])
    return [...rows].sort((a, b) =>
      compareValues(getSortVal(a), getSortVal(b), sortState.direction)
    )
  }, [rows, columns, sortState])

  if (loading) {
    return (
      <div
        className={cn(
          'clay-card p-5 space-y-3',
          className
        )}
      >
        {[1, 2, 3, 4, 5].map((skeleton) => (
          <div
            key={skeleton}
            className="clay-inset h-11 w-full animate-pulse"
          />
        ))}
      </div>
    )
  }

  if (error) {
    return <ErrorState message={error} onRetry={onRetry} className={className} />
  }

  if (!rows.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
        className={className}
      />
    )
  }

  const handleSortClick = (colKey) => {
    setPage(1)
    setSortState((prev) => {
      if (prev.key !== colKey) return { key: colKey, direction: 'asc' }
      if (prev.direction === 'asc') return { key: colKey, direction: 'desc' }
      return { key: null, direction: 'asc' }
    })
  }

  const useServerCursor = typeof onLoadMore === 'function'
  const effectivePageSize = Math.max(1, Number(pageSize) || 10)
  const totalPages =
    useServerCursor || !paginate
      ? 1
      : Math.max(1, Math.ceil(sortedRows.length / effectivePageSize))
  const safePage = Math.min(page, totalPages)
  const visibleRows =
    useServerCursor || !paginate
      ? sortedRows
      : sortedRows.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize)

  return (
    <div
      className={cn(
        'clay-card overflow-hidden',
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200/80 text-left text-sm">
          <thead className="bg-[#EEF2F7]/75">
            <tr>
              {columns.map((col) => {
                const canSort =
                  sortable &&
                  col.sortable !== false &&
                  col.key !== 'actions' &&
                  col.key !== 'action'
                const isSorted = sortState.key === col.key
                const ariaSort = isSorted
                  ? sortState.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined

                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={cn(
                      'px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#64748B] whitespace-nowrap select-none',
                      col.headerClassName
                    )}
                  >
                    {canSort ? (
                      <button
                        type="button"
                        onClick={() => handleSortClick(col.key)}
                        className="inline-flex items-center gap-1.5 rounded px-1 -mx-1 py-0.5 hover:text-[#101B2D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#101B2D] cursor-pointer transition-colors"
                      >
                        <span>
                          {typeof col.label === 'string' ? tLabel(col.label) : col.label}
                        </span>
                        {isSorted ? (
                          sortState.direction === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-[#101B2D]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-[#101B2D]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown
                            className="h-3 w-3 text-slate-400/80"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    ) : (
                      typeof col.label === 'string' ? tLabel(col.label) : col.label
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] bg-white">
            {visibleRows.map((row) => (
              <tr
                key={typeof rowKey === 'function' ? rowKey(row) : row[rowKey]}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'min-h-[52px] transition-colors hover:bg-[#F5F7FA]/80',
                  onRowClick ? 'cursor-pointer' : ''
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3.5 text-sm text-[#17243A] align-middle',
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

      {useServerCursor ? (
        <PaginationControls
          totalItems={rows.length}
          hasMore={hasMore}
          onLoadMore={onLoadMore}
          loadingMore={loadingMore}
        />
      ) : (
        paginate && (
          <PaginationControls
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={sortedRows.length}
            pageSize={effectivePageSize}
            onPageChange={setPage}
          />
        )
      )}
    </div>
  )
}
