import { useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Badge } from '../ui/Badge'
import { RevealSection } from './RevealSection'

const PILLAR_ICONS = {
  Users,
  KeyRound,
  ShieldCheck,
  EyeOff,
  Lock,
}

/**
 * Security & Governance Showcase highlighting role isolation, Firebase Authentication,
 * Firestore Security Rules, private officer notes, and transactional E-Challan locking,
 * with an optional collapsible technical architecture panel.
 */
export function StatsSection({
  securityPillars = [],
  safeguards = [],
  technologyStack = [],
}) {
  const [showTechDetails, setShowTechDetails] = useState(false)

  return (
    <section className="border-b border-slate-800/80 bg-[#0E1729] py-16 text-[#F8FAFC] sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealSection className="space-y-10">
          {/* Header Row */}
          <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <Badge variant="darkCyan">Security-First Civic Architecture</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F8FAFC]">
                Built Around Enforceable Rules &amp; Data Privacy
              </h2>
              <p className="text-sm leading-relaxed text-[#94A3B8]">
                Authorization is enforced server-side inside Cloud Firestore rather than only
                in browser menus—keeping internal officer notes, payment ledgers, and role
                boundaries strictly isolated.
              </p>
            </div>

            <button
              type="button"
              aria-expanded={showTechDetails}
              onClick={() => setShowTechDetails((prev) => !prev)}
              className="inline-flex items-center gap-2 self-start md:self-auto rounded-lg border border-slate-700 bg-[#111C2E] px-3.5 py-2 text-xs font-semibold text-[#F8FAFC] hover:border-[#22D3EE]/50 hover:text-[#22D3EE] transition-colors cursor-pointer"
            >
              <span>
                {showTechDetails
                  ? 'Hide Technical Architecture'
                  : 'View Technical Architecture'}
              </span>
              {showTechDetails ? (
                <ChevronUp className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* 5 Core Security Pillars */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6">
            {securityPillars.map((pillar, idx) => {
              const Icon = PILLAR_ICONS[pillar.iconName] || ShieldCheck
              const spanClass = idx < 3 ? 'lg:col-span-2' : 'lg:col-span-3'
              return (
                <article
                  key={pillar.id}
                  className={`rounded-xl border border-slate-800 bg-[#111C2E] p-6 space-y-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#14B8A6]/45 ${spanClass}`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#14B8A6]/30 bg-[#14B8A6]/10 text-[#22D3EE]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-[#F8FAFC]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">
                    {pillar.summary}
                  </p>
                </article>
              )
            })}
          </div>

          {/* Optional Collapsible Technical Architecture Section */}
          {showTechDetails && (
            <div className="rounded-xl border border-[#22D3EE]/25 bg-[#0B1220] p-6 space-y-8 st-animate-page">
              {safeguards.length > 0 && (
                <div className="space-y-4">
                  <div>
                    <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#22D3EE]">
                      System Guarantees
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#F8FAFC]">
                      Spark-Compatible Persistence &amp; Isolation Metrics
                    </h3>
                  </div>
                  <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {safeguards.map((stat) => (
                      <div
                        key={stat.id}
                        className="rounded-xl border border-slate-800 bg-[#111C2E] p-5"
                      >
                        <dt className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                          {stat.label}
                        </dt>
                        <dd className="mt-2 flex items-baseline gap-2">
                          <span className="text-2xl font-bold text-[#F8FAFC]">
                            {stat.value}
                          </span>
                          <span className="text-xs font-medium text-[#14B8A6]">
                            {stat.unit}
                          </span>
                        </dd>
                        <p className="mt-2 text-xs leading-relaxed text-[#94A3B8]">
                          {stat.note}
                        </p>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {technologyStack.length > 0 && (
                <div className="border-t border-slate-800 pt-6 space-y-4">
                  <div>
                    <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#14B8A6]">
                      Technology Overview
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#F8FAFC]">
                      Layered Full-Stack Foundation
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {technologyStack.map((item) => (
                      <div
                        key={item.layer}
                        className="rounded-xl border border-slate-800 bg-[#111C2E] p-4 space-y-1.5"
                      >
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[#22D3EE]">
                          {item.layer}
                        </p>
                        <p className="text-sm font-semibold text-[#F8FAFC]">
                          {item.stack}
                        </p>
                        <p className="text-xs leading-relaxed text-[#94A3B8]">
                          {item.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </RevealSection>
      </div>
    </section>
  )
}
