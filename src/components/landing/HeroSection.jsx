import { ArrowRight, Compass, ShieldCheck } from 'lucide-react'
import { Button } from '../ui/Button'
import { TrafficManagementVisual } from './TrafficManagementVisual'

/**
 * Landing page hero featuring primary value proposition, CTAs,
 * and the illustrative traffic-management preview panel.
 */
export function HeroSection({ previewScenarios }) {
  return (
    <section className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8 lg:py-22">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left editorial column */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-[#F5F7FA] px-3 py-1.5 text-xs font-medium text-[#101B2D]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
              <span>Smart City Civic Infrastructure • Phase 1 Portal</span>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[#101B2D] leading-[1.15]">
                Smarter Roads. Safer Journeys.
              </h1>
              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-slate-600">
                A unified digital platform for transparent traffic violation management,
                digital E-Challans, and data-driven road safety governance—connecting
                administrators, traffic officers, and citizens.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button to="/register" variant="primary" size="lg">
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/platform" variant="secondary" size="lg">
                <Compass className="h-4 w-4 text-slate-600" aria-hidden="true" />
                Explore Platform
              </Button>
            </div>

            {/* Concise trust / scope strip */}
            <div className="grid grid-cols-3 gap-4 border-t border-slate-200 pt-6 text-xs text-slate-600">
              <div>
                <p className="font-semibold text-[#101B2D]">Citizen Access</p>
                <p className="mt-0.5 text-slate-500">Transparent notice lookup &amp; settlement</p>
              </div>
              <div>
                <p className="font-semibold text-[#101B2D]">Officer Workflow</p>
                <p className="mt-0.5 text-slate-500">Verified evidence &amp; E-Challan review</p>
              </div>
              <div>
                <p className="font-semibold text-[#101B2D]">Safety Insights</p>
                <p className="mt-0.5 text-slate-500">Corridor compliance &amp; trend analytics</p>
              </div>
            </div>
          </div>

          {/* Right interactive visual preview */}
          <div className="lg:col-span-6">
            <TrafficManagementVisual scenarios={previewScenarios} />
          </div>
        </div>
      </div>
    </section>
  )
}
