import { ArrowRight, Compass, LayoutDashboard, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import { hasValidFirebaseConfig } from '../../firebase/firebaseConfig'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SmartCityHeroVisual } from './SmartCityHeroVisual'

/**
 * SmartTraffic 3D Command Center hero showcasing the Urban Mobility platform mission,
 * simulation vs live-data disclosures, primary CTAs, and interactive 3D intersection.
 */
export function HeroSection({ citySampleHotspots = [] }) {
  const isConfigured = hasValidFirebaseConfig()
  const { isAuthenticated, dashboardPath } = useAuth()

  return (
    <section className="relative overflow-hidden border-b border-[#20C6D7]/25 bg-[#0B1220] text-[#F4F8FF]">
      {/* Controlled Cyan & Navy Ambient Depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#182A46]/45 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#20C6D7]/15 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left editorial column */}
          <div className="space-y-6 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="clay-dark-tile inline-flex items-center gap-2 border border-[#20C6D7]/35 bg-[#101B32]/90 px-3 py-1.5 text-xs font-medium text-[#F4F8FF]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
                <span>MONITOR → ANALYZE → MANAGE → RESPOND</span>
              </div>
              <Badge variant={isConfigured ? 'darkEmerald' : 'darkAmber'}>
                {isConfigured ? 'Firebase Spark Ready' : 'Env Setup Required'}
              </Badge>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#20C6D7]">
                SMARTTRAFFIC — Intelligent Urban Mobility Platform
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#F4F8FF] leading-[1.14]">
                Connecting cities. Managing traffic. Building safer journeys.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#B8CCF0]">
                Unified smart-city traffic command connecting Citizen services, Field
                Officers, and Central Administrators—with live Firestore enforcement, GIS
                corridor mapping, simulated signal priority, E-Challan appeals, and
                statistical mobility intelligence.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                to="/platform"
                size="lg"
                className="clay-btn-electric border-0 font-bold hover:-translate-y-0.5 transition-all"
              >
                <Compass className="h-4 w-4" aria-hidden="true" />
                Explore Platform
              </Button>
              <Button
                to={isAuthenticated ? dashboardPath : '/login'}
                size="lg"
                className="clay-dark-tile border border-[#20C6D7]/45 bg-[#182A46]/90 text-[#F4F8FF] hover:border-[#20C6D7] hover:text-[#20C6D7] transition-all"
              >
                <LayoutDashboard className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
                Access Dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {/* Scope clarity strip */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#20C6D7]/20 pt-5 text-xs text-[#B8CCF0] sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#F4F8FF]">Live Firestore Core</p>
                <p className="mt-0.5 leading-relaxed">
                  Vehicles, violations, incidents, junctions, E-Challans &amp; appeals
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F4F8FF]">Simulation Modules</p>
                <p className="mt-0.5 leading-relaxed">
                  Adaptive signals, green corridors &amp; demo UPI/card receipts
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F4F8FF]">Modular AI/ANPR</p>
                <p className="mt-0.5 leading-relaxed">
                  Strict human-verified plate lookup with optional external OCR hook
                </p>
              </div>
            </div>
          </div>

          {/* Right interactive 3D Smart City intersection */}
          <div className="lg:col-span-7">
            <SmartCityHeroVisual hotspots={citySampleHotspots} />
          </div>
        </div>
      </div>
    </section>
  )
}
