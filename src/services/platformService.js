import {
  ARCHITECTURE_PREVIEW_TABS,
  EXPECTED_BENEFITS,
  HOW_IT_WORKS_STEPS,
  KEY_FEATURES,
  NAVIGATION_ITEMS,
  PLATFORM_MODULES,
  PLATFORM_SAFEGUARDS,
  ROLE_WORKSPACES,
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
