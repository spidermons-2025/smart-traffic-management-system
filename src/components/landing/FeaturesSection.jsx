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
      className="border-b border-slate-800/80 bg-[#0B1220] py-16 text-[#F8FAFC] sm:py-20"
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
                    'flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#111C2E] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#22D3EE]/45 hover:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.55)]',
                    spanClass
                  )}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={cn(
                          'flex h-10 w-10 items-center justify-center rounded-lg border',
                          mode === 'planned'
                            ? 'border-[#F5A623]/30 bg-[#F5A623]/10 text-[#F5A623]'
                            : mode === 'test'
                              ? 'border-[#22D3EE]/30 bg-[#22D3EE]/10 text-[#22D3EE]'
                              : 'border-[#14B8A6]/35 bg-[#14B8A6]/12 text-[#2DD4BF]'
                        )}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <Badge variant={badgeVariant}>{feature.tag}</Badge>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-base font-semibold text-[#F8FAFC]">
                        {feature.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-[#94A3B8]">
                        {feature.description}
                      </p>
                    </div>
                  </div>

                  <p className="mt-5 border-t border-slate-800 pt-3 text-xs font-medium text-[#94A3B8]">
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
