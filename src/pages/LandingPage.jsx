import { AboutSection } from '../components/landing/AboutSection'
import { FeaturesSection } from '../components/landing/FeaturesSection'
import { HeroSection } from '../components/landing/HeroSection'
import { HowItWorksSection } from '../components/landing/HowItWorksSection'
import { RolesSection } from '../components/landing/RolesSection'
import { StatsSection } from '../components/landing/StatsSection'
import { MainLayout } from '../layouts/MainLayout'
import { platformService } from '../services/platformService'

/**
 * Primary SmartTraffic public landing page.
 */
export function LandingPage() {
  const {
    features,
    roles,
    howItWorks,
    safeguards,
    technologyStack,
    previewTabs,
  } = platformService.getLandingContent()

  return (
    <MainLayout>
      <HeroSection previewTabs={previewTabs} />
      <FeaturesSection features={features} />
      <RolesSection roles={roles} />
      <HowItWorksSection steps={howItWorks} />
      <StatsSection safeguards={safeguards} technologyStack={technologyStack} />
      <AboutSection />
    </MainLayout>
  )
}
