import { ArrowRight, CheckCircle2, Shield, ShieldCheck, UserCheck } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

const ROLE_META = {
  Administrator: {
    icon: ShieldCheck,
    accentBorder: 'border-t-[#22D3EE]',
    iconClass: 'text-[#22D3EE]',
    ctaLabel: 'Admin Sign In',
    ctaTo: '/login',
  },
  'Traffic Officer': {
    icon: Shield,
    accentBorder: 'border-t-[#14B8A6]',
    iconClass: 'text-[#2DD4BF]',
    ctaLabel: 'Officer Sign In',
    ctaTo: '/login',
  },
  Citizen: {
    icon: UserCheck,
    accentBorder: 'border-t-[#F5A623]',
    iconClass: 'text-[#F5A623]',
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
    <section className="border-b border-slate-800/80 bg-[#0E1729] py-16 text-[#F8FAFC] sm:py-20">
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
                accentBorder: 'border-t-[#22D3EE]',
                iconClass: 'text-[#22D3EE]',
                ctaLabel: 'Open Portal',
                ctaTo: '/login',
              }
              const Icon = meta.icon

              return (
                <article
                  key={item.role}
                  className={`flex h-full flex-col justify-between rounded-xl border border-slate-800 border-t-2 ${meta.accentBorder} bg-[#111C2E] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-slate-700 hover:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.55)]`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0B1220]">
                        <Icon className={`h-5 w-5 ${meta.iconClass}`} aria-hidden="true" />
                      </div>
                      <Badge variant="darkCyan">{item.badge}</Badge>
                    </div>

                    <div>
                      <h3 className="text-lg font-semibold text-[#F8FAFC]">{item.role}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
                        {item.summary}
                      </p>
                    </div>

                    <ul className="space-y-2 border-t border-slate-800 pt-4">
                      {item.capabilities.map((cap) => (
                        <li
                          key={cap}
                          className="flex items-start gap-2 text-xs leading-relaxed text-slate-300"
                        >
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#14B8A6]"
                            aria-hidden="true"
                          />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-4">
                    <Button
                      to={meta.ctaTo}
                      size="sm"
                      className="border border-slate-700 bg-[#0B1220] text-[#F8FAFC] hover:border-[#22D3EE]/50 hover:text-[#22D3EE]"
                    >
                      <span>{meta.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                    {meta.secondaryTo && (
                      <Button
                        to={meta.secondaryTo}
                        size="sm"
                        className="bg-[#14B8A6]/15 text-[#2DD4BF] border border-[#14B8A6]/35 hover:bg-[#14B8A6]/25"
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
