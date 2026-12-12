import { ArrowRight, CheckCircle2, Database, Layers, ShieldCheck } from 'lucide-react'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { SectionHeader } from '../components/ui/SectionHeader'
import { MainLayout } from '../layouts/MainLayout'
import { platformService } from '../services/platformService'

/**
 * Platform Information Page detailing system purpose, operational need,
 * the six planned modules, expected stakeholder benefits, and Phase 1 scope.
 */
export function PlatformInfoPage() {
  const { modules, needs, benefits } = platformService.getPlatformInfoContent()

  return (
    <MainLayout>
      {/* Page Hero */}
      <section className="border-b border-slate-200 bg-[#101B2D] py-14 text-white sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <Badge variant="darkAmber">Platform Architecture &amp; Scope</Badge>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Smart Traffic Violation &amp; Road Safety Management System
            </h1>
            <p className="text-base leading-relaxed text-slate-300">
              A structured civic technology platform engineered across modular phases to
              modernize traffic rule enforcement, digital E-Challan issuance, citizen
              settlement workflows, and municipal road safety analytics.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button to="/register" variant="accent" size="md">
                Citizen Registration Demo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/login" variant="outlineLight" size="md">
                Portal Login
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* What the system does & Why it is needed */}
      <section className="border-b border-slate-200 bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <SectionHeader
                eyebrow="System Purpose"
                title="What the System Does"
                description="The platform connects roadside monitoring workflows, officer verification, and citizen resolution inside one auditable digital registry."
              />
              <p className="text-sm leading-relaxed text-slate-600">
                Instead of fragmented paper citations and disconnected records, the
                system standardizes how potential traffic infractions are logged,
                reviewed by authorized officers, communicated to vehicle owners as
                E-Challans, and summarized into safety trends for city administrators.
              </p>

              <Alert variant="info" title="Phase 1 Scope Boundary">
                This phase delivers the responsive frontend foundation, navigation,
                validation, and service-layer architecture. Backend databases, Firebase
                Auth, live payment gateways, and computer vision models are intentionally
                deferred to subsequent phases.
              </Alert>
            </div>

            <div className="space-y-4 lg:col-span-7">
              <h2 className="text-lg font-semibold text-[#101B2D]">
                Why This Platform Is Needed
              </h2>
              <div className="grid grid-cols-1 gap-4">
                {needs.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-5"
                  >
                    <h3 className="text-sm font-semibold text-[#101B2D]">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {item.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Six Main Modules */}
      <section id="modules" className="border-b border-slate-200 bg-[#F5F7FA] py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Modular Architecture"
            title="Six Core Platform Modules"
            description="The full platform roadmap comprises six interconnected modules. Phase 1 establishes the frontend foundation while keeping each module cleanly scoped for upcoming implementation."
          />

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => (
              <article
                key={mod.number}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#101B2D] bg-slate-100 border border-slate-200 rounded px-2 py-1">
                      MODULE {mod.number}
                    </span>
                    <Badge
                      variant={
                        mod.phaseStatus.includes('Phase 1') ? 'emerald' : 'neutral'
                      }
                    >
                      {mod.phaseStatus}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="text-base font-semibold text-[#101B2D]">{mod.name}</h3>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                      Primary Users: {mod.audience}
                    </p>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {mod.description}
                    </p>
                  </div>

                  <ul className="space-y-2 border-t border-slate-100 pt-3">
                    {mod.capabilities.map((cap) => (
                      <li
                        key={cap}
                        className="flex items-start gap-2 text-xs leading-relaxed text-slate-700"
                      >
                        <CheckCircle2
                          className="h-3.5 w-3.5 shrink-0 text-[#101B2D] mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Expected Benefits */}
      <section className="border-b border-slate-200 bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Stakeholder Impact"
            title="Expected Platform Benefits"
            description="Designed to improve operational efficiency for traffic departments while making compliance clear and fair for citizens."
          />

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {benefits.map((group) => (
              <div
                key={group.stakeholder}
                className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-6 space-y-4"
              >
                <h3 className="text-base font-semibold text-[#101B2D]">
                  {group.stakeholder}
                </h3>
                <ul className="space-y-2.5">
                  {group.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-600"
                    >
                      <span
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5A623]"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Phase 1 Technical Architecture Note */}
      <section className="bg-[#F5F7FA] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-8">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                  <Database className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                  <span>Phase 2 Readiness</span>
                </div>
                <h2 className="text-xl font-semibold text-[#101B2D]">
                  Prepared for Seamless Firebase Integration
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  UI views in this codebase never query mock arrays directly. All data
                  and authentication actions route through{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-[#101B2D]">
                    src/services/
                  </code>
                  , allowing Phase 2 engineers to connect Firebase Auth and Cloud
                  Firestore behind existing contracts without rewriting page layouts.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <Button to="/login" variant="primary" size="md">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Test Login Demo
                </Button>
                <Button to="/" variant="secondary" size="md">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Back to Home
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </MainLayout>
  )
}
