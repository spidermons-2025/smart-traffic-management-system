import {
  EXPECTED_BENEFITS,
  HOW_IT_WORKS_STEPS,
  ILLUSTRATIVE_STATISTICS,
  KEY_FEATURES,
  NAVIGATION_ITEMS,
  PLATFORM_MODULES,
  SYSTEM_NEEDS,
  VISUAL_PREVIEW_SCENARIOS,
} from '../mockData/platformData'
import { MOCK_USERS } from '../mockData/mockUsers'

/**
 * Platform Data Service.
 * Abstracts static and mock data access from UI components so future phases
 * can fetch dynamic configuration and analytics from Firestore seamlessly.
 */
export const platformService = {
  getNavigationItems() {
    return NAVIGATION_ITEMS
  },

  getLandingContent() {
    return {
      features: KEY_FEATURES,
      howItWorks: HOW_IT_WORKS_STEPS,
      statistics: ILLUSTRATIVE_STATISTICS,
      previewScenarios: VISUAL_PREVIEW_SCENARIOS,
    }
  },

  getPlatformInfoContent() {
    return {
      modules: PLATFORM_MODULES,
      needs: SYSTEM_NEEDS,
      benefits: EXPECTED_BENEFITS,
    }
  },

  getDemoLoginHint() {
    const citizen = MOCK_USERS.find((user) => user.role === 'Citizen')
    return citizen
      ? { email: citizen.email, password: citizen.password, role: citizen.role }
      : null
  },
}
