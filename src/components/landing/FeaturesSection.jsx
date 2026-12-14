import { BarChart3, Camera, CreditCard, FileText, ScanLine } from 'lucide-react'
import { cn } from '../../utils/cn'
import { Badge } from '../ui/Badge'
import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

const ICON_MAP = {
  Camera,
  ScanLine,
  FileText,
  CreditCard,
  BarChart3,
}

/**
 * Balanced Smart City capabilities grid distinguishing Implemented, Test Mode,
 * and Planned AI features with uniform height, hover lift, and aligned 3+2 grid layout.
 */
export function FeaturesSection({ features = [] }) {
  return (
    <section
      id="features"
      className="border-b border-[#087BFF]/20 bg-[#061A3A] py-16 text-[#F4F8FF] sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealSection>
          <SectionHeader
            dark
            accent="cyan"
            eyebrow="Platform Capabilities"
            title="Engineered for Transparent Enforcement &amp; Safety Governance"
            description="Every module follows role-scoped workflows—clearly separating implemented core operations and test-mode settlement from planned future computer vision modules."
          />

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-6">
            {features.map((feature, index) => {
              const Icon = ICON_MAP[feature.iconName] || FileText
              const mode = feature.mode || (feature.tag.toLowerCase().includes('planned') ? 'planned' : 'implemented')
              const badgeVariant =
                mode === 'planned'
                  ? 'darkAmber'
                  : mode === 'test'
                    ? 'darkCyan'
                    : 'darkEmerald'

              // Top 3 core cards span 2 cols each (3 equal cols on lg);
              // Bottom 2 planned AI cards span 3 cols each (balanced 2 halves on lg) -> zero orphan gap.
              const spanClass =
                index < 3
                  ? 'lg:col-span-2'
                  : 'lg:col-span-3 md:col-span-1'

              return (
                <article
                  key={feature.id}
                  className={cn(
                    'clay-dark-card clay-card-interactive flex h-full flex-col justify-between p-6 hover:border-[#00E5FF]/55',
                    spanClass
                  )}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={cn(
                          'clay-dark-tile flex h-11 w-11 items-center justify-center border',
                          mode === 'planned'
                            ? 'border-[#7047FF]/45 bg-[#7047FF]/18 text-[#C4B5FD]'
                            : mode === 'test'
                              ? 'border-[#087BFF]/45 bg-[#087BFF]/18 text-[#00E5FF]'
                              : 'border-[#00E5FF]/40 bg-[#00E5FF]/12 text-[#00E5FF]'
                        )}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <Badge variant={badgeVariant}>{feature.tag}</Badge>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-base font-semibold text-[#F4F8FF]">
                        {feature.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#B8CCF0]">
                        {feature.description}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 border-t border-[#087BFF]/20 pt-3 text-xs font-medium text-[#9BB5E0]">
                    {feature.highlight}
                  </p>
                </article>
              )
            })}
          </div>
        </RevealSection>
      </div>
    </section>
  )
}
