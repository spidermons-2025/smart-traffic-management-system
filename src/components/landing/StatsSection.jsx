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
    <section className="border-b border-[#087BFF]/20 bg-[#081F45] py-16 text-[#F4F8FF] sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealSection className="space-y-10">
          {/* Header Row */}
          <div className="flex flex-col justify-between gap-4 border-b border-[#087BFF]/25 pb-8 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-2.5">
              <Badge variant="darkCyan">Security-First Civic Architecture</Badge>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4F8FF]">
                Built Around Enforceable Rules &amp; Data Privacy
              </h2>
              <p className="text-sm leading-relaxed text-[#B8CCF0]">
                Authorization is enforced server-side inside Cloud Firestore rather than only
                in browser menus—keeping internal officer notes, payment ledgers, and role
                boundaries strictly isolated.
              </p>
            </div>

            <button
              type="button"
              aria-expanded={showTechDetails}
              onClick={() => setShowTechDetails((prev) => !prev)}
              className="clay-dark-tile inline-flex items-center gap-2 self-start md:self-auto border border-[#087BFF]/40 bg-[rgba(10,25,60,0.88)] px-4 py-2 text-xs font-semibold text-[#F4F8FF] hover:border-[#00E5FF]/65 hover:text-[#00E5FF] transition-all cursor-pointer"
            >
              <span>
                {showTechDetails
                  ? 'Hide Technical Architecture'
                  : 'View Technical Architecture'}
              </span>
              {showTechDetails ? (
                <ChevronUp className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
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
                  className={`clay-dark-card clay-card-interactive p-6 space-y-3 hover:border-[#00E5FF]/50 ${spanClass}`}
                >
                  <div className="clay-dark-tile flex h-11 w-11 items-center justify-center border border-[#087BFF]/40 bg-[#061A3A] text-[#00E5FF]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-[#F4F8FF]">
                    {pillar.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B8CCF0]">
                    {pillar.summary}
                  </p>
                </article>
              )
            })}
          </div>

          {/* Optional Collapsible Technical Architecture Section */}
          {showTechDetails && (
            <div className="clay-dark-inset border border-[#00E5FF]/25 p-6 space-y-8 st-animate-page">
              {safeguards.length > 0 && (
                <div className="space-y-4">
                  <div>
                    <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#00E5FF]">
                      System Guarantees
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#F4F8FF]">
                      Spark-Compatible Persistence &amp; Isolation Metrics
                    </h3>
                  </div>
                  <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {safeguards.map((stat) => (
                      <div
                        key={stat.id}
                        className="clay-dark-card p-5"
                      >
                        <dt className="text-[11px] font-medium uppercase tracking-wider text-[#9BB5E0]">
                          {stat.label}
                        </dt>
                        <dd className="mt-2 flex items-baseline gap-2">
                          <span className="text-2xl font-bold text-[#F4F8FF]">
                            {stat.value}
                          </span>
                          <span className="text-xs font-medium text-[#00E5FF]">
                            {stat.unit}
                          </span>
                        </dd>
                        <p className="mt-2 text-xs leading-relaxed text-[#B8CCF0]">
                          {stat.note}
                        </p>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {technologyStack.length > 0 && (
                <div className="border-t border-[#087BFF]/25 pt-6 space-y-4">
                  <div>
                    <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#7047FF]">
                      Technology Overview
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#F4F8FF]">
                      Layered Full-Stack Foundation
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {technologyStack.map((item) => (
                      <div
                        key={item.layer}
                        className="clay-dark-card p-4 space-y-1.5"
                      >
                        <p className="font-mono text-[11px] uppercase tracking-wider text-[#00E5FF]">
                          {item.layer}
                        </p>
                        <p className="text-sm font-semibold text-[#F4F8FF]">
                          {item.stack}
                        </p>
                        <p className="text-xs leading-relaxed text-[#B8CCF0]">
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
