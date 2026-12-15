import { AboutSection } from '../components/landing/AboutSection'
import { FeaturesSection } from '../components/landing/FeaturesSection'
import { HeroSection } from '../components/landing/HeroSection'
import { HowItWorksSection } from '../components/landing/HowItWorksSection'
import { MobilityShowcaseSection } from '../components/landing/MobilityShowcaseSection'
import { PublicChallanSearchSection } from '../components/landing/PublicChallanSearchSection'
import { RoadClosureManagerPanel } from '../components/v4/RoadClosureManagerPanel'
import { PublicFineCalculatorPanel } from '../components/v5/PublicFineCalculatorPanel'
import { SchoolAndEventSafetyPanel } from '../components/v5/SchoolAndEventSafetyPanel'
import { Link } from 'react-router-dom'
import { RolesSection } from '../components/landing/RolesSection'
import { StatsSection } from '../components/landing/StatsSection'
import { MainLayout } from '../layouts/MainLayout'
import { platformService } from '../services/platformService'

/**
 * Primary SmartTraffic 3D Urban Mobility Command Landing Page.
 */
export function LandingPage() {
  const {
    features,
    roles,
    howItWorks,
    safeguards,
    securityPillars,
    citySampleHotspots,
    technologyStack,
  } = platformService.getLandingContent()

  return (
    <MainLayout>
      <HeroSection citySampleHotspots={citySampleHotspots} />
      <PublicChallanSearchSection />
      <section className="bg-white py-12 px-4 sm:px-6 lg:px-8 border-b border-slate-200">
        <div className="mx-auto max-w-6xl space-y-8">
          <RoadClosureManagerPanel readOnly={true} />
          <SchoolAndEventSafetyPanel readOnly={true} />
          <PublicFineCalculatorPanel />
          <div className="flex justify-end">
            <Link
              to="/transparency"
              className="text-xs font-semibold text-[#101B2D] underline hover:text-blue-700"
            >
              Open Full Public Transparency Dashboard →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#101B2D]">Public Incident &amp; Emergency Help</h3>
              <p className="text-xs text-slate-600">
                Report road accidents, signal failures, or hazards and track official response progress.
              </p>
              <Link to="/login" className="inline-block text-xs font-semibold text-[#101B2D] underline">
                Open Citizen SOS &amp; Reporting →
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#101B2D]">Challan Appeal &amp; Grievance Portal</h3>
              <p className="text-xs text-slate-600">
                Contest an e-Challan or submit a traffic grievance with supporting evidence.
              </p>
              <Link to="/login" className="inline-block text-xs font-semibold text-[#101B2D] underline">
                Submit Appeal via Citizen Portal →
              </Link>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-5 space-y-2">
              <h3 className="text-sm font-bold text-[#101B2D]">Traffic Safety &amp; Learning Hub</h3>
              <p className="text-xs text-slate-600">
                Learn Indian traffic rules, take interactive safety quizzes, and access Roadside Assistance &amp; Office Appointments.
              </p>
              <Link to="/platform" className="inline-block text-xs font-semibold text-[#101B2D] underline">
                Explore Safety, Transit &amp; Appointments →
              </Link>
            </div>
          </div>
        </div>
      </section>
      <MobilityShowcaseSection />
      <FeaturesSection features={features} />
      <RolesSection roles={roles} />
      <HowItWorksSection steps={howItWorks} />
      <StatsSection
        securityPillars={securityPillars}
        safeguards={safeguards}
        technologyStack={technologyStack}
      />
      <AboutSection />
    </MainLayout>
  )
}
