import { Info } from 'lucide-react'
import { Badge } from '../ui/Badge'

/**
 * Architecture summary safeguards & technology overview band.
 */
export function StatsSection({ safeguards = [], technologyStack = [] }) {
  return (
    <section className="bg-[#101B2D] py-16 text-white sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div>
          <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <Badge variant="darkAmber">Academic Prototype — System Architecture</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                Platform Structure &amp; Security Safeguards
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                Built around deterministic state rules and strict Firestore isolation. Dashboards
                start empty and calculate analytics strictly from authenticated Cloud Firestore
                records created in your workspace.
              </p>
            </div>

            <div className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200">
              <Info className="h-4 w-4 text-[#F5A623] shrink-0" aria-hidden="true" />
              <span>Firebase Auth &amp; Firestore</span>
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {safeguards.map((stat) => (
              <div
                key={stat.id}
                className="rounded-xl border border-white/15 bg-white/5 p-6"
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

        {technologyStack.length > 0 && (
          <div className="border-t border-white/15 pt-10">
            <div className="mb-5">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#F5A623]">
                Technology Overview
              </p>
              <h3 className="mt-1 text-lg font-semibold text-white">
                Layered Full-Stack Foundation
              </h3>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {technologyStack.map((item) => (
                <div
                  key={item.layer}
                  className="rounded-xl border border-white/10 bg-[#0B1423]/70 p-4 space-y-1.5"
                >
                  <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    {item.layer}
                  </p>
                  <p className="text-sm font-semibold text-white">{item.stack}</p>
                  <p className="text-xs leading-relaxed text-slate-400">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
