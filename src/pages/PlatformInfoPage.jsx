import { ArrowRight, CheckCircle2, Database, Layers, ShieldCheck } from 'lucide-react'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { SectionHeader } from '../components/ui/SectionHeader'
import { MainLayout } from '../layouts/MainLayout'
import { hasValidFirebaseConfig } from '../firebase/firebaseConfig'
import { platformService } from '../services/platformService'

/**
 * Platform Architecture & Scope Information Page detailing implemented modules,
 * planned AI boundaries, stakeholder impact, and Spark compatibility.
 */
export function PlatformInfoPage() {
  const { modules, needs, benefits, technologyStack } =
    platformService.getPlatformInfoContent()
  const isConfigured = hasValidFirebaseConfig()

  return (
    <MainLayout>
      {/* Page Hero */}
      <section className="border-b border-[#E2E8F0] bg-[#101B2D] py-14 text-white sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <Badge variant="darkAmber">
              Academic Prototype — Demonstration Platform
            </Badge>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              SmartTraffic Platform Architecture &amp; Scope
            </h1>
            <p className="text-base leading-relaxed text-slate-300">
              A role-isolated civic governance prototype covering vehicle verification,
              independent violation review, 1:1 E-Challan generation, simulated payment
              checkout, and corridor safety analytics.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button to="/login?mode=register" variant="accent" size="md">
                Citizen Account Sign Up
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
      <section className="border-b border-[#E2E8F0] bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-5">
              <SectionHeader
                eyebrow="System Purpose"
                title="What SmartTraffic Does"
                description="Connects Administrator governance, Officer evidence inspection, and Citizen settlement workflows within an auditable service architecture."
              />
              <p className="text-sm leading-relaxed text-[#64748B]">
                Rather than relying on disconnected spreadsheets or unverified slips,
                SmartTraffic enforces structured workflow transitions from pending report to
                officer verification, deterministic challan creation, and demonstration
                receipt archiving.
              </p>

              <Alert variant="info" title="Prototype Scope & Boundaries">
                This application operates as a Firebase-backed academic prototype ({' '}
                <strong>
                  {isConfigured ? 'Firebase Spark Mode' : 'Firebase Setup Required'}
                </strong>
                ). Automated AI/YOLO camera detection, ANPR OCR, live government portals, and
                real payment processing are excluded from active execution.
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
                    className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-5"
                  >
                    <h3 className="text-sm font-semibold text-[#101B2D]">{item.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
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
      <section id="modules" className="border-b border-[#E2E8F0] bg-[#F5F7FA] py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Modular Architecture"
            title="Six Functional Platform Modules"
            description="Implemented enforcement, E-Challan, payment simulation, and analytics modules alongside cleanly bounded placeholders for planned computer vision."
          />

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => {
              const isPlanned = mod.statusLabel.toLowerCase().includes('planned')
              return (
                <article
                  key={mod.number}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#101B2D] bg-[#F5F7FA] border border-[#E2E8F0] rounded-md px-2.5 py-1">
                        MODULE {mod.number}
                      </span>
                      <Badge variant={isPlanned ? 'amber' : 'emerald'}>
                        {mod.statusLabel}
                      </Badge>
                    </div>

                    <div>
                      <h3 className="text-base font-semibold text-[#101B2D]">{mod.name}</h3>
                      <p className="mt-0.5 text-xs font-medium text-[#64748B]">
                        Primary Users: {mod.audience}
                      </p>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
                        {mod.description}
                      </p>
                    </div>

                    <ul className="space-y-2 border-t border-[#E2E8F0] pt-3">
                      {mod.capabilities.map((cap) => (
                        <li
                          key={cap}
                          className="flex items-start gap-2 text-xs leading-relaxed text-[#17243A]"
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
              )
            })}
          </div>
        </div>
      </section>

      {/* Expected Benefits */}
      <section className="border-b border-[#E2E8F0] bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <SectionHeader
            eyebrow="Stakeholder Impact"
            title="Role Value &amp; Accountability"
            description="Clear operational guarantees across Citizens, Traffic Officers, and System Administrators."
          />

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {benefits.map((group) => (
              <div
                key={group.stakeholder}
                className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-6 space-y-4"
              >
                <h3 className="text-base font-semibold text-[#101B2D]">
                  {group.stakeholder}
                </h3>
                <ul className="space-y-2.5">
                  {group.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-[#64748B]"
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

      {/* Technical Architecture & Provider Switching */}
      <section className="bg-[#F5F7FA] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-8">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                  <Database className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                  <span>Dual-Provider Architecture</span>
                </div>
                <h2 className="text-xl font-semibold text-[#101B2D]">
                  Clean Separation Between UI &amp; Data Providers
                </h2>
                <p className="text-sm leading-relaxed text-[#64748B]">
                  All React dashboards route requests through{' '}
                  <code className="rounded bg-[#F5F7FA] border border-[#E2E8F0] px-1.5 py-0.5 font-mono text-xs text-[#101B2D]">
                    src/services/
                  </code>
                  , switching cleanly between schema-versioned local Mock Storage and
                  Firebase Authentication + Cloud Firestore Spark Security Rules without
                  silently mixing datasets.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
                <Button to="/login" variant="primary" size="md">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Portal Sign In
                </Button>
                <Button to="/" variant="secondary" size="md">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Back to Home
                </Button>
              </div>
            </div>

            {technologyStack?.length > 0 && (
              <div className="grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-6 sm:grid-cols-2 lg:grid-cols-4">
                {technologyStack.map((item) => (
                  <div
                    key={item.layer}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4 space-y-1"
                  >
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
                      {item.layer}
                    </p>
                    <p className="text-sm font-semibold text-[#101B2D]">{item.stack}</p>
                    <p className="text-xs leading-relaxed text-[#64748B]">{item.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </MainLayout>
  )
}
