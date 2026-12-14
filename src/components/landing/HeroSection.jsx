import { ArrowRight, Compass, ShieldCheck } from 'lucide-react'
import { hasValidFirebaseConfig } from '../../firebase/firebaseConfig'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { SmartCityHeroVisual } from './SmartCityHeroVisual'

/**
 * SmartTraffic 3D Command Center hero showcasing the platform mission,
 * academic scope clarity, primary CTAs, and interactive 3D smart-city intersection.
 */
export function HeroSection({ citySampleHotspots = [] }) {
  const isConfigured = hasValidFirebaseConfig()

  return (
    <section className="relative overflow-hidden border-b border-[#087BFF]/25 bg-[#061A3A] text-[#F4F8FF]">
      {/* Controlled Electric Blue, Neon Cyan & Violet Ambient Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#087BFF]/22 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#7047FF]/22 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left editorial column */}
          <div className="space-y-6 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="clay-dark-tile inline-flex items-center gap-2 border border-[#087BFF]/35 bg-[rgba(10,25,60,0.88)] px-3 py-1.5 text-xs font-medium text-[#F4F8FF]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" aria-hidden="true" />
                <span>Academic Prototype — Smart City Platform</span>
              </div>
              <Badge variant={isConfigured ? 'darkCyan' : 'darkAmber'}>
                {isConfigured ? 'Firebase Ready' : 'Env Setup Required'}
              </Badge>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[#F4F8FF] leading-[1.14]">
                Smarter Roads. Safer Journeys.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#B8CCF0]">
                A unified urban compliance prototype for traffic violation management,
                independent officer review, digital E-Challan workflows, citizen self-service,
                test payment settlement, and road safety analytics—with clear boundaries for
                future AI vision.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                to="/login?mode=register"
                size="lg"
                className="clay-btn-electric border-0 font-bold hover:-translate-y-0.5 transition-all"
              >
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                to="/platform"
                size="lg"
                className="clay-dark-tile border border-[#087BFF]/40 bg-[rgba(10,25,60,0.88)] text-[#F4F8FF] hover:border-[#00E5FF]/65 hover:text-[#00E5FF] transition-all"
              >
                <Compass className="h-4 w-4 text-[#00E5FF]" aria-hidden="true" />
                Explore Platform
              </Button>
            </div>

            {/* Scope clarity strip */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#087BFF]/25 pt-5 text-xs text-[#B8CCF0] sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#F4F8FF]">Active Modules</p>
                <p className="mt-0.5 leading-relaxed">
                  Admin, Officer &amp; Citizen portals, E-Challans &amp; Analytics
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F4F8FF]">Test Settlement</p>
                <p className="mt-0.5 leading-relaxed">
                  Simulated checkout workflows &amp; printable PDF receipts
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F4F8FF]">Planned AI Stage</p>
                <p className="mt-0.5 leading-relaxed">
                  YOLO camera detection &amp; ANPR OCR reserved for next phase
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
