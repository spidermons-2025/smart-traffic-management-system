import { AboutSection } from '../components/landing/AboutSection'
import { FeaturesSection } from '../components/landing/FeaturesSection'
import { HeroSection } from '../components/landing/HeroSection'
import { HowItWorksSection } from '../components/landing/HowItWorksSection'
import { MobilityShowcaseSection } from '../components/landing/MobilityShowcaseSection'
import { PublicChallanSearchSection } from '../components/landing/PublicChallanSearchSection'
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
