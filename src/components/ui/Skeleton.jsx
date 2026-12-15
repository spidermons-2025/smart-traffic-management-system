import { cn } from '../../utils/cn'

/**
 * Reusable accessible skeleton primitives respecting prefers-reduced-motion.
 */
export function SkeletonLine({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn('st-skeleton h-3.5 rounded-md', className)}
    />
  )
}

export function SkeletonCard({ className }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading card content"
      className={cn(
        'rounded-xl border border-slate-200 bg-white p-5 space-y-3',
        className
      )}
    >
      <SkeletonLine className="w-1/3" />
      <SkeletonLine className="h-6 w-1/2" />
      <SkeletonLine className="w-4/5" />
    </div>
  )
}

export function SkeletonTable({ rows = 5 }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading records"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <SkeletonLine className="h-4 w-40" />
        <SkeletonLine className="h-4 w-24" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="grid grid-cols-4 gap-3 py-1.5">
          <SkeletonLine />
          <SkeletonLine />
          <SkeletonLine />
          <SkeletonLine />
        </div>
      ))}
    </div>
  )
}
