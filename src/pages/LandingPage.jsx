import { AboutSection } from '../components/landing/AboutSection'
import { FeaturesSection } from '../components/landing/FeaturesSection'
import { HeroSection } from '../components/landing/HeroSection'
import { HowItWorksSection } from '../components/landing/HowItWorksSection'
import { StatsSection } from '../components/landing/StatsSection'
import { MainLayout } from '../layouts/MainLayout'
import { platformService } from '../services/platformService'

/**
 * Primary landing page for the Smart Traffic Violation & Road Safety Management System.
 */
export function LandingPage() {
  const { features, howItWorks, statistics, previewScenarios } =
    platformService.getLandingContent()

  return (
    <MainLayout>
      <HeroSection previewScenarios={previewScenarios} />
      <FeaturesSection features={features} />
      <HowItWorksSection steps={howItWorks} />
      <StatsSection statistics={statistics} />
      <AboutSection />
    </MainLayout>
  )
}
