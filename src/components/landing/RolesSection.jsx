import { CheckCircle2, Shield, ShieldCheck, UserCheck } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { SectionHeader } from '../ui/SectionHeader'

const ROLE_ICON = {
  Administrator: ShieldCheck,
  'Traffic Officer': Shield,
  Citizen: UserCheck,
}

/**
 * Three-role architecture showcase explaining Admin, Traffic Officer, and Citizen
 * responsibilities and strict authorization boundaries.
 */
export function RolesSection({ roles = [] }) {
  return (
    <section className="border-b border-[#E2E8F0] bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Multi-Role Architecture"
          title="Three Specialized Portals with Strict Isolation"
          description="Each participant accesses only the operational workflows and records authorized by their profile role—enforced across UI route guards, services, and Firestore Security Rules."
        />

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {roles.map((item) => {
            const Icon = ROLE_ICON[item.role] || Shield
            return (
              <article
                key={item.role}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#101B2D] text-white">
                      <Icon className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
                    </div>
                    <Badge variant="navy">{item.badge}</Badge>
                  </div>

                  <div>
                    <h3 className="text-lg font-semibold text-[#101B2D]">{item.role}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
                      {item.summary}
                    </p>
                  </div>

                  <ul className="space-y-2 border-t border-[#E2E8F0] pt-4">
                    {item.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className="flex items-start gap-2 text-xs leading-relaxed text-[#17243A]"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-emerald-700 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
