import { ArrowRight, Compass, ShieldCheck } from 'lucide-react'
import { hasValidFirebaseConfig } from '../../firebase/firebaseConfig'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { TrafficManagementVisual } from './TrafficManagementVisual'

/**
 * SmartTraffic public landing hero featuring headline, honest prototype scope,
 * primary CTAs, and interactive architecture preview.
 */
export function HeroSection({ previewTabs = [] }) {
  const isConfigured = hasValidFirebaseConfig()

  return (
    <section className="border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8 lg:py-22">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Left editorial column */}
          <div className="space-y-6 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-1.5 text-xs font-medium text-[#101B2D]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                <span>Academic Prototype — Firebase Spark Platform</span>
              </div>
              <Badge variant={isConfigured ? 'emerald' : 'amber'}>
                {isConfigured ? 'Connected: Firebase Spark' : 'Firebase Setup Required'}
              </Badge>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight text-[#101B2D] leading-[1.15]">
                Smarter Roads. Safer Journeys.
              </h1>
              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-[#64748B]">
                An enterprise-grade role-based platform for structured violation review,
                digital E-Challans, test fine settlement, and road safety analytics—backed by
                Firebase Authentication &amp; Cloud Firestore with clean boundaries for future AI and ANPR detection.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button to="/register" variant="primary" size="lg">
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/platform" variant="secondary" size="lg">
                <Compass className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                Explore Platform
              </Button>
            </div>

            {/* Scope clarity strip */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-6 text-xs text-[#64748B] sm:grid-cols-3">
              <div>
                <p className="font-semibold text-[#101B2D]">Implemented Today</p>
                <p className="mt-0.5 leading-relaxed">
                  Admin, Officer &amp; Citizen workspaces, E-Challans &amp; Analytics
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#101B2D]">Test Settlement</p>
                <p className="mt-0.5 leading-relaxed">
                  Test UPI / Card / Net Banking checkout flows with printable receipts
                </p>
              </div>
              <div>
                <p className="font-semibold text-[#101B2D]">Planned AI Boundary</p>
                <p className="mt-0.5 leading-relaxed">
                  CCTV, YOLO violation framing &amp; ANPR OCR reserved for next stage
                </p>
              </div>
            </div>
          </div>

          {/* Right interactive architecture preview */}
          <div className="lg:col-span-6">
            <TrafficManagementVisual tabs={previewTabs} />
          </div>
        </div>
      </div>
    </section>
  )
}
