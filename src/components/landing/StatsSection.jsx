import { Info } from 'lucide-react'
import { Badge } from '../ui/Badge'

/**
 * Platform statistics section explicitly labeled as illustrative sample data.
 */
export function StatsSection({ statistics = [] }) {
  return (
    <section className="bg-[#101B2D] py-16 text-white sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-8 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2.5">
            <Badge variant="darkAmber">Illustrative Sample Data — Design Benchmarks</Badge>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Projected Platform Scope &amp; Performance Targets
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              The figures below represent illustrative pilot targets defined for this
              academic CSE project and do not reflect live traffic monitoring or active
              municipal enforcement feeds.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200">
            <Info className="h-4 w-4 text-[#F5A623] shrink-0" aria-hidden="true" />
            <span>Sample Metrics (Phase 1 Mock Data)</span>
          </div>
        </div>

        <dl className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {statistics.map((stat) => (
            <div
              key={stat.id}
              className="rounded-lg border border-white/15 bg-white/5 p-6"
            >
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-300">
                {stat.label}
              </dt>
              <dd className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-bold tracking-tight text-white">
                  {stat.value}
                </span>
                <span className="text-xs font-medium text-[#F5A623]">{stat.unit}</span>
              </dd>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                {stat.note}
              </p>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
