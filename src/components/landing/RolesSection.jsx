import { ArrowRight, CheckCircle2, Shield, ShieldCheck, UserCheck } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

const ROLE_META = {
  Administrator: {
    icon: ShieldCheck,
    accentBorder: 'border-t-[#7047FF]',
    iconClass: 'text-[#C4B5FD]',
    ctaLabel: 'Admin Sign In',
    ctaTo: '/login',
  },
  'Traffic Officer': {
    icon: Shield,
    accentBorder: 'border-t-[#087BFF]',
    iconClass: 'text-[#00E5FF]',
    ctaLabel: 'Officer Sign In',
    ctaTo: '/login',
  },
  Citizen: {
    icon: UserCheck,
    accentBorder: 'border-t-[#00E5FF]',
    iconClass: 'text-[#00E5FF]',
    ctaLabel: 'Citizen Sign In',
    ctaTo: '/login',
    secondaryLabel: 'Register Citizen',
    secondaryTo: '/login?mode=register',
  },
}

/**
 * Three-role architecture showcase explaining Admin, Traffic Officer, and Citizen
 * portals with identity icons, capabilities, and direct navigation actions.
 */
export function RolesSection({ roles = [] }) {
  return (
    <section className="border-b border-[#087BFF]/20 bg-[#081F45] py-16 text-[#F4F8FF] sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealSection>
          <SectionHeader
            dark
            accent="cyan"
            eyebrow="Multi-Role Architecture"
            title="Three Specialized Portals with Strict Isolation"
            description="Each participant accesses only the operational workflows and records authorized by their Firestore user profile—enforced consistently across routes and security rules."
          />

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {roles.map((item) => {
              const meta = ROLE_META[item.role] || {
                icon: Shield,
                accentBorder: 'border-t-[#00E5FF]',
                iconClass: 'text-[#00E5FF]',
                ctaLabel: 'Open Portal',
                ctaTo: '/login',
              }
              const Icon = meta.icon

              return (
                <article
                  key={item.role}
                  className={`clay-dark-card clay-card-interactive flex h-full flex-col justify-between border-t-2 ${meta.accentBorder} p-6 hover:border-[#00E5FF]/50`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="clay-dark-tile flex h-11 w-11 items-center justify-center border border-[#087BFF]/35 bg-[#061A3A]">
                        <Icon className={`h-5 w-5 ${meta.iconClass}`} aria-hidden="true" />
                      </div>
                      <Badge variant="darkCyan">{item.badge}</Badge>
                    </div>

                    <div>
                      <h3 className="text-lg font-semibold text-[#F4F8FF]">{item.role}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#B8CCF0]">
                        {item.summary}
                      </p>
                    </div>

                    <ul className="space-y-2 border-t border-[#087BFF]/20 pt-4">
                      {item.capabilities.map((cap) => (
                        <li
                          key={cap}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[#F4F8FF]/85"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00E5FF]"
                            aria-hidden="true"
                          />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#087BFF]/20 pt-4">
                    <Button
                      to={meta.ctaTo}
                      size="sm"
                      className="clay-dark-tile border border-[#087BFF]/40 bg-[#061A3A] text-[#F4F8FF] hover:border-[#00E5FF]/65 hover:text-[#00E5FF]"
                    >
                      <span>{meta.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    {meta.secondaryTo && (
                      <Button
                        to={meta.secondaryTo}
                        size="sm"
                        className="clay-btn-electric border-0 font-bold"
                      >
                        {meta.secondaryLabel}
                      </Button>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        </RevealSection>
      </div>
    </section>
  )
}
