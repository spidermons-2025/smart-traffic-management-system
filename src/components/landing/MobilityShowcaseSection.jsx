import {
  Activity,
  Ambulance,
  ArrowRight,
  Compass,
  FileWarning,
  Radio,
  ShieldAlert,
  TrafficCone,
  UserCheck,
} from 'lucide-react'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

const MOBILITY_PILLARS = [
  {
    id: 'live-traffic-overview',
    icon: Radio,
    badge: 'GIS + SIMULATED LAYERS',
    badgeVariant: 'darkCyan',
    title: 'Live Traffic & Corridor Overview',
    description:
      'Interactive urban corridor map with toggleable Traffic Density, Junction Status, Road Closures, Emergency Routes, and Reported Incidents layers clearly distinguishing Firestore records from simulated corridor traffic.',
  },
  {
    id: 'intelligent-traffic-management',
    icon: TrafficCone,
    badge: 'SIMULATION MODE',
    badgeVariant: 'darkAmber',
    title: 'Adaptive Signal & Junction Control',
    description:
      'Configure municipal junctions, compare fixed vs. deterministic queue-weighted adaptive signal phases with yellow/all-red clearance intervals, and inspect intersection throughput safely.',
  },
  {
    id: 'citizen-services',
    icon: UserCheck,
    badge: 'LIVE FIRESTORE',
    badgeVariant: 'darkEmerald',
    title: 'Citizen Self-Service & Appeals',
    description:
      'Register vehicles, inspect violations and E-Challans with QR verification, submit formal challan appeals with evidence, report road incidents, and settle test payments.',
  },
  {
    id: 'emergency-response',
    icon: Ambulance,
    badge: 'SIMULATED PRIORITY',
    badgeVariant: 'darkViolet',
    title: 'Emergency Green Corridor Planning',
    description:
      'Plan ambulance, fire, and emergency routes across registered junctions, visualize shortest corridors on the map, and coordinate simulated signal priority with audit tracking.',
  },
]

/**
 * Showcases Urban Mobility Command modules, Public Road-Safety Awareness,
 * and quick navigation to transparency disclosures.
 */
export function MobilityShowcaseSection() {
  return (
    <section
      id="mobility-overview"
      className="border-b border-[#DDE5F0] bg-[#F5F7FB] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <RevealSection className="space-y-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <SectionHeader
              eyebrow="Urban Mobility Ecosystem"
              title="Monitor → Analyze → Manage → Respond"
              description="Four connected operational layers unifying city administrators, traffic officers, and citizens inside one verifiable platform."
            />
            <Button to="/transparency" variant="secondary" size="sm">
              <Compass className="h-4 w-4 text-[#182A46]" aria-hidden="true" />
              Public Transparency Portal
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
            {MOBILITY_PILLARS.map((item) => {
              const Icon = item.icon
              return (
                <article
                  key={item.id}
                  id={item.id}
                  className="clay-dark-card clay-card-interactive bg-[#101B32] p-6 text-[#F4F8FF] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="clay-dark-tile flex h-10 w-10 items-center justify-center border border-[#20C6D7]/35 bg-[#0B1220] text-[#20C6D7]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                  </div>
                  <h3 className="text-base font-semibold text-[#F4F8FF]">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B8CCF0]">
                    {item.description}
                  </p>
                </article>
              )
            })}
          </div>
        </RevealSection>

        {/* Public Awareness & Road Safety Strip */}
        <RevealSection>
          <div className="clay-card border border-slate-200 bg-white p-6 sm:p-8 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-8 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="cyan">Public Awareness &amp; Road Safety</Badge>
                <Badge variant="green">Privacy Preserved</Badge>
              </div>
              <h3 className="text-xl font-bold text-[#17243A]">
                Transparent Civic Road Notices Without Compromising Citizen Privacy
              </h3>
              <p className="text-sm leading-relaxed text-[#74839A]">
                Citizens can check active road closures, hazard alerts, incident awareness
                bulletins, and aggregate compliance metrics through the Public Transparency
                Portal—while personal owner records, phone numbers, and internal officer
                notes stay strictly protected by Firebase Security Rules.
              </p>
            </div>
            <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-2.5">
              <Button to="/transparency" variant="primary" size="md">
                <Activity className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
                Open Public Advisories
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/login?mode=register" variant="secondary" size="md">
                <FileWarning className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
                Report Road Issue
              </Button>
            </div>
          </div>
        </RevealSection>

        {/* Quick operational safeguard callout */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs text-[#74839A]">
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
            <ShieldAlert className="h-4 w-4 text-[#FFB547] shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong className="text-[#17243A]">Simulation Labels:</strong> Traffic density
              overlays, adaptive signal cycles, and test payments are explicitly labeled so
              simulated tests are never confused with physical road controllers.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
            <Activity className="h-4 w-4 text-[#20C6D7] shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong className="text-[#17243A]">Real Database State:</strong> Vehicles,
              incidents, violations, E-Challans, appeals, junctions, and audit logs persist
              directly in Cloud Firestore.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
            <UserCheck className="h-4 w-4 text-[#37D6A0] shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong className="text-[#17243A]">QR Record Lookup:</strong> Verification QR
              codes expose only public compliance status without exposing private citizen
              contact data.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
