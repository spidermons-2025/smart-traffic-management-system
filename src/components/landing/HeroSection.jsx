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
    <section className="relative overflow-hidden border-b border-slate-800/80 bg-[#0B1220] text-[#F8FAFC]">
      {/* Subtle controlled ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[#14B8A6]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-[#22D3EE]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left editorial column */}
          <div className="space-y-6 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#111C2E] px-3 py-1.5 text-xs font-medium text-[#F8FAFC]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                <span>Academic Prototype — Smart City Platform</span>
              </div>
              <Badge variant={isConfigured ? 'darkEmerald' : 'darkAmber'}>
                {isConfigured ? 'Firebase Ready' : 'Env Setup Required'}
              </Badge>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[#F8FAFC] leading-[1.14]">
                Smarter Roads. Safer Journeys.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#94A3B8]">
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
                className="bg-gradient-to-r from-[#14B8A6] to-[#22D3EE] text-[#0B1220] font-semibold border border-[#22D3EE]/40 shadow-[0_8px_24px_-6px_rgba(34,211,238,0.4)] hover:-translate-y-0.5 hover:brightness-105 transition-all"
              >
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                to="/platform"
                size="lg"
                className="border border-slate-700 bg-[#111C2E] text-[#F8FAFC] hover:border-[#22D3EE]/50 hover:bg-[#17263D] transition-all"
              >
                <Compass className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
                Explore Platform
              </Button>
            </div>

            {/* Scope clarity strip */}
            <div className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-5 text-xs text-[#94A3B8] sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#F8FAFC]">Active Modules</p>
                <p className="mt-0.5 leading-relaxed">
                  Admin, Officer &amp; Citizen portals, E-Challans &amp; Analytics
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F8FAFC]">Test Settlement</p>
                <p className="mt-0.5 leading-relaxed">
                  Simulated checkout workflows &amp; printable PDF receipts
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#F8FAFC]">Planned AI Stage</p>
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
