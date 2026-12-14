import {
  ARCHITECTURE_PREVIEW_TABS,
  CITY_SAMPLE_HOTSPOTS,
  EXPECTED_BENEFITS,
  HOW_IT_WORKS_STEPS,
  KEY_FEATURES,
  NAVIGATION_ITEMS,
  PLATFORM_MODULES,
  PLATFORM_SAFEGUARDS,
  ROLE_WORKSPACES,
  SECURITY_PILLARS,
  SYSTEM_NEEDS,
  TECHNOLOGY_STACK,
} from '../constants/platformContent.js'

/**
 * Platform Content Service.
 */
export const platformService = {
  getNavigationItems() {
    return NAVIGATION_ITEMS
  },

  getLandingContent() {
    return {
      features: KEY_FEATURES,
      roles: ROLE_WORKSPACES,
      howItWorks: HOW_IT_WORKS_STEPS,
      safeguards: PLATFORM_SAFEGUARDS,
      securityPillars: SECURITY_PILLARS,
      citySampleHotspots: CITY_SAMPLE_HOTSPOTS,
      technologyStack: TECHNOLOGY_STACK,
      previewTabs: ARCHITECTURE_PREVIEW_TABS,
    }
  },

  getPlatformInfoContent() {
    return {
      modules: PLATFORM_MODULES,
      needs: SYSTEM_NEEDS,
      benefits: EXPECTED_BENEFITS,
      technologyStack: TECHNOLOGY_STACK,
    }
  },
}
